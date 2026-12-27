import { loopbackGuard } from "@/lib/connector/http";
import { exchangePairingCode } from "@/lib/connector/pairing";
import { ConnectorAuthError } from "@/lib/connector/types";

export async function POST(request: Request) {
  const blocked = loopbackGuard(request);
  if (blocked) {
    return blocked;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }
  const code =
    typeof body === "object" && body !== null && typeof (body as { code?: unknown }).code === "string"
      ? (body as { code: string }).code
      : "";
  if (!code.trim()) {
    return Response.json({ error: "配对码不能为空" }, { status: 400 });
  }
  if (code.length > 64) {
    return Response.json({ error: "配对码格式不正确" }, { status: 400 });
  }

  try {
    const result = await exchangePairingCode(code);
    return Response.json(
      { token: result.token, tokenId: result.tokenId },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ConnectorAuthError) {
      return Response.json({ error: error.message }, { status: 401 });
    }
    throw error;
  }
}
