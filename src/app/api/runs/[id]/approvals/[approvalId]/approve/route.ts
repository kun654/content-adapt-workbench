import { ApprovalActionError, approveApproval } from "@/lib/agent/approvals";
import { getDb } from "@/lib/db";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; approvalId: string }> },
) {
  const { id, approvalId } = await context.params;
  const db = await getDb();
  try {
    const view = approveApproval(db, { runId: id, approvalId });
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
