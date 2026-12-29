import { getRunStatusView } from "@/lib/agent/approvals";
import { getDb } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const db = await getDb();
  const view = getRunStatusView(db, id);
  if (!view) {
    return Response.json({ error: "运行不存在" }, { status: 404 });
  }
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
