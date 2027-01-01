import { loopbackGuard } from "@/lib/connector/http";
import { registerExtensionDevice } from "@/lib/extension/devices";
import { readJsonBody } from "@/lib/extension/http";

// 浏览器扩展自动连接本机工作台：仅回环 + 扩展专用请求头（网页无法伪造自定义头，且无 CORS 响应），
// 不提供配对码。扩展安装/启动/定时唤醒时调用，返回设备令牌（服务端只存哈希）。
export async function POST(request: Request) {
  const blocked = loopbackGuard(request);
  if (blocked) {
    return blocked;
  }
  if (request.headers.get("x-workbench-extension-client") !== "1") {
    return Response.json({ error: "仅允许浏览器扩展自动连接本机工作台" }, { status: 403 });
  }
  const origin = request.headers.get("origin");
  if (origin && !origin.startsWith("chrome-extension://")) {
    return Response.json({ error: "不允许网页发起扩展连接" }, { status: 403 });
  }
  const body = (await readJsonBody(request)) ?? {};
  const result = await registerExtensionDevice({
    name: typeof body.name === "string" ? body.name : undefined,
    extensionVersion:
      typeof body.extensionVersion === "string" ? body.extensionVersion : undefined,
  });
  return Response.json(
    { token: result.token, deviceId: result.deviceId },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
