import { eq } from "drizzle-orm";
import { isHttpUrl } from "@/lib/shared/links";
import {
  FAKE_MODEL_NAME,
  getPublicModelConfig,
  loadModelConfig,
  ModelConfigError,
  MODEL_PROVIDER_LABELS,
  type ModelConfigState,
  type ModelEnv,
  type ModelRuntime,
  type PublicModelConfig,
  type ResolvedModelConfig,
} from "@/lib/ai";
import { testModelConnectionFromState, type ConnectionTestResult } from "@/lib/ai/connection";
import { getModelRuntimeForState } from "@/lib/ai/runtime";
import type { Database } from "@/lib/db";
import { modelSettings } from "@/lib/db/schema";
import {
  SETTINGS_SINGLETON_ID,
  MODEL_SETTING_PROVIDER_LABELS,
  MODEL_SETTING_PROVIDERS,
  type ModelSettingProvider,
  type PublicModelSettings,
} from "./types";
import { SettingsValidationError } from "./workbench-settings";

export const DEFAULT_MODEL_NAMES: Record<ModelSettingProvider, string> = {
  demo: FAKE_MODEL_NAME,
  openai: "",
  deepseek: "deepseek-chat",
  anthropic: "claude-sonnet-4-5",
};

export const DEFAULT_BASE_URLS: Partial<Record<ModelSettingProvider, string>> = {
  deepseek: "https://api.deepseek.com/v1",
  anthropic: "https://api.anthropic.com",
};

export type ModelSettingsRow = typeof modelSettings.$inferSelect;

export function getModelSettingsRow(db: Database): ModelSettingsRow | null {
  return (
    db.select().from(modelSettings).where(eq(modelSettings.id, SETTINGS_SINGLETON_ID)).get() ??
    null
  );
}

function stripUrlCredentials(value: string): string {
  try {
    const url = new URL(value);
    if (url.username || url.password) {
      url.username = "";
      url.password = "";
      return url.toString();
    }
    return value;
  } catch {
    return value;
  }
}

/**
 * 将数据库里的模型配置转换为运行时配置状态。
 * API Key 只进入服务端 ResolvedModelConfig，绝不进入 PublicModelConfig。
 */
export function buildModelConfigStateFromRow(row: ModelSettingsRow): ModelConfigState {
  const provider = row.provider;
  const label = MODEL_SETTING_PROVIDER_LABELS[provider];
  const modelName = row.modelName.trim();
  const baseUrl = row.baseUrl.trim();
  const apiKey = row.apiKey.trim();

  if (provider === "demo") {
    const name = modelName || FAKE_MODEL_NAME;
    return {
      config: { provider: "fake", modelName: name, baseUrl: null, apiKey: null },
      publicConfig: {
        provider: "fake",
        providerLabel: label,
        modelName: name,
        baseUrl: null,
        apiKeyConfigured: false,
        missingVariables: [],
        valid: true,
        error: null,
      },
    };
  }

  const effectiveBaseUrl =
    baseUrl || DEFAULT_BASE_URLS[provider] || "";
  const runtimeProvider = provider === "anthropic" ? "anthropic" : "openai-compatible";
  const missing: string[] = [];
  if (!effectiveBaseUrl) missing.push("Base URL");
  if (!apiKey) missing.push("API Key");
  if (!modelName) missing.push("模型名");

  const publicBase: PublicModelConfig = {
    provider: runtimeProvider,
    providerLabel: label,
    modelName: modelName || null,
    baseUrl: effectiveBaseUrl ? stripUrlCredentials(effectiveBaseUrl) : null,
    apiKeyConfigured: Boolean(apiKey),
    missingVariables: missing,
    valid: false,
    error: null,
  };

  if (missing.length > 0) {
    return {
      config: null,
      publicConfig: {
        ...publicBase,
        error: `${label} 配置不完整：缺少 ${missing.join("、")}。`,
      },
    };
  }
  if (!isHttpUrl(effectiveBaseUrl)) {
    return {
      config: null,
      publicConfig: { ...publicBase, error: `${label} 的 Base URL 必须是合法的 http(s) 地址。` },
    };
  }

  const config: ResolvedModelConfig = {
    provider: runtimeProvider,
    modelName,
    baseUrl: effectiveBaseUrl,
    apiKey,
  };
  return {
    config,
    publicConfig: { ...publicBase, valid: true, error: null },
  };
}

/** 优先读取数据库配置；没有保存过时回退到环境变量配置（兼容既有部署）。 */
export function resolveModelConfigState(
  db: Database,
  env: ModelEnv = process.env,
): ModelConfigState {
  const row = getModelSettingsRow(db);
  if (row) return buildModelConfigStateFromRow(row);
  return loadModelConfig(env);
}

function toPublicModelSettings(state: ModelConfigState, row: ModelSettingsRow | null, env: ModelEnv): PublicModelSettings {
  const publicConfig = state.publicConfig;
  if (row) {
    const effectiveBaseUrl =
      row.baseUrl.trim() || DEFAULT_BASE_URLS[row.provider] || "";
    return {
      provider: row.provider,
      providerLabel: MODEL_SETTING_PROVIDER_LABELS[row.provider],
      modelName: publicConfig.modelName ?? row.modelName,
      baseUrl: row.provider === "demo" ? "" : stripUrlCredentials(effectiveBaseUrl),
      apiKeyConfigured: row.provider !== "demo" && Boolean(row.apiKey.trim()),
      valid: publicConfig.valid,
      error: publicConfig.error,
      updatedAt: row.updatedAt,
    };
  }
  // 尚未保存过数据库配置：展示环境变量下的当前摘要，提供方映射到设置表单。
  const envConfig = getPublicModelConfig(env);
  const provider: ModelSettingProvider =
    envConfig.provider === "openai-compatible"
      ? "openai"
      : envConfig.provider === "anthropic"
        ? "anthropic"
        : "demo";
  return {
    provider,
    providerLabel: MODEL_SETTING_PROVIDER_LABELS[provider],
    modelName: envConfig.modelName ?? (provider === "demo" ? FAKE_MODEL_NAME : ""),
    baseUrl: provider === "demo" ? "" : (envConfig.baseUrl ?? ""),
    apiKeyConfigured: envConfig.apiKeyConfigured,
    valid: envConfig.valid,
    error: envConfig.error,
    updatedAt: null,
  };
}

