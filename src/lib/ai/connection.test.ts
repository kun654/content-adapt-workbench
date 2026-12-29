import { describe, expect, it } from "vitest";
import { testModelConnection } from "./connection";
import { startMockOpenAI } from "./test-utils";

describe("lib/ai 连接测试", () => {
  it("配置不完整时返回 config 分类的中文错误，不泄露值", async () => {
    const result = await testModelConnection({
      env: {
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_BASE_URL: "https://secret-base.example/v1",
        OPENAI_API_KEY: "sk-config-secret-123",
      },
    });
    expect(result).toMatchObject({ ok: false, kind: "config" });
    if (!result.ok) {
      expect(result.message).toContain("模型配置不完整");
      expect(result.message).toContain("MODEL_NAME");
      expect(result.message).not.toContain("sk-config-secret-123");
      expect(result.message).not.toContain("secret-base.example");
    }
  });

  it("默认 fake 配置可完成测试并返回中文成功反馈", async () => {
    const result = await testModelConnection({ env: {} });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.provider).toBe("fake");
      expect(result.model).toBe("fake-model");
      expect(result.message).toContain("连接成功");
      expect(result.message).toContain("fake-model");
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    }
  });

  it("超时映射为 timeout 分类", async () => {
    const result = await testModelConnection({ env: {}, timeoutMs: 0 });
    expect(result).toMatchObject({ ok: false, kind: "timeout" });
    if (!result.ok) {
      expect(result.message).toContain("超时");
    }
  });

  it("上游限流时返回 rate_limit 中文分类且不回显 API Key", async () => {
    const secretKey = "secret-connection-test-key";
    const server = await startMockOpenAI((_request, response) => {
      response.writeHead(429, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          error: { message: `Rate limit reached for ${secretKey}`, type: "rate_limit_error" },
        }),
      );
    });
    try {
      const result = await testModelConnection({
        env: {
          MODEL_PROVIDER: "openai-compatible",
          OPENAI_BASE_URL: server.baseUrl,
          OPENAI_API_KEY: secretKey,
          MODEL_NAME: "mock-model",
        },
      });
      expect(result).toMatchObject({ ok: false, kind: "rate_limit" });
      if (!result.ok) {
        expect(result.message).toContain("模型服务限流");
        expect(result.message).not.toContain(secretKey);
      }
      expect(server.requests).toHaveLength(1);
      const body = server.requests[0]!.body as { max_tokens?: number; messages?: unknown[] };
      expect(body.max_tokens).toBe(32);
    } finally {
      await server.close();
    }
  });

  it("端点不可达时返回 provider 分类且不泄露 API Key", async () => {
    const runtimeError = await testModelConnection({
      env: {
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_BASE_URL: "http://127.0.0.1:1/v1",
        OPENAI_API_KEY: "sk-unreachable-secret",
        MODEL_NAME: "m",
      },
      timeoutMs: 1500,
    });
    expect(runtimeError).toMatchObject({ ok: false, kind: "provider" });
    if (!runtimeError.ok) {
      expect(runtimeError.message).not.toContain("sk-unreachable-secret");
    }
  });
});
