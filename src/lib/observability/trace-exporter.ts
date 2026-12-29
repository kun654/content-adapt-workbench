import { createHash } from "node:crypto";
import { redactSensitiveText, truncateText } from "./redact";
import type { JsonLogger } from "./logger";

export const DEFAULT_TRACE_TIMEOUT_MS = 3000;

export const TRACE_SPAN_NAMES = [
  "run",
  "run.error",
  "model.call",
  "tool.call",
  "approval.request",
  "approval.decision",
  "approval.completed",
] as const;

export type TraceSpanName = (typeof TRACE_SPAN_NAMES)[number];

const ALLOWED_SPAN_NAME_SET: ReadonlySet<string> = new Set(TRACE_SPAN_NAMES);

export const TRACE_SPAN_STATUSES = [
  "ok",
  "error",
  "failed",
  "completed",
  "pending",
  "waiting",
  "approved",
  "rejected",
  "expired",
  "cancelled",
  "uncertain",
  "requeued",
  "running",
  "dispatching",
] as const;

const ALLOWED_STATUS_SET: ReadonlySet<string> = new Set(TRACE_SPAN_STATUSES);

const STRING_ATTRIBUTE_KEYS = [
  "strategy",
  "permission_mode",
  "model_provider",
  "model_name",
  "tool_name",
  "tool_risk_level",
  "tool_status",
  "approval_status",
  "error_kind",
  "cost_status",
] as const;

const NUMBER_ATTRIBUTE_KEYS = [
  "prompt_tokens",
  "completion_tokens",
  "admission_wait_ms",
  "provider_latency_ms",
  "cost_micros",
] as const;

const STRING_ATTRIBUTE_SET: ReadonlySet<string> = new Set(STRING_ATTRIBUTE_KEYS);
const NUMBER_ATTRIBUTE_SET: ReadonlySet<string> = new Set(NUMBER_ATTRIBUTE_KEYS);

const MAX_ATTRIBUTE_STRING_CHARS = 120;

export type ExportedTraceSpan = {
  name: string;
  timestamp: string;
  durationMs: number;
  status: string;
  runIdHash: string;
  projectIdHash: string | null;
  attributes: Record<string, string | number | null>;
};

export type TraceSpanInput = {
  name: string;
  runId: string;
  projectId?: string | null;
  timestamp?: Date | string;
  durationMs: number;
  status: string;
  attributes?: Record<string, unknown>;
};

export function hashIdentifier(value: string, length = 12): string {
  return createHash("sha256").update(value).digest("hex").slice(0, length);
}

function toIsoTimestamp(value: Date | string | undefined): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date(0).toISOString() : value.toISOString();
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date().toISOString();
}

