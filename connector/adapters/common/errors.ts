import type { ConnectorErrorKind } from "./types";

export class ConnectorError extends Error {
  readonly kind: ConnectorErrorKind;

  constructor(kind: ConnectorErrorKind, message: string) {
    super(message);
    this.name = "ConnectorError";
    this.kind = kind;
  }
}

const NETWORK_PATTERN =
  /net::ERR|ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|socket hang up|Navigation failed/i;

export function toConnectorError(error: unknown): ConnectorError {
  if (error instanceof ConnectorError) {
    return error;
  }
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (name === "TimeoutError" || /Timeout \d+ms exceeded/i.test(message)) {
    return new ConnectorError(
      "selector_missing",
      "等待平台页面元素超时，页面可能改版或未加载完整，已停止该平台同步。",
    );
  }
  if (NETWORK_PATTERN.test(message)) {
    return new ConnectorError("network", "无法访问平台页面，请检查网络连接后重试。");
  }
  return new ConnectorError(
    "parse_error",
    "解析平台页面数据失败，页面结构可能已变化，已停止该平台同步并保留上次同步数据。",
  );
}
