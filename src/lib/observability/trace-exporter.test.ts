import { afterEach, describe, expect, it, vi } from "vitest";
import { createJsonLogger } from "./logger";
import {
  createTraceDispatcher,
  createTraceRuntime,
  hashSampleValue,
  isAlwaysSampledSpan,
  loadTraceExportConfig,
  sanitizeTraceSpan,
  shouldSampleSpan,
  type ExportedTraceSpan,
} from "./trace-exporter";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function captureLogger() {
  const records: Record<string, unknown>[] = [];
  const logger = createJsonLogger({
    sink: (line) => records.push(JSON.parse(line) as Record<string, unknown>),
  });
  return { logger, records };
}

describe("导出配置与白名单", () => {
  it("默认关闭，不完整或非法配置回退 off", () => {
    expect(loadTraceExportConfig({}).mode).toBe("off");
    expect(loadTraceExportConfig({ OBSERVABILITY_EXPORT: "off" }).mode).toBe("off");
    expect(loadTraceExportConfig({ OBSERVABILITY_EXPORT: "unknown" }).mode).toBe("off");
    expect(loadTraceExportConfig({ OBSERVABILITY_EXPORT: "otel" }).mode).toBe("off");
    expect(
      loadTraceExportConfig({
        OBSERVABILITY_EXPORT: "otel",
        OTEL_EXPORTER_OTLP_ENDPOINT: "ftp://example.com",
      }).mode,
    ).toBe("off");
    expect(
      loadTraceExportConfig({ OBSERVABILITY_EXPORT: "langfuse", LANGFUSE_PUBLIC_KEY: "pk" }).mode,
    ).toBe("off");
    expect(
      loadTraceExportConfig({
        OBSERVABILITY_EXPORT: "langfuse",
        LANGFUSE_PUBLIC_KEY: "pk",
        LANGFUSE_SECRET_KEY: "sk",
        LANGFUSE_BASE_URL: "javascript:alert(1)",
      }).mode,
    ).toBe("off");
    const otel = loadTraceExportConfig({
      OBSERVABILITY_EXPORT: "otel",
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:4318/",
      OBSERVABILITY_SAMPLE_RATE: "0.25",
      OBSERVABILITY_EXPORT_TIMEOUT_MS: "1500",
    });
    expect(otel).toMatchObject({ mode: "otel", sampleRate: 0.25, timeoutMs: 1500 });
    const langfuse = loadTraceExportConfig({
      OBSERVABILITY_EXPORT: "langfuse",
      LANGFUSE_PUBLIC_KEY: "pk",
      LANGFUSE_SECRET_KEY: "sk",
    });
    expect(langfuse.mode).toBe("langfuse");
  });

  it("未启用或配置不全时 emit/flush 零网络请求", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const env of [
      {},
      { OBSERVABILITY_EXPORT: "otel" },
      { OBSERVABILITY_EXPORT: "langfuse", LANGFUSE_PUBLIC_KEY: "pk" },
    ]) {
      const trace = createTraceRuntime(env);
      expect(trace.mode).toBe("off");
      trace.emit({
        name: "run",
        runId: "run-1",
        durationMs: 10,
        status: "ok",
      });
      await trace.flush();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sanitizeTraceSpan 只输出白名单元数据并哈希标识", () => {
    const sanitized = sanitizeTraceSpan({
      name: "model.call",
      runId: "run-raw-id",
      projectId: "project-raw-id",
      timestamp: "2026-12-30T00:00:00.000Z",
      durationMs: 123.6,
      status: "ok",
      attributes: {
        model_provider: "openai",
        model_name: "gpt-x",
        prompt_tokens: 120,
        completion_tokens: 30,
        admission_wait_ms: 12,
        provider_latency_ms: 480,
        cost_status: "unpriced",
        cost_micros: null,
        // 以下都应被白名单丢弃
        messages: [{ role: "user", content: "私有正文内容" }],
        prompt: "完整 prompt 文本",
        memory: "记忆正文",
        tool_arguments: { note: "工具参数" },
        input: "用户输入",
        api_key: "sk-secret",
        authorization: "Bearer secret",
        run_id: "run-raw-id",
        project_id: "project-raw-id",
      },
    });
    expect(sanitized).toEqual({
      name: "model.call",
      timestamp: "2026-12-30T00:00:00.000Z",
      durationMs: 124,
      status: "ok",
      runIdHash: expect.stringMatching(/^[0-9a-f]{12}$/),
      projectIdHash: expect.stringMatching(/^[0-9a-f]{12}$/),
      attributes: {
        model_provider: "openai",
        model_name: "gpt-x",
        prompt_tokens: 120,
        completion_tokens: 30,
        admission_wait_ms: 12,
        provider_latency_ms: 480,
        cost_status: "unpriced",
        cost_micros: null,
      },
    });
    expect(sanitized.runIdHash).not.toBe("run-raw-id");
    expect(JSON.stringify(sanitized)).not.toContain("私有正文内容");
    expect(JSON.stringify(sanitized)).not.toContain("工具参数");
    expect(JSON.stringify(sanitized)).not.toContain("sk-secret");
  });

  it("未知 span 名称/状态降级为 unknown，非法字符串属性被过滤并脱敏", () => {
    const sanitized = sanitizeTraceSpan({
      name: "secret.span",
      runId: "run-1",
      durationMs: -5,
      status: "weird",
      attributes: {
        error_kind: "Bearer abcdef123456",
        tool_name: 42,
        tool_risk_level: "write",
        cost_status: "bogus",
        prompt_tokens: -10,
        completion_tokens: Number.NaN,
      },
    });
    expect(sanitized.name).toBe("unknown");
    expect(sanitized.status).toBe("unknown");
    expect(sanitized.durationMs).toBe(0);
    expect(sanitized.attributes).toEqual({
      error_kind: "Bearer [已隐藏]",
      tool_risk_level: "write",
      prompt_tokens: 0,
    });
  });
});

