import { describe, expect, it } from "vitest";
import {
  AI_ERROR_LABELS,
  AiError,
  detectAiErrorKind,
  formatAiErrorMessage,
  redactSensitiveText,
  toAiError,
} from "./errors";

const classifyForTest = toAiError;

describe("lib/ai 错误分类与脱敏", () => {
  it("按状态码与消息模式分类 provider / rate_limit / timeout / cancelled", () => {
    expect(classifyForTest({ status: 500, message: "Internal server error" }).kind).toBe(
      "provider",
    );
    expect(classifyForTest({ status: 401, message: "Unauthorized" }).kind).toBe("provider");
    expect(classifyForTest({ status: 429, message: "Too Many Requests" }).kind).toBe(
      "rate_limit",
    );
    expect(classifyForTest(new Error("rate limit exceeded")).kind).toBe("rate_limit");
    expect(classifyForTest({ status: 408, message: "Request Timeout" }).kind).toBe("timeout");
    expect(classifyForTest({ status: 504, message: "Gateway Timeout" }).kind).toBe("timeout");
    expect(classifyForTest(new Error("Request timed out")).kind).toBe("timeout");
    expect(classifyForTest(new Error("ETIMEDOUT")).kind).toBe("timeout");

    const abort = new Error("Request was aborted");
    abort.name = "AbortError";
    expect(classifyForTest(abort).kind).toBe("cancelled");
    expect(classifyForTest(new Error("Request was aborted")).kind).toBe("cancelled");
    expect(classifyForTest(new Error("boom"), { timedOut: true }).kind).toBe("timeout");
    expect(classifyForTest(new Error("boom"), { cancelled: true }).kind).toBe("cancelled");
  });

  it("识别中文分类标签，不重复拼接前缀", () => {
    expect(detectAiErrorKind({ message: AI_ERROR_LABELS.timeout })).toBe("timeout");
    expect(detectAiErrorKind({ message: AI_ERROR_LABELS.rate_limit })).toBe("rate_limit");
    expect(detectAiErrorKind({ message: AI_ERROR_LABELS.cancelled })).toBe("cancelled");
    expect(detectAiErrorKind({ message: AI_ERROR_LABELS.invalid_output })).toBe(
      "invalid_output",
    );
    expect(detectAiErrorKind({ message: "429 rate_limit_error" })).toBe("rate_limit");
  });

  it("错误消息脱敏：移除 API Key、Authorization/Bearer 与 x-api-key，并截断过长文本", () => {
    const key = "sk-super-secret-key-987654";
    const message = [
      `401 Unauthorized for key ${key}`,
      "Authorization: Bearer abc.def.ghi",
      '{"x-api-key":"another-secret"}',
      "api-key=plain-secret",
      "prefix sk-another-token-123456 suffix",
    ].join("\n");
    const redacted = redactSensitiveText(message, [key]);
    expect(redacted).not.toContain(key);
    expect(redacted).not.toContain("abc.def.ghi");
    expect(redacted).not.toContain("another-secret");
    expect(redacted).not.toContain("plain-secret");
    expect(redacted).not.toContain("sk-another-token-123456");
    expect(redacted).toContain("[已隐藏]");

    const formatted = formatAiErrorMessage("provider", "x".repeat(1000), [key]);
    expect(formatted.length).toBeLessThanOrEqual(320);
    expect(formatted.startsWith("模型服务错误：")).toBe(true);
  });

  it("toAiError 返回带中文分类的消息，已分类错误保持幂等", () => {
    const error = toAiError(
      new Error("429 rate limited for sk-test-secret-abcdef"),
      { secrets: ["sk-test-secret-abcdef"] },
    );
    expect(error).toBeInstanceOf(AiError);
    expect(error.kind).toBe("rate_limit");
    expect(error.message).toContain("模型服务限流");
    expect(error.message).not.toContain("sk-test-secret-abcdef");

    const again = toAiError(error, { secrets: ["sk-test-secret-abcdef"] });
    expect(again.kind).toBe("rate_limit");
    expect(again.message).toBe(error.message);
  });
});
