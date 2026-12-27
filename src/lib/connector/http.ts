export function isLoopbackHost(hostHeader: string | null | undefined): boolean {
  const raw = (hostHeader ?? "").trim().toLowerCase();
  if (!raw) {
    return false;
  }
  let hostname: string;
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    hostname = end >= 0 ? raw.slice(0, end + 1) : raw;
  } else {
    hostname = raw.split(":")[0] ?? "";
  }
  return (
    hostname === "127.0.0.1" ||
    hostname === "localhost" ||
    hostname === "[::1]" ||
    hostname === "::1"
  );
}

export function loopbackGuard(request: Request): Response | null {
  const hostHeader = request.headers.get("host");
  let host = hostHeader;
  if (!host) {
    try {
      host = new URL(request.url).host;
    } catch {
      host = null;
    }
  }
  if (!isLoopbackHost(host)) {
    return Response.json(
      { error: "连接器接口仅允许本机回环访问（127.0.0.1 / localhost）" },
      { status: 403 },
    );
  }
  return null;
}
