import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_PROVIDER,
  FAKE_MODEL_NAME,
  getPublicModelConfig,
  loadModelConfig,
  MODEL_PROVIDER_LABELS,
  ModelConfigError,
  requireModelConfig,
} from "./config";

describe("lib/ai 配置解析", () => {
  it("未配置环境变量时默认使用 fake，模型名固定且不要求 Key/Base URL", () => {
    const state = loadModelConfig({});
    expect(DEFAULT_MODEL_PROVIDER).toBe("fake");
    expect(state.config).toEqual({
      provider: "fake",
      modelName: FAKE_MODEL_NAME,
      baseUrl: null,
      apiKey: null,
    });
    expect(state.publicConfig).toEqual({
      provider: "fake",
      providerLabel: MODEL_PROVIDER_LABELS.fake,
      modelName: FAKE_MODEL_NAME,
      baseUrl: null,
      apiKeyConfigured: false,
      missingVariables: [],
      valid: true,
      error: null,
    });
  });

  it("fake 允许自定义模型名，但不会把 OpenAPI Key 视为已配置或暴露", () => {
    const state = loadModelConfig({
      MODEL_PROVIDER: "fake",
      MODEL_NAME: " fake-custom ",
      OPENAI_API_KEY: "sk-fake-should-not-leak",
      OPENAI_BASE_URL: "https://example.com/v1",
    });
    expect(state.config).toEqual({
      provider: "fake",
      modelName: "fake-custom",
      baseUrl: null,
      apiKey: null,
    });
    expect(state.publicConfig.apiKeyConfigured).toBe(false);
    expect(state.publicConfig.baseUrl).toBeNull();
    expect(JSON.stringify(state.publicConfig)).not.toContain("sk-fake-should-not-leak");
  });

  it("非法 MODEL_PROVIDER 报错并列出合法值", () => {
    const state = loadModelConfig({ MODEL_PROVIDER: "anthropic" });
    expect(state.config).toBeNull();
    expect(state.publicConfig.valid).toBe(false);
    expect(state.publicConfig.provider).toBeNull();
    expect(state.publicConfig.error).toContain("MODEL_PROVIDER");
    expect(state.publicConfig.error).toContain("fake");
    expect(state.publicConfig.error).toContain("openai-compatible");
  });

  it("openai-compatible 缺项时只列变量名，不打印值", () => {
    const state = loadModelConfig({
      MODEL_PROVIDER: "openai-compatible",
      OPENAI_BASE_URL: "https://secret-host.example/v1",
    });
    expect(state.config).toBeNull();
    expect(state.publicConfig.valid).toBe(false);
    expect(state.publicConfig.missingVariables).toEqual(["OPENAI_API_KEY", "MODEL_NAME"]);
    expect(state.publicConfig.error).toContain("OPENAI_API_KEY");
    expect(state.publicConfig.error).toContain("MODEL_NAME");
    expect(state.publicConfig.error).not.toContain("secret-host.example");
    expect(state.publicConfig.error).not.toContain("https://");

    const allMissing = loadModelConfig({ MODEL_PROVIDER: "openai-compatible" });
    expect(allMissing.publicConfig.missingVariables).toEqual([
      "OPENAI_BASE_URL",
      "OPENAI_API_KEY",
      "MODEL_NAME",
    ]);
    expect(allMissing.publicConfig.error).toContain("OPENAI_BASE_URL");
    expect(allMissing.publicConfig.apiKeyConfigured).toBe(false);
  });

  it("openai-compatible 配置完整时解析内部配置，公开配置不含 apiKey 字段", () => {
    const secret = "sk-config-test-secret-123456";
    const state = loadModelConfig({
      MODEL_PROVIDER: "openai-compatible",
      OPENAI_BASE_URL: " https://api.example.com/v1 ",
      OPENAI_API_KEY: ` ${secret} `,
      MODEL_NAME: " test-model ",
    });
    expect(state.config).toEqual({
      provider: "openai-compatible",
      modelName: "test-model",
      baseUrl: "https://api.example.com/v1",
      apiKey: secret,
    });
    expect(state.publicConfig).toEqual({
      provider: "openai-compatible",
      providerLabel: MODEL_PROVIDER_LABELS["openai-compatible"],
      modelName: "test-model",
      baseUrl: "https://api.example.com/v1",
      apiKeyConfigured: true,
      missingVariables: [],
      valid: true,
      error: null,
    });
    expect("apiKey" in state.publicConfig).toBe(false);
    expect(JSON.stringify(state.publicConfig)).not.toContain(secret);
  });

  it("公开配置不显示 Base URL 中的凭据", () => {
    const config = getPublicModelConfig({
      MODEL_PROVIDER: "openai-compatible",
      OPENAI_BASE_URL: "https://user:pass@api.example.com/v1",
      OPENAI_API_KEY: "sk-secret",
      MODEL_NAME: "test-model",
    });
    expect(config.baseUrl).toBe("https://api.example.com/v1");
    expect(JSON.stringify(config)).not.toContain("pass");
  });

  it("openai-compatible 的 Base URL 非法时报错", () => {
    for (const baseUrl of ["not-a-url", "ftp://example.com/v1"]) {
      const state = loadModelConfig({
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_BASE_URL: baseUrl,
        OPENAI_API_KEY: "sk-secret",
        MODEL_NAME: "test-model",
      });
      expect(state.config).toBeNull();
      expect(state.publicConfig.valid).toBe(false);
      expect(state.publicConfig.error).toContain("OPENAI_BASE_URL");
      expect(state.publicConfig.error).not.toContain(baseUrl);
      expect(state.publicConfig.baseUrl).toBeNull();
    }
  });

  it("requireModelConfig 对无效配置抛出中文 ModelConfigError", () => {
    expect(() => requireModelConfig({ MODEL_PROVIDER: "openai-compatible" })).toThrow(
      ModelConfigError,
    );
    expect(() => requireModelConfig({ MODEL_PROVIDER: "openai-compatible" })).toThrow(
      /模型配置不完整/,
    );
    expect(requireModelConfig({}).provider).toBe("fake");
  });
});