describe("确定性采样", () => {
  it("hash(run_id + span 名) 稳定且分布可复现", () => {
    const first = hashSampleValue("run-1", "model.call");
    expect(hashSampleValue("run-1", "model.call")).toBe(first);
    expect(hashSampleValue("run-2", "model.call")).not.toBe(first);
    expect(hashSampleValue("run-1", "tool.call")).not.toBe(first);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(1);
  });

  it("错误与审批 span 始终导出，普通 span 按采样率稳定判定", () => {
    expect(isAlwaysSampledSpan({ name: "approval.request", status: "pending" })).toBe(true);
    expect(isAlwaysSampledSpan({ name: "approval.decision", status: "rejected" })).toBe(true);
    expect(isAlwaysSampledSpan({ name: "run.error", status: "error" })).toBe(true);
    expect(isAlwaysSampledSpan({ name: "tool.call", status: "failed" })).toBe(true);
    expect(isAlwaysSampledSpan({ name: "run", status: "ok", attributes: { error_kind: "timeout" } })).toBe(true);
    expect(isAlwaysSampledSpan({ name: "run", status: "ok" })).toBe(false);

    const span = { name: "model.call", runId: "run-sampling", status: "ok" };
    expect(shouldSampleSpan(span, 1)).toBe(true);
    expect(shouldSampleSpan(span, 0)).toBe(false);
    expect(shouldSampleSpan(span, 0.5)).toBe(shouldSampleSpan(span, 0.5));
    expect(
      shouldSampleSpan({ name: "approval.request", runId: "run-sampling", status: "pending" }, 0),
    ).toBe(true);
    expect(
      shouldSampleSpan({ name: "run.error", runId: "run-sampling", status: "error" }, 0),
    ).toBe(true);
  });
});