export function getPublicModelSettings(
  db: Database,
  env: ModelEnv = process.env,
): PublicModelSettings {
  const row = getModelSettingsRow(db);
  const state = row ? buildModelConfigStateFromRow(row) : loadModelConfig(env);
  return toPublicModelSettings(state, row, env);
}

/** 对外展示的模型摘要（页面表单/会话状态使用），绝不包含 API Key。 */
export function getEffectivePublicModelConfig(
  db: Database,
  env: ModelEnv = process.env,
): PublicModelConfig {
  const state = resolveModelConfigState(db, env);
  const row = getModelSettingsRow(db);
  if (row) {
    const label = MODEL_SETTING_PROVIDER_LABELS[row.provider];
    return { ...state.publicConfig, providerLabel: label };
  }
  return state.publicConfig;
}

export function getEffectiveModelRuntime(
  db: Database,
  env: ModelEnv = process.env,
): ModelRuntime {
  return getModelRuntimeForState(resolveModelConfigState(db, env), { env });
}

export async function getEffectivePublicModelConfigFromDb(
  env: ModelEnv = process.env,
): Promise<PublicModelConfig> {
  try {
    const { getDb } = await import("@/lib/db");
    const db = await getDb();
    return getEffectivePublicModelConfig(db, env);
  } catch {
    return getPublicModelConfig(env);
  }
}

export async function getEffectiveModelRuntimeFromDb(
  env: ModelEnv = process.env,
): Promise<ModelRuntime> {
  try {
    const { getDb } = await import("@/lib/db");
    const db = await getDb();
    return getEffectiveModelRuntime(db, env);
  } catch (error) {
    if (error instanceof ModelConfigError) throw error;
    return getModelRuntimeForState(loadModelConfig(env), { env });
  }
}

export async function testStoredModelConnection(
  db: Database,
  options: { env?: ModelEnv; timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<ConnectionTestResult> {
  const state = resolveModelConfigState(db, options.env);
  return testModelConnectionFromState(state, options);
}

export type SaveModelSettingsInput = {
  provider?: unknown;
  modelName?: unknown;
  baseUrl?: unknown;
  apiKey?: unknown;
};

export function saveModelSettings(
  db: Database,
  rawInput: SaveModelSettingsInput,
  options: { now?: Date } = {},
): PublicModelSettings {
  const providerRaw = typeof rawInput.provider === "string" ? rawInput.provider.trim() : "";
  if (!MODEL_SETTING_PROVIDERS.includes(providerRaw as ModelSettingProvider)) {
    throw new SettingsValidationError("模型提供方不合法，仅支持演示模型、OpenAI 兼容接口、DeepSeek 或 Anthropic。");
  }
  const provider = providerRaw as ModelSettingProvider;
  const modelNameRaw = typeof rawInput.modelName === "string" ? rawInput.modelName.trim() : "";
  const modelName = modelNameRaw || DEFAULT_MODEL_NAMES[provider];
  if (!modelName) {
    throw new SettingsValidationError("请填写模型名。");
  }
  if (modelName.length > 120) {
    throw new SettingsValidationError("模型名不能超过 120 字。");
  }

  let baseUrl = typeof rawInput.baseUrl === "string" ? rawInput.baseUrl.trim() : "";
  if (provider === "demo") {
    baseUrl = "";
  } else {
    if (!baseUrl) baseUrl = DEFAULT_BASE_URLS[provider] ?? "";
    if (!baseUrl) {
      throw new SettingsValidationError("请填写 Base URL。");
    }
    if (!isHttpUrl(baseUrl)) {
      throw new SettingsValidationError("Base URL 必须是合法的 http(s) 地址。");
    }
  }

  const existing = getModelSettingsRow(db);
  const apiKeyInput = typeof rawInput.apiKey === "string" ? rawInput.apiKey.trim() : "";
  let apiKey = "";
  if (provider !== "demo") {
    // 编辑时留空保持原 Key；切换提供方时不复用其他提供方的 Key。
    const existingKey = existing && existing.provider === provider ? existing.apiKey.trim() : "";
    apiKey = apiKeyInput || existingKey;
    if (!apiKey) {
      throw new SettingsValidationError("请填写 API Key（保存后不会回显）。");
    }
    if (apiKey.length > 4000) {
      throw new SettingsValidationError("API Key 过长。");
    }
  }

  const now = options.now ?? new Date();
  db.insert(modelSettings)
    .values({
      id: SETTINGS_SINGLETON_ID,
      provider,
      modelName,
      baseUrl,
      apiKey,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: modelSettings.id,
      set: { provider, modelName, baseUrl, apiKey, updatedAt: now },
    })
    .run();

  const row = getModelSettingsRow(db);
  if (!row) throw new ModelConfigError("模型配置保存失败。");
  return getPublicModelSettings(db);
}

export { MODEL_PROVIDER_LABELS };
