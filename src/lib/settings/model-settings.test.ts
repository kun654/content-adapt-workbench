import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { modelSettings } from "@/lib/db/schema";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import {
  getEffectiveModelRuntime,
  getEffectivePublicModelConfig,
  getPublicModelSettings,
  resolveModelConfigState,
  saveModelSettings,
  testStoredModelConnection,
} from "./model-settings";
import { SettingsValidationError } from "./workbench-settings";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-model-settings-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(modelSettings).run();
});

describe("模型配置持久化", () => {
  it("默认回退环境变量（演示模型），页面摘要不含 API Key", () => {
    const settings = getPublicModelSettings(testDb.db, {});
    expect(settings.provider).toBe("demo");
    expect(settings.modelName).toBe("fake-model");
    expect(settings.valid).toBe(true);
    expect(settings.apiKeyConfigured).toBe(false);
    expect(JSON.stringify(settings)).not.toContain("apiKey\":\"");
  });

  it("保存 OpenAI 兼容配置后真实生效并可留空保持 Key", () => {
    const saved = saveModelSettings(testDb.db, {
      provider: "openai",
      modelName: "gpt-4.1-mini",
      baseUrl: "https://api.example.com/v1",
      apiKey: "sk-secret-123",
    });
    expect(saved).toMatchObject({
      provider: "openai",
      modelName: "gpt-4.1-mini",
      baseUrl: "https://api.example.com/v1",
      apiKeyConfigured: true,
      valid: true,
    });
    expect(JSON.stringify(saved)).not.toContain("sk-secret-123");
    const state = resolveModelConfigState(testDb.db, {});
    expect(state.config).toEqual({
      provider: "openai-compatible",
      modelName: "gpt-4.1-mini",
      baseUrl: "https://api.example.com/v1",
      apiKey: "sk-secret-123",
    });
    const runtime = getEffectiveModelRuntime(testDb.db, {});
    expect(runtime.provider).toBe("openai-compatible");
    expect(runtime.modelName).toBe("gpt-4.1-mini");
    expect(JSON.stringify(runtime.publicConfig)).not.toContain("sk-secret-123");

    // 编辑时留空 API Key 保持原 Key
    saveModelSettings(testDb.db, {
      provider: "openai",
      modelName: "gpt-4.1",
      baseUrl: "https://api.example.com/v1",
      apiKey: "",
    });
    const reloaded = resolveModelConfigState(testDb.db, {});
    expect(reloaded.config?.apiKey).toBe("sk-secret-123");
    expect(reloaded.config?.modelName).toBe("gpt-4.1");
  });

  it("DeepSeek 使用默认 Base URL，Anthropic 独立提供方，切换提供方不复用旧 Key", () => {
    const deepseek = saveModelSettings(testDb.db, {
      provider: "deepseek",
      modelName: "",
      baseUrl: "",
      apiKey: "ds-key",
    });
    expect(deepseek.baseUrl).toBe("https://api.deepseek.com/v1");
    expect(deepseek.modelName).toBe("deepseek-chat");
    expect(resolveModelConfigState(testDb.db, {}).config?.provider).toBe("openai-compatible");

    expect(() =>
      saveModelSettings(testDb.db, {
        provider: "anthropic",
        modelName: "claude-sonnet-4-5",
        baseUrl: "",
        apiKey: "",
      }),
    ).toThrow(SettingsValidationError);

    const anthropic = saveModelSettings(testDb.db, {
      provider: "anthropic",
      modelName: "claude-sonnet-4-5",
      baseUrl: "",
      apiKey: "sk-ant-secret",
    });
    expect(anthropic.baseUrl).toBe("https://api.anthropic.com");
    const state = resolveModelConfigState(testDb.db, {});
    expect(state.config?.provider).toBe("anthropic");
    expect(state.publicConfig.providerLabel).toBe("Anthropic");
    const runtime = getEffectiveModelRuntime(testDb.db, {});
    expect(runtime.provider).toBe("anthropic");
    expect(getEffectivePublicModelConfig(testDb.db, {}).providerLabel).toBe("Anthropic");
  });

  it("校验提供方/Base URL/Key，并支持演示模型连接测试", async () => {
    expect(() => saveModelSettings(testDb.db, { provider: "unknown" })).toThrow(SettingsValidationError);
    expect(() =>
      saveModelSettings(testDb.db, { provider: "openai", modelName: "x", baseUrl: "", apiKey: "k" }),
    ).toThrow(SettingsValidationError);
    expect(() =>
      saveModelSettings(testDb.db, { provider: "openai", modelName: "x", baseUrl: "ftp://x", apiKey: "k" }),
    ).toThrow(SettingsValidationError);
    expect(() =>
      saveModelSettings(testDb.db, { provider: "openai", modelName: "x", baseUrl: "https://x.test", apiKey: "" }),
    ).toThrow(SettingsValidationError);

    const demo = saveModelSettings(testDb.db, { provider: "demo", modelName: "fake-model", baseUrl: "", apiKey: "" });
    expect(demo.valid).toBe(true);
    const result = await testStoredModelConnection(testDb.db, { env: {}, timeoutMs: 2000 });
    expect(result.ok).toBe(true);
  });
});
