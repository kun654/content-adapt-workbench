export type HeaderReader = {
  get(name: string): string | null;
};

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * 校验请求来源：至少带 Origin / Referer / Sec-Fetch-Site 之一，
 * 跨站标记一律拒绝，Origin/Referer 的 host 必须与 Host 一致。
 * 注意：Next.js 在部分监听地址下会把 request.url 的主机名归一为 localhost，
 * 因此以浏览器实际发送的 Host 头为准，缺少 Host 时才退回 requestUrl。
 */
export function isSameOriginRequest(headers: HeaderReader, requestUrl?: string): boolean {
  const origin = headers.get("origin")?.trim() ?? "";
  const referer = headers.get("referer")?.trim() ?? "";
  const site = headers.get("sec-fetch-site")?.trim().toLowerCase() ?? "";
  const host = headers.get("host")?.trim().toLowerCase() ?? "";

  if (!origin && !referer && !site) {
    return false;
  }
  if (site && site !== "same-origin" && site !== "none") {
    return false;
  }

  let expectedHost = host || null;
  if (!expectedHost && requestUrl) {
    const expected = parseUrl(requestUrl);
    if (!expected) return false;
    expectedHost = expected.host.toLowerCase();
  }

  if (origin) {
    if (origin === "null") return false;
    const parsed = parseUrl(origin);
    if (!parsed) return false;
    if (expectedHost && parsed.host.toLowerCase() !== expectedHost) return false;
  }

  if (referer) {
    const parsed = parseUrl(referer);
    if (!parsed) return false;
    if (expectedHost && parsed.host.toLowerCase() !== expectedHost) return false;
  }

  return true;
}
