export const MODEL_PROVIDERS = ["fake", "openai-compatible"] as const;

export type ModelProvider = (typeof MODEL_PROVIDERS)[number];

export type ModelEnv = Record<string, string | undefined>;

export const DEFAULT_MODEL_PROVIDER: ModelProvider = "fake";
export const FAKE_MODEL_NAME = "fake-model";

export const MODEL_PROVIDER_LABELS: Record<ModelProvider, string> = {
  fake: "确定性假模型（fake）",
  "openai-compatible": "OpenAI 兼容端点（openai-compatible）",
};

export class ModelConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModelConfigError";
  }
}

export type ResolvedModelConfig = {
  provider: ModelProvider;
  modelName: string;
  baseUrl: string | null;
  apiKey: string | null;
};

/** 可安全展示的配置摘要：不包含 API Key 字段，只暴露是否已配置。 */
export type PublicModelConfig = {
  provider: ModelProvider | null;
  providerLabel: string;
  modelName: string | null;
  baseUrl: string | null;
  apiKeyConfigured: boolean;
  missingVariables: string[];
  valid: boolean;
  error: string | null;
};

export type ModelConfigState = {
  config: ResolvedModelConfig | null;
  publicConfig: PublicModelConfig;
};

function readValue(env: ModelEnv, name: string): string | null {
  const raw = env[name]?.trim();
  return raw ? raw : null;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function displayBaseUrl(value: string): string | null {
  if (!isHttpUrl(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password) {
      url.username = "";
      url.password = "";
      return url.toString();
    }
    return value;
  } catch {
    return null;
  }
}

export function loadModelConfig(env: ModelEnv = process.env): ModelConfigState {
  const rawProvider = readValue(env, "MODEL_PROVIDER");
  const providerName = rawProvider ?? DEFAULT_MODEL_PROVIDER;

  if (!MODEL_PROVIDERS.includes(providerName as ModelProvider)) {
    const error = `MODEL_PROVIDER 配置非法：仅支持 ${MODEL_PROVIDERS.join("、")}。`;
    return {
      config: null,
      publicConfig: {
        provider: null,
        providerLabel: "配置错误",
        modelName: null,
        baseUrl: null,
        apiKeyConfigured: false,
        missingVariables: [],
        valid: false,
        error,
      },
    };
  }

  const provider = providerName as ModelProvider;

  if (provider === "fake") {
    const modelName = readValue(env, "MODEL_NAME") ?? FAKE_MODEL_NAME;
    const config: ResolvedModelConfig = {
      provider: "fake",
      modelName,
      baseUrl: null,
      apiKey: null,
    };
    return {
      config,
      publicConfig: {
        provider: "fake",
        providerLabel: MODEL_PROVIDER_LABELS.fake,
        modelName,
        baseUrl: null,
        apiKeyConfigured: false,
        missingVariables: [],
        valid: true,
        error: null,
      },
    };
  }

  const baseUrl = readValue(env, "OPENAI_BASE_URL");
  const apiKey = readValue(env, "OPENAI_API_KEY");
  const modelName = readValue(env, "MODEL_NAME");
  const missingVariables: string[] = [];
  if (!baseUrl) missingVariables.push("OPENAI_BASE_URL");
  if (!apiKey) missingVariables.push("OPENAI_API_KEY");
  if (!modelName) missingVariables.push("MODEL_NAME");

  const basePublic = {
    provider: "openai-compatible" as const,
    providerLabel: MODEL_PROVIDER_LABELS["openai-compatible"],
    modelName,
    baseUrl: baseUrl ? displayBaseUrl(baseUrl) : null,
    apiKeyConfigured: Boolean(apiKey),
  };

  if (missingVariables.length > 0) {
    const error = `模型配置不完整：提供方为 openai-compatible 时缺少环境变量 ${missingVariables.join("、")}。`;
    return {
      config: null,
      publicConfig: { ...basePublic, missingVariables, valid: false, error },
    };
  }

  if (!baseUrl || !isHttpUrl(baseUrl)) {
    const error = "OPENAI_BASE_URL 不是合法的 http(s) 地址。";
    return {
      config: null,
      publicConfig: {
        ...basePublic,
        baseUrl: null,
        missingVariables,
        valid: false,
        error,
      },
    };
  }

  const config: ResolvedModelConfig = {
    provider: "openai-compatible",
    modelName: modelName!,
    baseUrl,
    apiKey: apiKey!,
  };
  return {
    config,
    publicConfig: { ...basePublic, missingVariables, valid: true, error: null },
  };
}

export function getPublicModelConfig(env: ModelEnv = process.env): PublicModelConfig {
  return loadModelConfig(env).publicConfig;
}

export function requireModelConfig(env: ModelEnv = process.env): ResolvedModelConfig {
  const state = loadModelConfig(env);
  if (!state.config) {
    throw new ModelConfigError(state.publicConfig.error ?? "模型配置无效。");
  }
  return state.config;
}