function normalizeDuration(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

/**
 * 导出入口统一的白名单过滤：只保留显式列出的元数据，任何消息、PromptPlan、记忆、
 * 工具参数/结果、正文、路径、密钥或请求头等额外字段都会被丢弃。
 */
export function sanitizeTraceSpan(span: TraceSpanInput): ExportedTraceSpan {
  const name = ALLOWED_SPAN_NAME_SET.has(span.name) ? span.name : "unknown";
  const status = ALLOWED_STATUS_SET.has(span.status) ? span.status : "unknown";
  const attributes: Record<string, string | number | null> = {};
  const raw = span.attributes ?? {};
  for (const [key, value] of Object.entries(raw)) {
    if (STRING_ATTRIBUTE_SET.has(key)) {
      if (typeof value !== "string") continue;
      if (key === "cost_status" && value !== "priced" && value !== "unpriced" && value !== "none") {
        continue;
      }
      attributes[key] = truncateText(redactSensitiveText(value), MAX_ATTRIBUTE_STRING_CHARS);
    } else if (NUMBER_ATTRIBUTE_SET.has(key)) {
      if (key === "cost_micros" && value === null) {
        attributes[key] = null;
        continue;
      }
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      attributes[key] = Math.max(0, Math.round(value));
    }
  }
  return {
    name,
    timestamp: toIsoTimestamp(span.timestamp),
    durationMs: normalizeDuration(span.durationMs),
    status,
    runIdHash: hashIdentifier(span.runId),
    projectIdHash: span.projectId ? hashIdentifier(span.projectId) : null,
    attributes,
  };
}

export function hashSampleValue(runId: string, spanName: string): number {
  const digest = createHash("sha256").update(`${runId}:${spanName}`).digest();
  return digest.readUInt32BE(0) / 0x1_0000_0000;
}

export function isAlwaysSampledSpan(
  span: Pick<TraceSpanInput, "name" | "status" | "attributes">,
): boolean {
  if (span.name.startsWith("approval")) return true;
  if (span.status === "error" || span.status === "failed") return true;
  const errorKind = span.attributes?.error_kind;
  return typeof errorKind === "string" && errorKind.length > 0;
}

export function shouldSampleSpan(
  span: Pick<TraceSpanInput, "name" | "status" | "runId" | "attributes">,
  sampleRate: number,
): boolean {
  const rate = Number.isFinite(sampleRate) ? Math.min(1, Math.max(0, sampleRate)) : 1;
  if (isAlwaysSampledSpan(span)) return true;
  if (rate >= 1) return true;
  if (rate <= 0) return false;
  return hashSampleValue(span.runId, span.name) < rate;
}

export type TraceExportOptions = {
  signal?: AbortSignal;
};

export type TraceExporter = {
  exportSpan(span: ExportedTraceSpan, options?: TraceExportOptions): Promise<void> | void;
};

export const noopTraceExporter: TraceExporter = {
  exportSpan: () => undefined,
};

export type TraceExportMode = "off" | "otel" | "langfuse";

export type TraceExportConfig = {
  mode: TraceExportMode;
  exporter: TraceExporter;
  sampleRate: number;
  timeoutMs: number;
};

function parseSampleRate(raw: string | undefined): number {
  const value = raw?.trim();
  if (!value) return 1;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return 1;
  return parsed;
}

function parseTimeoutMs(raw: string | undefined): number {
  const value = raw?.trim();
  if (!value) return DEFAULT_TRACE_TIMEOUT_MS;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return DEFAULT_TRACE_TIMEOUT_MS;
  return parsed;
}

function parseHttpUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  options?: TraceExportOptions,
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: options?.signal,
  });
  if (!response.ok) {
    throw new Error(`trace_export_http_${response.status}`);
  }
  await response.text().catch(() => "");
}

function otlpAttributeValue(value: string | number | null): Record<string, unknown> | null {
  if (value === null) return null;
  if (typeof value === "number") {
    return Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value };
  }
  return { stringValue: value };
}

function createOtelExporter(endpoint: string): TraceExporter {
  const url = endpoint.endsWith("/v1/traces") ? endpoint : `${endpoint}/v1/traces`;
  return {
    async exportSpan(span, options) {
      const startMs = new Date(span.timestamp).getTime();
      const safeStart = Number.isNaN(startMs) ? 0 : startMs;
      const endMs = safeStart + span.durationMs;
      const traceId = hashIdentifier(span.runIdHash, 32);
      const spanId = hashIdentifier(
        `${span.runIdHash}:${span.name}:${span.timestamp}:${span.durationMs}:${JSON.stringify(span.attributes)}`,
        16,
      );
      const attributes = Object.entries(span.attributes)
        .map(([key, value]) => {
          const encoded = otlpAttributeValue(value);
          return encoded ? { key, value: encoded } : null;
        })
        .filter((item): item is { key: string; value: Record<string, unknown> } => item !== null);
      const payload = {
        resourceSpans: [
          {
            resource: {
              attributes: [
                { key: "service.name", value: { stringValue: "creator-workbench" } },
              ],
            },
            scopeSpans: [
              {
                scope: { name: "workbench.observability" },
                spans: [
                  {
                    traceId,
                    spanId,
                    name: span.name,
                    startTimeUnixNano: `${safeStart}000000`,
                    endTimeUnixNano: `${endMs}000000`,
                    attributes,
                    status: {
                      code: span.status === "error" || span.status === "failed" ? 2 : 1,
                      ...(span.status !== "ok" ? { message: span.status } : {}),
                    },
                  },
                ],
              },
            ],
          },
        ],
      };
      await postJson(url, {}, payload, options);
    },
  };
}

