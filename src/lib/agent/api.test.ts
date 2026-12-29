import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { GET } from "@/app/api/runs/[id]/events/route";
import { POST } from "@/app/api/runs/route";
import { createFakeModelRuntime, fauxAssistantMessage } from "@/lib/ai";
import { agentJobs, agentRuns } from "@/lib/db/schema";
import { DEFAULT_AGENT_CONFIG } from "./config";
import { appendEventFenced, claimNextJob, recoverExpiredRuns } from "./store";
import { setupAgentDatabase, type AgentTestDatabase } from "./test-helpers";
import { runWorkerOnce } from "./worker";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-agent-api-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date(Date.now() + 60_000);

function postRun(body: unknown): Promise<Response> {
  return POST(
    new Request("http://127.0.0.1/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function createRunViaApi(projectId: string): Promise<{ runId: string; jobId: string }> {
  const response = await postRun({ projectId, input: "请总结这个项目" });
  expect(response.status).toBe(201);
  return (await response.json()) as { runId: string; jobId: string };
}

function sseRequest(
  runId: string,
  options: { lastEventId?: string; query?: string } = {},
): Request {
  const url = `http://127.0.0.1/api/runs/${runId}/events${options.query ?? ""}`;
  return new Request(url, {
    headers: options.lastEventId ? { "Last-Event-ID": options.lastEventId } : undefined,
  });
}

function parseSse(text: string): Array<{ id?: string; event?: string; data?: unknown }> {
  return text
    .split("\n\n")
    .map((block) => block.trim())
    .filter((block) => block.length > 0)
    .map((block) => {
      const entry: { id?: string; event?: string; data?: unknown } = {};
      for (const line of block.split("\n")) {
        if (line.startsWith("retry:") || line.startsWith(":")) continue;
        if (line.startsWith("id: ")) entry.id = line.slice(4);
        if (line.startsWith("event: ")) entry.event = line.slice(7);
        if (line.startsWith("data: ")) entry.data = JSON.parse(line.slice(6));
      }
      return entry;
    })
    .filter((entry) => entry.id !== undefined || entry.event !== undefined || entry.data !== undefined);
}

async function readAllText(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  return text;
}

describe("创建运行接口 POST /api/runs", () => {
  it("成功创建 queued 运行并返回 201 与 runId", async () => {
    const projectId = await testDb.createTestProject("接口测试项目");
    const response = await postRun({ projectId, input: "请帮我总结" });
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as { runId: string; jobId: string; status: string };
    expect(body.status).toBe("queued");
    expect(body.runId).toBeTruthy();
    expect(body.jobId).toBeTruthy();
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, body.runId)).get();
    const job = testDb.db
      .select()
      .from(agentJobs)
      .where(eq(agentJobs.id, body.jobId))
      .get();
    expect(run).toMatchObject({
      projectId,
      input: "请帮我总结",
      status: "queued",
    });
    expect(job).toMatchObject({ runId: body.runId, status: "queued", attempts: 0 });
  });

  it("非法 JSON 与非法输入返回 400，项目不存在返回 404", async () => {
    const projectId = await testDb.createTestProject();
    const invalidJson = await postRun("{not json");
    expect(invalidJson.status).toBe(400);
    expect(await invalidJson.json()).toEqual({ error: "请求体不是合法的 JSON" });

    const missingProjectId = await postRun({ projectId: "", input: "你好" });
    expect(missingProjectId.status).toBe(400);
    const missingInput = await postRun({ projectId, input: "   " });
    expect(missingInput.status).toBe(400);
    const tooLong = await postRun({ projectId, input: "x".repeat(4001) });
    expect(tooLong.status).toBe(400);

    const notFound = await postRun({ projectId: "no-such-project", input: "你好" });
    expect(notFound.status).toBe(404);
    expect(await notFound.json()).toEqual({ error: "内容项目不存在。" });
    expect(testDb.db.select().from(agentRuns).all()).toHaveLength(0);
  });
});

