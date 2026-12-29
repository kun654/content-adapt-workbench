export type ResearchErrorCode =
  | "validation_error"
  | "conflict"
  | "not_found"
  | "not_configured"
  | "provider_error"
  | "fetch_error";

export class ResearchError extends Error {
  readonly code: ResearchErrorCode;

  constructor(code: ResearchErrorCode, message: string) {
    super(message);
    this.name = "ResearchError";
    this.code = code;
  }
}

export const REDACTED = "***";

/** 替换错误消息中可能出现的密钥并截断，避免泄露到页面、工具结果或日志。 */
export function redactResearchMessage(message: string, secret?: string | null, maxLength = 300): string {
  let result = message || "操作失败，请稍后重试。";
  if (secret && secret.length > 0) {
    result = result.split(secret).join(REDACTED);
  }
  if (result.length > maxLength) {
    return `${result.slice(0, maxLength)}…（已截断）`;
  }
  return result;
}
