import { redactSensitiveText, truncateText } from "./redact";

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogValue = string | number | boolean | null;

export type JsonLogRecord = {
  ts: string;
  level: LogLevel;
  event: string;
} & Record<string, LogValue>;

/**
 * 结构化日志字段白名单：只允许运维元数据，正文/记忆/工具参数/密钥等一律不接收。
 */
export const ALLOWED_LOG_FIELDS = [
  "run_id",
  "job_id",
  "project_id",
  "approval_id",
  "tool",
  "tool_call_id",
  "span",
  "status",
  "duration_ms",
  "admission_wait_ms",
  "provider_latency_ms",
  "error_kind",
  "reason",
  "attempts",
  "poll_ms",
  "model_provider",
  "model_name",
  "prompt_tokens",
  "completion_tokens",
  "cost_status",
  "unpriced_calls",
] as const;

const ALLOWED_FIELD_SET: ReadonlySet<string> = new Set(ALLOWED_LOG_FIELDS);
const MAX_FIELD_STRING_CHARS = 160;

export function sanitizeLogFields(
  fields: Record<string, unknown>,
  secrets: readonly string[] = [],
): Record<string, LogValue> {
  const result: Record<string, LogValue> = {};
  for (const [key, raw] of Object.entries(fields)) {
    if (!ALLOWED_FIELD_SET.has(key)) continue;
    if (raw === null || typeof raw === "boolean") {
      result[key] = raw;
    } else if (typeof raw === "number") {
      if (Number.isFinite(raw)) result[key] = raw;
    } else if (typeof raw === "string") {
      result[key] = truncateText(redactSensitiveText(raw, secrets), MAX_FIELD_STRING_CHARS);
    }
  }
  return result;
}

export type JsonLogger = {
  log: (level: LogLevel, event: string, fields?: Record<string, unknown>) => void;
  debug: (event: string, fields?: Record<string, unknown>) => void;
  info: (event: string, fields?: Record<string, unknown>) => void;
  warn: (event: string, fields?: Record<string, unknown>) => void;
  error: (event: string, fields?: Record<string, unknown>) => void;
};

export type JsonLoggerOptions = {
  sink?: (line: string, level: LogLevel) => void;
  secrets?: readonly string[];
  now?: () => Date;
};

function defaultSink(line: string, level: LogLevel): void {
  if (level === "warn" || level === "error") {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

function sanitizeEvent(event: string, secrets: readonly string[]): string {
  const cleaned = truncateText(redactSensitiveText(event, secrets), 64).replace(/[^a-zA-Z0-9_.-]/g, "_");
  return cleaned || "invalid_event";
}

export function createJsonLogger(options: JsonLoggerOptions = {}): JsonLogger {
  const sink = options.sink ?? defaultSink;
  const secrets = options.secrets ?? [];
  const now = options.now ?? (() => new Date());
  const log = (level: LogLevel, event: string, fields: Record<string, unknown> = {}): void => {
    const record: JsonLogRecord = {
      ts: now().toISOString(),
      level,
      event: sanitizeEvent(event, secrets),
      ...sanitizeLogFields(fields, secrets),
    };
    try {
      sink(JSON.stringify(record), level);
    } catch {
      // 日志输出失败不影响主流程。
    }
  };
  return {
    log,
    debug: (event, fields) => log("debug", event, fields),
    info: (event, fields) => log("info", event, fields),
    warn: (event, fields) => log("warn", event, fields),
    error: (event, fields) => log("error", event, fields),
  };
}

export const logger: JsonLogger = createJsonLogger();

export function silentLogger(): JsonLogger {
  return createJsonLogger({ sink: () => {} });
}
