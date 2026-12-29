import { listRunEvents } from "@/lib/agent/events";
import { getAgentRunSync } from "@/lib/agent/store";
import { TERMINAL_RUN_STATUSES } from "@/lib/agent/types";
import { getDb } from "@/lib/db";

const SSE_POLL_MS = 250;
const SSE_HEARTBEAT_MS = 15_000;
const SSE_BATCH_LIMIT = 200;

function parseLastEventId(request: Request, url: URL): number {
  const raw = request.headers.get("last-event-id") ?? url.searchParams.get("lastEventId") ?? "0";
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const db = await getDb();
  const existing = getAgentRunSync(db, id);
  if (!existing) {
    return new Response("运行不存在", { status: 404 });
  }
  let afterSeq = parseLastEventId(request, new URL(request.url));
  const encoder = new TextEncoder();
  let closed = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let cleanup = (): void => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const onAbort = (): void => cleanup();
      cleanup = (): void => {
        if (closed) return;
        closed = true;
        if (pollTimer) clearTimeout(pollTimer);
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        request.signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // 流已关闭。
        }
      };
      request.signal.addEventListener("abort", onAbort, { once: true });
      send("retry: 3000\n\n");
      heartbeatTimer = setInterval(() => send(": keep-alive\n\n"), SSE_HEARTBEAT_MS);

      const pump = (): void => {
        if (closed) return;
        let events;
        let run;
        try {
          run = getAgentRunSync(db, id);
          events = listRunEvents(db, id, afterSeq, SSE_BATCH_LIMIT);
        } catch {
          cleanup();
          return;
        }
        for (const event of events) {
          send(
            `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify({
              seq: event.seq,
              type: event.type,
              payload: event.payload,
            })}\n\n`,
          );
          afterSeq = event.seq;
        }
        if (closed) return;
        if (events.length >= SSE_BATCH_LIMIT) {
          pollTimer = setTimeout(pump, 0);
          return;
        }
        const terminal =
          !run || (TERMINAL_RUN_STATUSES.includes(run.status) && events.length === 0);
        if (terminal) {
          cleanup();
          return;
        }
        pollTimer = setTimeout(pump, SSE_POLL_MS);
      };
      pump();
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