describe("事件流接口 GET /api/runs/[id]/events", () => {
  it("运行不存在返回 404", async () => {
    const response = await GET(sseRequest("missing-run"), {
      params: Promise.resolve({ id: "missing-run" }),
    });
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("运行不存在");
  });

  it("终态运行推送全部事件并按 Last-Event-ID 断点续传", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createRunViaApi(projectId);
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: createFakeModelRuntime({
        responses: [fauxAssistantMessage("用于事件流测试的回复。")],
      }),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-sse",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");

    const full = await GET(sseRequest(runId), {
      params: Promise.resolve({ id: runId }),
    });
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toContain("text/event-stream");
    const fullText = await readAllText(full);
    expect(fullText).toContain("retry: 3000");
    const fullEntries = parseSse(fullText);
    const ids = fullEntries.map((entry) => Number(entry.id));
    expect(ids).toEqual(ids.map((_, index) => index + 1));
    expect(fullEntries[0]?.event).toBe("run.queued");
    expect(fullEntries.at(-1)?.event).toBe("run.completed");
    expect(fullEntries.at(-1)?.data).toMatchObject({ seq: ids.length, type: "run.completed" });

    const resumed = await GET(sseRequest(runId, { lastEventId: "2" }), {
      params: Promise.resolve({ id: runId }),
    });
    expect(resumed.status).toBe(200);
    const resumedEntries = parseSse(await readAllText(resumed));
    expect(resumedEntries.map((entry) => Number(entry.id))).toEqual(ids.slice(2));
    expect(resumedEntries.some((entry) => entry.event === "run.completed")).toBe(true);

    const viaQuery = await GET(sseRequest(runId, { query: "?lastEventId=5" }), {
      params: Promise.resolve({ id: runId }),
    });
    const queryEntries = parseSse(await readAllText(viaQuery));
    expect(queryEntries.map((entry) => Number(entry.id))).toEqual(ids.slice(5));
  });

  it("断线重连后能收到租约恢复事件（run.requeued / run.resumed）", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createRunViaApi(projectId);
    const expiredClaim = claimNextJob(testDb.db, {
      owner: "worker-crashed",
      leaseMs: 10_000,
      now: T0,
    });
    expect(expiredClaim).not.toBeNull();
    const expiredAt = new Date(T0.getTime() + 10_001);
    expect(recoverExpiredRuns(testDb.db, { now: expiredAt })).toEqual({
      requeued: 1,
      uncertain: 0,
    });
    const completed = await runWorkerOnce({
      db: testDb.db,
      runtime: createFakeModelRuntime({
        responses: [fauxAssistantMessage("恢复后的最终回复。")],
      }),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-recovered",
      clock: () => expiredAt,
    });
    expect(completed.kind).toBe("completed");

    // 模拟断线前已收到 seq 1-3（queued / message.user / run.started），重连时带上 Last-Event-ID: 3。
    const response = await GET(sseRequest(runId, { lastEventId: "3" }), {
      params: Promise.resolve({ id: runId }),
    });
    expect(response.status).toBe(200);
    const entries = parseSse(await readAllText(response));
    expect(entries.every((entry) => Number(entry.id) > 3)).toBe(true);
    const types = entries.map((entry) => entry.event);
    expect(types).toContain("run.requeued");
    expect(types).toContain("run.resumed");
    expect(types.at(-1)).toBe("run.completed");
    const requeued = entries.find((entry) => entry.event === "run.requeued");
    expect(requeued?.data).toMatchObject({
      payload: {
        reason: "lease_expired",
        previous_lease_owner: "worker-crashed",
        previous_attempts: 1,
      },
    });
    const resumed = entries.find((entry) => entry.event === "run.resumed");
    expect(resumed?.data).toMatchObject({
      payload: { lease_owner: "worker-recovered", attempts: 2 },
    });
  });

  it("运行未结束时持续轮询推送新事件，取消读取后停止", async () => {
    const projectId = await testDb.createTestProject();
    const { runId, jobId } = await createRunViaApi(projectId);
    const claimed = claimNextJob(testDb.db, {
      owner: "worker-live",
      leaseMs: 10_000,
      now: T0,
    });
    expect(claimed?.lease.jobId).toBe(jobId);

    const response = await GET(sseRequest(runId), {
      params: Promise.resolve({ id: runId }),
    });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let accumulated = "";
    for (let attempt = 0; attempt < 20 && !accumulated.includes("event: run.started"); attempt += 1) {
      const chunk = await reader.read();
      if (chunk.done) break;
      accumulated += decoder.decode(chunk.value, { stream: true });
    }
    expect(accumulated).toContain("event: run.started");

    appendEventFenced(
      testDb.db,
      claimed!.lease,
      "assistant.delta",
      { delta: "实时推送" },
      T0,
    );
    for (let attempt = 0; attempt < 20 && !accumulated.includes("event: assistant.delta"); attempt += 1) {
      const next = await reader.read();
      if (next.done) break;
      accumulated += decoder.decode(next.value, { stream: true });
    }
    expect(accumulated).toContain("event: assistant.delta");
    expect(accumulated).toContain("实时推送");
    await reader.cancel();
  });
});
