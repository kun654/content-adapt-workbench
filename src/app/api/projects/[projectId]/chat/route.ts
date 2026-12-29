import { getProjectChatState } from "@/lib/agent/chat";

export async function GET(
  _request: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await context.params;
  const state = await getProjectChatState(projectId);
  if (!state) {
    return Response.json(
      { error: "内容项目不存在。" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
