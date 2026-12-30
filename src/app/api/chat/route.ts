import { getDefaultChatState } from "@/lib/agent/chat";

export async function GET() {
  const state = await getDefaultChatState();
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}
