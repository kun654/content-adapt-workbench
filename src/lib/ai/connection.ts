import { loadModelConfig, type ModelConfigState, type ModelEnv, type ModelProvider } from "./config";
import { AI_ERROR_LABELS, toAiError, type AiErrorKind } from "./errors";
import { getModelRuntimeForState } from "./runtime";

export const CONNECTION_TEST_TIMEOUT_MS = 15_000;

export type ConnectionTestResult =
  | {
      ok: true;
      message: string;
      latencyMs: number;
      model: string;
      provider: ModelProvider;
    }
  | {
      ok: false;
      kind: AiErrorKind | "config";
      message: string;
    };

export type TestConnectionOptions = {
  env?: ModelEnv;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export async function testModelConnection(
  options: TestConnectionOptions = {},
): Promise<ConnectionTestResult> {
  const env = options.env ?? process.env;
  return testModelConnectionFromState(loadModelConfig(env), options);
}

export async function testModelConnectionFromState(
  state: ModelConfigState,
  options: TestConnectionOptions = {},
): Promise<ConnectionTestResult> {
  const env = options.env ?? process.env;
  if (!state.config) {
    return {
      ok: false,
      kind: "config",
      message: state.publicConfig.error ?? "模型配置无效。",
    };
  }

  const startedAt = Date.now();
  try {
    const runtime = getModelRuntimeForState(state, { env });
    const result = await runtime.complete(
      {
        systemPrompt: "你是一个连接测试助手。",
        messages: [{ role: "user", content: "只回复：pong", timestamp: Date.now() }],
      },
      {
        signal: options.signal,
        timeoutMs: options.timeoutMs ?? CONNECTION_TEST_TIMEOUT_MS,
        maxTokens: 32,
      },
    );
    const latencyMs = Date.now() - startedAt;
    if (!result.text.trim()) {
      return {
        ok: false,
        kind: "provider",
        message: `${AI_ERROR_LABELS.provider}：模型返回了空内容。`,
      };
    }
    return {
      ok: true,
      message: `连接成功：${runtime.publicConfig.providerLabel}，模型 ${runtime.modelName} 响应正常（耗时 ${latencyMs} ms）。`,
      latencyMs,
      model: runtime.modelName,
      provider: runtime.provider,
    };
  } catch (error) {
    const aiError = toAiError(error, {
      signal: options.signal,
      secrets: state.config.apiKey ? [state.config.apiKey] : [],
    });
    return { ok: false, kind: aiError.kind, message: aiError.message };
  }
}
