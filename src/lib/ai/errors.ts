export const AI_ERROR_KINDS = [
  "provider",
  "rate_limit",
  "timeout",
  "invalid_output",
  "cancelled",
] as const;

export type AiErrorKind = (typeof AI_ERROR_KINDS)[number];

export const AI_ERROR_LABELS: Record<AiErrorKind, string> = {
  provider: "模型服务错误",
  rate_limit: "模型服务限流",
  timeout: "模型请求超时",
  invalid_output: "模型输出格式无效",
  cancelled: "模型请求已取消",
};

export class AiError extends Error {
  readonly kind: AiErrorKind;

  constructor(kind: AiErrorKind, message?: string) {
    super(message ?? AI_ERROR_LABELS[kind]);
    this.name = "AiError";
    this.kind = kind;
  }
}

const MAX_ERROR_DETAIL_CHARS = 300;

const SECRET_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\b(authorization|proxy-authorization)\s*["']?\s*[:=]\s*["']?(?:bearer\s+)?[^"'\s,;}]+/gi,
    "[已隐藏]",
  ],
  [
    /\b(x-api-key|api-key|openai-api-key)\s*["']?\s*[:=]\s*["']?[^"'\s,;}]+/gi,
    "[已隐藏]",
  ],
  [/\bbearer\s+[A-Za-z0-9._~+/=-]+/gi, "[已隐藏]"],
  [/\bsk-[A-Za-z0-9_-]{6,}\b/g, "[已隐藏]"],
];

export function redactSensitiveText(text: string, secrets: readonly string[] = []): string {
  let result = text;
  for (const secret of secrets) {
    if (!secret) continue;
    result = result.split(secret).join("[已隐藏]");
  }
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function truncate(text: string): string {
  return text.length > MAX_ERROR_DETAIL_CHARS
    ? `${text.slice(0, MAX_ERROR_DETAIL_CHARS)}…`
    : text;
}

export function formatAiErrorMessage(
  kind: AiErrorKind,
  detail?: string | null,
  secrets: readonly string[] = [],
): string {
  const label = AI_ERROR_LABELS[kind];
  const raw = detail ?? "";
  const cleaned = truncate(raw.replace(/\s+/g, " ").trim());
  const redacted = redactSensitiveText(cleaned, secrets).trim();
  if (!redacted) return label;
  if (redacted === label || redacted.startsWith(`${label}：`)) return redacted;
  return `${label}：${redacted}`;
}

export type ModelErrorContext = {
  secrets?: readonly string[];
  signal?: AbortSignal;
  timedOut?: boolean;
  cancelled?: boolean;
};

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as Record<string, unknown>;
  for (const key of ["status", "statusCode", "httpStatusCode"]) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  const response = record.response;
  if (typeof response === "object" && response !== null) {
    const status = (response as Record<string, unknown>).status;
    if (typeof status === "number" && Number.isFinite(status)) return status;
  }
  return undefined;
}

function messageOf(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    if (typeof record.errorMessage === "string") return record.errorMessage;
    if (typeof record.message === "string") return record.message;
  }
  return "";
}

function nameOf(error: unknown): string {
  if (typeof error === "object" && error !== null && "name" in error) {
    return String((error as { name: unknown }).name);
  }
  return "";
}

export function detectAiErrorKind(input: {
  message?: string;
  name?: string;
  status?: number | null;
  timedOut?: boolean;
  cancelled?: boolean;
}): AiErrorKind {
  const text = input.message ?? "";
  const lower = text.toLowerCase();
  const status = input.status ?? undefined;
  const name = input.name ?? "";

  if (
    input.timedOut ||
    text.includes(AI_ERROR_LABELS.timeout) ||
    name === "TimeoutError" ||
    status === 408 ||
    status === 504 ||
    /timed?\s*out|timeout|etimedout|esockettimedout|deadline exceeded/.test(lower)
  ) {
    return "timeout";
  }
  if (
    input.cancelled ||
    text.includes(AI_ERROR_LABELS.cancelled) ||
    name === "AbortError" ||
    name === "APIUserAbortError" ||
    /request was aborted|aborted|abort/.test(lower)
  ) {
    return "cancelled";
  }
  if (
    text.includes(AI_ERROR_LABELS.rate_limit) ||
    status === 429 ||
    /\b429\b|rate[\s_-]*limit|too many requests|insufficient_quota|quota exceeded|overloaded/.test(
      lower,
    )
  ) {
    return "rate_limit";
  }
  if (text.includes(AI_ERROR_LABELS.invalid_output)) {
    return "invalid_output";
  }
  return "provider";
}

export function toAiError(error: unknown, context: ModelErrorContext = {}): AiError {
  if (error instanceof AiError) {
    const message = redactSensitiveText(error.message, context.secrets ?? []);
    return new AiError(error.kind, message);
  }
  const message = messageOf(error);
  const status = statusOf(error);
  const name = nameOf(error);
  const kind = detectAiErrorKind({
    message,
    name,
    status,
    timedOut: context.timedOut,
    cancelled: context.cancelled ?? context.signal?.aborted,
  });
  return new AiError(kind, formatAiErrorMessage(kind, message, context.secrets));
}
