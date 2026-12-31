import { loopbackGuard } from "@/lib/connector/http";
import { authenticateConnectorToken } from "@/lib/connector/pairing";
import { getDb } from "@/lib/db";
import { getWorkbenchSettings } from "@/lib/settings/workbench-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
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

  const db = await getDb();
  const settings = getWorkbenchSettings(db);
  return Response.json(
    {
      mode: settings.sync.mode,
      times: settings.sync.times,
      intervalHours: settings.sync.intervalHours,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
