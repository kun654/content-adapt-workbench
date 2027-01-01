import { loopbackGuard } from "@/lib/connector/http";
import { revokeExtensionDevice } from "@/lib/extension/devices";
import { requireExtensionDevice } from "@/lib/extension/http";

export async function POST(request: Request) {
  const blocked = loopbackGuard(request);
  if (blocked) {
    return blocked;
  }
  const auth = await requireExtensionDevice(request);
  if (auth instanceof Response) {
    return auth;
  }
  await revokeExtensionDevice(auth.deviceId);
  return Response.json({ ok: true }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
