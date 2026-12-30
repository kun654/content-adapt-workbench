import { forgetManualMemory, listRecentAutoMemoriesForProject } from "@/lib/memory/entries";
import { projectIdSchema } from "@/lib/projects/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await context.params;
  if (!projectIdSchema.safeParse(projectId).success) {
    return Response.json({ error: "内容项目不存在。" }, { status: 404 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }
  const record = (body ?? {}) as Record<string, unknown>;
  const memoryId = typeof record.memoryId === "string" ? record.memoryId.trim() : "";
  const expectedRevision = Number(record.expectedRevision);
  const idempotencyKey =
    typeof record.idempotencyKey === "string" ? record.idempotencyKey.trim() : "";
  if (!memoryId || !Number.isInteger(expectedRevision) || !idempotencyKey) {
    return Response.json({ error: "撤销参数不完整。" }, { status: 400 });
  }
  const projectMemories = await listRecentAutoMemoriesForProject(projectId, { limit: 100 });
  if (!projectMemories.some((memory) => memory.id === memoryId)) {
    return Response.json({ error: "记忆条目不存在或不属于当前项目。" }, { status: 404 });
  }
  const result = await forgetManualMemory({
    memoryId,
    expectedRevision,
    idempotency_key: idempotencyKey,
  });
  if (!result.ok) {
    return Response.json(
      { error: result.message, reason: result.reason },
      { status: result.reason === "revision_conflict" ? 409 : 400 },
    );
  }
  return Response.json({ ok: true });
}