function createLangfuseExporter(input: {
  baseUrl: string;
  publicKey: string;
  secretKey: string;
}): TraceExporter {
  const authorization = `Basic ${Buffer.from(`${input.publicKey}:${input.secretKey}`).toString("base64")}`;
  return {
    async exportSpan(span, options) {
      const startMs = new Date(span.timestamp).getTime();
      const safeStart = Number.isNaN(startMs) ? 0 : startMs;
      const endMs = safeStart + span.durationMs;
      const id = hashIdentifier(
        `${span.runIdHash}:${span.name}:${span.timestamp}:${span.durationMs}`,
        24,
      );
      const payload = {
        batch: [
          {
            id,
            type: "span-create",
            timestamp: span.timestamp,
            body: {
              id,
              traceId: hashIdentifier(span.runIdHash, 32),
              name: span.name,
              startTime: span.timestamp,
              endTime: new Date(endMs).toISOString(),
              level: span.status === "error" || span.status === "failed" ? "ERROR" : "DEFAULT",
              metadata: { status: span.status, ...span.attributes },
            },
          },
        ],
      };
      await postJson(
        `${input.baseUrl}/api/public/ingestion`,
        { Authorization: authorization },
        payload,
        options,
      );
    },
  };
}

export function loadTraceExportConfig(
  env: Record<string, string | undefined> = process.env,
): TraceExportConfig {
  const sampleRate = parseSampleRate(env.OBSERVABILITY_SAMPLE_RATE);
  const timeoutMs = parseTimeoutMs(env.OBSERVABILITY_EXPORT_TIMEOUT_MS);
  const requested = env.OBSERVABILITY_EXPORT?.trim().toLowerCase();
  const disabled = (): TraceExportConfig => ({
    mode: "off",
    exporter: noopTraceExporter,
    sampleRate,
    timeoutMs,
  });
  if (!requested || requested === "off") return disabled();
  if (requested === "otel") {
    const endpoint = parseHttpUrl(env.OTEL_EXPORTER_OTLP_ENDPOINT);
    if (!endpoint) return disabled();
    return { mode: "otel", exporter: createOtelExporter(endpoint), sampleRate, timeoutMs };
  }
  if (requested === "langfuse") {
    const publicKey = env.LANGFUSE_PUBLIC_KEY?.trim();
    const secretKey = env.LANGFUSE_SECRET_KEY?.trim();
    const baseUrl = parseHttpUrl(env.LANGFUSE_BASE_URL?.trim() || "https://cloud.langfuse.com");
    if (!publicKey || !secretKey || !baseUrl) return disabled();
    return {
      mode: "langfuse",
      exporter: createLangfuseExporter({ baseUrl, publicKey, secretKey }),
      sampleRate,
      timeoutMs,
    };
  }
  return disabled();
}

export type TraceDispatcherOptions = {
  exporter: TraceExporter;
  sampleRate?: number;
  timeoutMs?: number;
  logger?: JsonLogger;
};

export type TraceRuntime = {
  readonly mode: TraceExportMode;
  emit(span: TraceSpanInput): void;
  flush(): Promise<void>;
};

export function createTraceDispatcher(options: TraceDispatcherOptions): TraceRuntime {
  const exporter = options.exporter;
  const sampleRate = options.sampleRate ?? 1;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TRACE_TIMEOUT_MS;
  const logger = options.logger;
  const pending = new Set<Promise<void>>();

  const emit = (span: TraceSpanInput): void => {
    if (!shouldSampleSpan(span, sampleRate)) return;
    let sanitized: ExportedTraceSpan;
    try {
      sanitized = sanitizeTraceSpan(span);
    } catch {
      logger?.warn("trace_export_failed", { span: "unknown", error_kind: "invalid_span" });
      return;
    }
    const task = (async () => {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error("trace_export_timeout"));
          }, timeoutMs);
          timer.unref?.();
        });
        await Promise.race([
          Promise.resolve().then(() => exporter.exportSpan(sanitized, { signal: controller.signal })),
          timeoutPromise,
        ]);
      } catch (error) {
        const timedOut =
          error instanceof Error &&
          (error.message === "trace_export_timeout" || error.name === "AbortError");
        logger?.warn("trace_export_failed", {
          span: sanitized.name,
          error_kind: timedOut ? "timeout" : "exporter_error",
        });
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    })();
    pending.add(task);
    void task.finally(() => {
      pending.delete(task);
    });
  };

  return {
    mode: "off",
    emit,
    async flush() {
      while (pending.size > 0) {
        await Promise.all([...pending]);
      }
    },
  };
}

export function createTraceRuntime(
  env: Record<string, string | undefined> = process.env,
  options: { exporter?: TraceExporter; logger?: JsonLogger } = {},
): TraceRuntime {
  const config = loadTraceExportConfig(env);
  const exporter = options.exporter ?? config.exporter;
  const dispatcher = createTraceDispatcher({
    exporter,
    sampleRate: config.sampleRate,
    timeoutMs: config.timeoutMs,
    logger: options.logger,
  });
  return { ...dispatcher, mode: config.mode };
}
