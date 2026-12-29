import { ApprovalActionError, rejectApproval } from "@/lib/agent/approvals";
import { emitApprovalDecisionTrace } from "@/lib/agent/approval-trace";
import { getDb } from "@/lib/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; approvalId: string }> },
) {
  const { id, approvalId } = await context.params;
  let reason: string | undefined;
  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      const body = JSON.parse(text) as { reason?: unknown };
      if (body.reason !== undefined) {
        if (typeof body.reason !== "string") {
          return Response.json({ error: "拒绝原因必须是字符串" }, { status: 400 });
        }
        if (body.reason.length > 500) {
          return Response.json({ error: "拒绝原因不能超过 500 个字" }, { status: 400 });
        }
        reason = body.reason;
      }
    }
  } catch {
    return Response.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }
  const db = await getDb();
  try {
    const view = rejectApproval(db, { runId: id, approvalId, reason });
    const approval = view.approvals.find((item) => item.id === approvalId);
    if (approval) emitApprovalDecisionTrace(db, id, approval);
    return Response.json(view, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ApprovalActionError) {
      return Response.json(
        { error: error.message },
        { status: error.code === "not_found" ? 404 : 409 },
      );
    }
    throw error;
  }
}