describe("导出失败隔离与协议载荷", () => {
  it("假导出器收到脱敏后的 span；成功与审批关键事件正常导出", async () => {
    const received: ExportedTraceSpan[] = [];
    const trace = createTraceDispatcher({
      exporter: { exportSpan: (span) => void received.push(span) },
    });
    trace.emit({
      name: "tool.call",
      runId: "run-1",
      projectId: "project-1",
      durationMs: 20,
      status: "completed",
      attributes: {
        tool_name: "write_note",
        tool_risk_level: "write",
        tool_status: "completed",
        result: "工具结果正文不应导出",
      },
    });
    trace.emit({
      name: "approval.request",
      runId: "run-1",
      durationMs: 0,
      status: "pending",
      attributes: { tool_name: "write_note", approval_status: "pending", reason: "参数正文" },
    });
    await trace.flush();
    expect(received).toHaveLength(2);
    expect(received[0]).toMatchObject({
      name: "tool.call",
      status: "completed",
      attributes: {
        tool_name: "write_note",
        tool_risk_level: "write",
        tool_status: "completed",
      },
    });
    expect(JSON.stringify(received)).not.toContain("工具结果正文");
    expect(JSON.stringify(received)).not.toContain("参数正文");
  });

  it("导出器同步抛错、异步拒绝或超时都不阻塞运行并只记录安全告警", async () => {
    const { logger, records } = captureLogger();
    const cases = [
      {
        exporter: {
          exportSpan: () => {
            throw new Error("sync boom secret=sk-123456");
          },
        },
        errorKind: "exporter_error",
      },
      {
        exporter: {
          exportSpan: () => Promise.reject(new Error("async boom Authorization: Bearer x")),
        },
        errorKind: "exporter_error",
      },
      {
        exporter: {
          exportSpan: () => new Promise<void>(() => {}),
        },
        errorKind: "timeout",
      },
    ];
    for (const item of cases) {
      records.length = 0;
      const trace = createTraceDispatcher({
        exporter: item.exporter,
        timeoutMs: 20,
        logger,
      });
      const started = Date.now();
      trace.emit({ name: "run", runId: "run-fail", durationMs: 1, status: "ok" });
      await trace.flush();
      expect(Date.now() - started).toBeLessThan(1000);
      const failure = records.find((record) => record.event === "trace_export_failed");
      expect(failure).toMatchObject({
        level: "warn",
        span: "run",
        error_kind: item.errorKind,
      });
      expect(JSON.stringify(failure)).not.toContain("secret");
      expect(JSON.stringify(failure)).not.toContain("Authorization");
    }
  });

  it("OTLP 导出发送到 /v1/traces 且载荷只含白名单属性", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const trace = createTraceRuntime({
      OBSERVABILITY_EXPORT: "otel",
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector.local:4318",
    });
    trace.emit({
      name: "model.call",
      runId: "run-otel",
      projectId: "project-otel",
      timestamp: new Date("2026-12-30T00:00:00.000Z"),
      durationMs: 50,
      status: "ok",
      attributes: {
        model_provider: "openai",
        model_name: "gpt-x",
        prompt_tokens: 10,
        completion_tokens: 5,
        admission_wait_ms: 4,
        provider_latency_ms: 46,
        cost_status: "priced",
        cost_micros: 123,
        messages: "不应出现",
      },
    });
    await trace.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://collector.local:4318/v1/traces");
    const body = JSON.parse(String(init.body)) as {
      resourceSpans: Array<{ scopeSpans: Array<{ spans: Array<Record<string, unknown>> }> }>;
    };
    const span = body.resourceSpans[0].scopeSpans[0].spans[0];
    expect(span).toMatchObject({
      name: "model.call",
      startTimeUnixNano: "1798588800000000000",
      endTimeUnixNano: "1798588800050000000",
      status: { code: 1 },
    });
    expect(String(init.body)).not.toContain("不应出现");
    expect(String(init.body)).not.toContain("run-otel");
    expect(String(init.body)).not.toContain("project-otel");
    const keys = (span.attributes as Array<{ key: string }>).map((item) => item.key);
    expect(keys).toEqual([
      "model_provider",
      "model_name",
      "prompt_tokens",
      "completion_tokens",
      "admission_wait_ms",
      "provider_latency_ms",
      "cost_status",
      "cost_micros",
    ]);
  });

  it("Langfuse 导出使用 Basic 鉴权并发送到 ingestion 端点", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const trace = createTraceRuntime({
      OBSERVABILITY_EXPORT: "langfuse",
      LANGFUSE_PUBLIC_KEY: "pk-1",
      LANGFUSE_SECRET_KEY: "sk-1",
      LANGFUSE_BASE_URL: "https://langfuse.local",
    });
    trace.emit({
      name: "run",
      runId: "run-langfuse",
      durationMs: 10,
      status: "ok",
      attributes: { strategy: "grounded_agent_loop", permission_mode: "ask", memory: "不应导出" },
    });
    await trace.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://langfuse.local/api/public/ingestion");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from("pk-1:sk-1").toString("base64")}`,
    );
    expect(String(init.body)).toContain("span-create");
    expect(String(init.body)).toContain("grounded_agent_loop");
    expect(String(init.body)).not.toContain("不应导出");
    expect(String(init.body)).not.toContain("run-langfuse");
  });
});
