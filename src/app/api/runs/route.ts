import { AgentRunCreationError, createAgentRun } from "@/lib/agent/store";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }
  try {
    const result = await createAgentRun(body);
    return Response.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AgentRunCreationError) {
      return Response.json(
        { error: error.message },
        {
          status:
            error.code === "project_not_found"
              ? 404
              : error.code === "budget_exceeded"
                ? 429
                : 400,
        },
      );
    }
    throw error;
  }
}
