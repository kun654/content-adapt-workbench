import { ApprovalActionError, cancelRun } from "@/lib/agent/approvals";
import { getDb } from "@/lib/db";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const db = await getDb();
  try {
    const view = cancelRun(db, { runId: id });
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
