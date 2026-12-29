import { describe, expect, it } from "vitest";
import {
  ALLOWED_LOG_FIELDS,
  createJsonLogger,
  redactSensitiveText,
  sanitizeLogFields,
  sensitiveEnvValues,
  truncateText,
} from ".";
import {
  formatDurationMs,
  formatRunCost,
  splitPreview,
  formatToolPayload,
} from "./display";

describe("脱敏工具", () => {
  it("按模式隐藏密钥、密码、Cookie 与 Bearer 令牌", () => {
    const text = [
      "Authorization: Bearer abc.def.ghi",
      "x-api-key: sk-live-123456",
      "api_key=plain-secret-value",
      "password=hunter2",
      "Cookie: session=abc123; theme=dark",
      '{ "cookie": "json-session=xyz789" }',
      "自定义 sk-abcdef123456",
    ].join("\n");
    const redacted = redactSensitiveText(text);
    expect(redacted).not.toContain("abc.def.ghi");
    expect(redacted).not.toContain("sk-live-123456");
    expect(redacted).not.toContain("plain-secret-value");
    expect(redacted).not.toContain("hunter2");
    expect(redacted).not.toContain("session=abc123");
    expect(redacted).not.toContain("json-session=xyz789");
    expect(redacted).not.toContain("sk-abcdef123456");
    expect(redacted).toContain("[已隐藏]");
  });

  it("额外 secrets 按字面值精确替换，空值忽略", () => {
    const result = redactSensitiveText("token is top-secret-xyz!", ["top-secret-xyz", ""]);
    expect(result).toBe("token is [已隐藏]!");
  });

  it("truncateText 超长时截断并追加省略号", () => {
    expect(truncateText("abcdef", 3)).toBe("abc…");
    expect(truncateText("abc", 3)).toBe("abc");
  });

  it("sensitiveEnvValues 仅收集长度不小于 4 的已知密钥变量", () => {
    expect(
      sensitiveEnvValues({
        OPENAI_API_KEY: "sk-openai-123456",
        LANGFUSE_SECRET_KEY: "abc",
        RESEARCH_SEARCH_API_KEY: "  tavily-key  ",
        OTHER: "ignored",
      }),
    ).toEqual(["sk-openai-123456", "tavily-key"]);
  });
});

describe("结构化 JSON 日志", () => {
  it("只保留白名单字段，丢弃正文、参数、记忆与任意额外字段", () => {
    const fields = sanitizeLogFields({
      run_id: "run-1",
      tool: "write_note",
      duration_ms: 12,
      status: "done",
      input: "用户正文内容",
      messages: [{ role: "user", content: "secret" }],
      arguments: { note: "工具参数正文" },
      api_key: "sk-should-not-appear",
      nested: { anything: true },
    });
    expect(fields).toEqual({
      run_id: "run-1",
      tool: "write_note",
      duration_ms: 12,
      status: "done",
    });
    expect(Object.keys(fields).every((key) => (ALLOWED_LOG_FIELDS as readonly string[]).includes(key))).toBe(true);
  });

  it("字符串字段脱敏并截断，非有限数字被丢弃", () => {
    const fields = sanitizeLogFields(
      {
        reason: `Bearer secret-token ${"x".repeat(200)} custom-secret`,
        duration_ms: Number.NaN,
        attempts: 2,
        approval_id: null,
      },
      ["custom-secret"],
    );
    expect(String(fields.reason)).not.toContain("secret-token");
    expect(String(fields.reason)).not.toContain("custom-secret");
    expect(String(fields.reason).length).toBeLessThanOrEqual(161);
    expect(fields).not.toHaveProperty("duration_ms");
    expect(fields.attempts).toBe(2);
    expect(fields.approval_id).toBeNull();
  });

  it("输出包含 ts/level/event 的 JSON 行，warn/error 走 stderr 等级", () => {
    const lines: Array<{ line: string; level: string }> = [];
    const log = createJsonLogger({
      sink: (line, level) => lines.push({ line, level }),
      now: () => new Date("2026-12-30T00:00:00.000Z"),
      secrets: ["top-secret"],
    });
    log.info("run_completed", { run_id: "run-1", reason: "top-secret", input: "正文" });
    log.warn("run_failed", { run_id: "run-2", error_kind: "timeout" });
    expect(lines).toHaveLength(2);
    const first = JSON.parse(lines[0].line) as Record<string, unknown>;
    expect(first).toMatchObject({
      ts: "2026-12-30T00:00:00.000Z",
      level: "info",
      event: "run_completed",
      run_id: "run-1",
      reason: "[已隐藏]",
    });
    expect(first).not.toHaveProperty("input");
    expect(lines[1].level).toBe("warn");
    expect(JSON.parse(lines[1].line)).toMatchObject({
      level: "warn",
      event: "run_failed",
      error_kind: "timeout",
    });
  });

  it("事件名非法字符被替换", () => {
    const lines: string[] = [];
    const log = createJsonLogger({ sink: (line) => lines.push(line) });
    log.info("bad event name!", {});
    expect(JSON.parse(lines[0]).event).toBe("bad_event_name_");
  });
});

describe("展示格式化", () => {
  it("splitPreview 仅超长时截断", () => {
    expect(splitPreview("short", 10)).toEqual({
      full: "short",
      preview: "short",
      truncated: false,
    });
    const long = splitPreview("0123456789abc", 10);
    expect(long).toEqual({
      full: "0123456789abc",
      preview: "0123456789…",
      truncated: true,
    });
  });

  it("formatToolPayload 序列化对象并在截断时保留完整内容", () => {
    const payload = formatToolPayload({ note: "x".repeat(50) }, 20);
    expect(payload.truncated).toBe(true);
    expect(payload.preview.length).toBe(21);
    expect(payload.full).toContain('"note"');
    expect(formatToolPayload(null)).toEqual({ full: "", preview: "", truncated: false });
  });

  it("formatDurationMs 按毫秒/秒/分格式化", () => {
    expect(formatDurationMs(0)).toBe("0 ms");
    expect(formatDurationMs(999)).toBe("999 ms");
    expect(formatDurationMs(1500)).toBe("1.50 s");
    expect(formatDurationMs(61_000)).toBe("1 分 1 秒");
    expect(formatDurationMs(null)).toBe("—");
  });

  it("formatRunCost 区分已定价、混合与未定价", () => {
    expect(formatRunCost({ costMicros: 0, pricedCalls: 0, unpricedCalls: 0 })).toBe("暂无调用");
    expect(formatRunCost({ costMicros: 0, pricedCalls: 0, unpricedCalls: 2 })).toBe(
      "未定价（2 次调用）",
    );
    expect(formatRunCost({ costMicros: 1234, pricedCalls: 1, unpricedCalls: 0 })).toBe("$0.001234");
    expect(formatRunCost({ costMicros: 1234, pricedCalls: 1, unpricedCalls: 2 })).toBe(
      "$0.001234 · 另有 2 次未定价调用",
    );
  });
});
