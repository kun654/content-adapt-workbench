import { loopbackGuard } from "@/lib/connector/http";
import { authenticateConnectorToken } from "@/lib/connector/pairing";
import { recordConnectorReceipt } from "@/lib/connector/receipt";
import { ConnectorValidationError } from "@/lib/connector/types";

export async function POST(request: Request) {
  const blocked = loopbackGuard(request);
  if (blocked) {
    return blocked;
  }

  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  if (!match) {
    return Response.json({ error: "缺少连接器访问令牌" }, { status: 401 });
  }
  const auth = await authenticateConnectorToken(match[1].trim());
  if (!auth) {
    return Response.json({ error: "连接器访问令牌无效或已撤销" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "请求体不是合法的 JSON" }, { status: 400 });
  }

  try {
    const receipt = await recordConnectorReceipt(body);
    return Response.json(
      { receipt },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ConnectorValidationError) {
      return Response.json(
        { error: error.message, issues: error.issues ?? [] },
        { status: 400 },
      );
    }
    throw error;
  }
}
