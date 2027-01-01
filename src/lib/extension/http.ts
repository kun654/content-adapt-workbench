import { authenticateExtensionToken } from "./devices";

export function extensionAuthError(message = "扩展未配对或令牌已失效"): Response {
  return Response.json({ error: message }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

export async function requireExtensionDevice(
  request: Request,
  now = new Date(),
): Promise<{ deviceId: string; name: string } | Response> {
  const token = bearerToken(request);
  if (!token) {
    return extensionAuthError("缺少扩展访问令牌");
  }
  const device = await authenticateExtensionToken(token, now);
  if (!device) {
    return extensionAuthError();
  }
  return device;
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    if (typeof body === "object" && body !== null && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}
