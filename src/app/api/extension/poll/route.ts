import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { extensionDevices } from "@/lib/db/schema";
import {
  buildPublishJobPayload,
  claimNextPublishJob,
  finishPublishJob,
} from "@/lib/extension/jobs";
import { requireExtensionDevice, readJsonBody } from "@/lib/extension/http";
import { runDueAutomation } from "@/lib/publish/automation";

export const dynamic = "force-dynamic";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(request: Request) {
  const auth = await requireExtensionDevice(request);
  if (auth instanceof Response) {
    return auth;
  }
  const body = (await readJsonBody(request)) ?? {};
  const waitSecondsRaw = Number(body.waitSeconds);
  const waitSeconds = Number.isFinite(waitSecondsRaw)
    ? Math.min(20, Math.max(0, Math.floor(waitSecondsRaw)))
    : 0;
  if (typeof body.extensionVersion === "string" && body.extensionVersion.trim()) {
    const db = await getDb();
    await db
      .update(extensionDevices)
      .set({ extensionVersion: body.extensionVersion.trim().slice(0, 40) })
      .where(eq(extensionDevices.id, auth.deviceId));
  }
  await runDueAutomation().catch(() => undefined);

  const deadline = Date.now() + waitSeconds * 1000;
  for (;;) {
    const claimed = await claimNextPublishJob(auth.deviceId);
    if (claimed) {
      try {
        const payload = await buildPublishJobPayload(claimed);
        return Response.json(
          { job: payload },
          { status: 200, headers: { "Cache-Control": "no-store" } },
        );
      } catch (error) {
        await finishPublishJob(auth.deviceId, claimed.id, {
          status: "failed",
          errorKind: "extension_error",
          errorMessage: error instanceof Error ? error.message : "构建发布任务数据失败",
        }).catch(() => undefined);
        continue;
      }
    }
    if (Date.now() >= deadline) {
      return Response.json(
        { job: null },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }
    await sleep(800);
  }
}
