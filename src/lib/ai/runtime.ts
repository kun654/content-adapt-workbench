import {
  createAssistantMessageEventStream,
  createModels,
  createProvider,
  fauxAssistantMessage,
  fauxProvider,
  type Api,
  type AssistantMessage,
  type AssistantMessageEvent,
  type AssistantMessageEventStream,
  type Context,
  type FauxResponseFactory,
  type FauxResponseStep,
  type Model,
  type SimpleStreamOptions,
  type TextContent,
  type ToolCall,
  type TranscriptContext,
  type Usage,
} from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import {
  loadModelConfig,
  ModelConfigError,
  type ModelConfigState,
  type ModelEnv,
  type ModelProvider,
  type PublicModelConfig,
  type ResolvedModelConfig,
} from "./config";
import {
  createE2EWorkbenchResponder,
  createE2EWritingResponder,
  E2E_WORKBENCH_SCRIPT,
  E2E_WRITING_SCRIPT,
} from "./fake-scripts";
import {
  AI_ERROR_LABELS,
  AiError,
  formatAiErrorMessage,
  redactSensitiveText,
  toAiError,
  type AiErrorKind,
} from "./errors";

export const FAKE_DEFAULT_RESPONSE = "这是一条确定性的假模型回复。";

export type AiUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  totalTokens: number;
  costUsd: number;
};

export type AiToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type ChatResult = {
  text: string;
  toolCalls: AiToolCall[];
  stopReason: string;
  usage: AiUsage;
};

export type ChatRequestOptions = {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxTokens?: number;
  temperature?: number;
};

export type RuntimeStreamFn = (
  model: Model<Api>,
  context: TranscriptContext,
  options?: SimpleStreamOptions,
) => AssistantMessageEventStream;

export type ModelRuntime = {
  readonly provider: ModelProvider;
  readonly modelName: string;
  readonly publicConfig: PublicModelConfig;
  readonly model: Model<Api>;
  /** 可直接传给 pi-agent-core `AgentOptions.streamFn`。 */
  readonly streamFn: RuntimeStreamFn;
  stream(context: Context, options?: ChatRequestOptions): AssistantMessageEventStream;
  complete(context: Context, options?: ChatRequestOptions): Promise<ChatResult>;
};

export type FakeModelRuntime = ModelRuntime & {
  setResponses(responses: FauxResponseStep[]): void;
  appendResponses(responses: FauxResponseStep[]): void;
  getPendingResponseCount(): number;
  readonly callCount: number;
};

export type FakeModelOptions = {
  modelName?: string;
  responses?: FauxResponseStep[];
  respond?: FauxResponseFactory;
  tokensPerSecond?: number;
};

type StreamMeta = { api: string; provider: string; model: string };

type InnerStreamFactory = (signal: AbortSignal) => AssistantMessageEventStream;

type GuardedStreamOptions = {
  secrets: readonly string[];
  meta: StreamMeta;
  signal?: AbortSignal;
  timeoutMs?: number;
};

function emptyUsage(): Usage {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
}

function toAiUsage(usage: Usage): AiUsage {
  return {
    inputTokens: usage.input ?? 0,
    outputTokens: usage.output ?? 0,
    cacheReadTokens: usage.cacheRead ?? 0,
    cacheWriteTokens: usage.cacheWrite ?? 0,
    totalTokens: usage.totalTokens ?? 0,
    costUsd: usage.cost?.total ?? 0,
  };
}

function extractChatResult(message: AssistantMessage): ChatResult {
  const text = message.content
    .filter((block): block is TextContent => block.type === "text")
    .map((block) => block.text)
    .join("");
  const toolCalls = message.content
    .filter((block): block is ToolCall => block.type === "toolCall")
    .map((block) => ({
      id: block.id,
      name: block.name,
      arguments: block.arguments as Record<string, unknown>,
    }));
  return {
    text,
    toolCalls,
    stopReason: message.stopReason,
    usage: toAiUsage(message.usage),
  };
}

function modelMeta(model: Model<Api>): StreamMeta {
  return { api: model.api, provider: model.provider, model: model.id };
}

function cloneAssistantMessage(
  message: AssistantMessage,
  secrets: readonly string[],
): AssistantMessage {
  if (message.errorMessage === undefined) {
    return { ...message, content: message.content };
  }
  return {
    ...message,
    content: message.content,
    errorMessage: redactSensitiveText(message.errorMessage, secrets),
  };
}

function sanitizePartialEvent(
  event: AssistantMessageEvent,
  secrets: readonly string[],
): AssistantMessageEvent {
  if (!("partial" in event)) return event;
  return { ...event, partial: cloneAssistantMessage(event.partial, secrets) };
}

function terminalMessage(
  meta: StreamMeta,
  kind: "timeout" | "cancelled" | "provider" | "rate_limit" | "invalid_output",
  errorMessage: string,
): AssistantMessage {
  return {
    role: "assistant",
    content: [],
    api: meta.api,
    provider: meta.provider,
    model: meta.model,
    usage: emptyUsage(),
    stopReason: kind === "cancelled" ? "aborted" : "error",
    errorMessage,
    timestamp: Date.now(),
  };
}

/**
 * 在 pi-ai 事件流出口统一做脱敏、错误分类以及超时/取消的即时收口。
 * 事件协议仍是 pi-ai 的 AssistantMessageEventStream，不另造事件类型。
 */
function guardEventStream(
  createInner: InnerStreamFactory,
  options: GuardedStreamOptions,
): AssistantMessageEventStream {
  const outer = createAssistantMessageEventStream();
  const { secrets, meta } = options;
  const externalSignal = options.signal;

  const finishWithError = (
    kind: AiErrorKind | AiError,
  ) => {
    const aiError = typeof kind === "string" ? new AiError(kind, AI_ERROR_LABELS[kind]) : kind;
    const message = terminalMessage(meta, aiError.kind, aiError.message);
    const reason = aiError.kind === "cancelled" ? ("aborted" as const) : ("error" as const);
    outer.push({ type: "error", reason, error: message });
    outer.end(message);
  };

  if (externalSignal?.aborted) {
    finishWithError("cancelled");
    return outer;
  }

  const timeoutMs = options.timeoutMs;
  if (timeoutMs !== undefined && timeoutMs <= 0) {
    finishWithError("timeout");
    return outer;
  }

  const controller = new AbortController();
  let timedOut = false;
  let externalCancelled = false;
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const settle = () => {
    if (settled) return false;
    settled = true;
    if (timer !== undefined) clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
    return true;
  };

  let resolveAbort: (() => void) | undefined;
  const abortPromise = new Promise<"abort">((resolve) => {
    resolveAbort = () => resolve("abort");
  });
  const triggerAbort = () => {
    if (settled) return;
    controller.abort();
    resolveAbort?.();
  };

  function onExternalAbort() {
    if (settled) return;
    externalCancelled = true;
    triggerAbort();
  }

  if (externalSignal) {
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  if (timeoutMs !== undefined) {
    timer = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      triggerAbort();
    }, timeoutMs);
  }

  const pushTerminalError = (aiError: AiError, partial?: AssistantMessage) => {
    if (!settle()) return;
    const message = partial
      ? {
          ...partial,
          stopReason: aiError.kind === "cancelled" ? ("aborted" as const) : ("error" as const),
          errorMessage: aiError.message,
        }
      : terminalMessage(meta, aiError.kind, aiError.message);
    const reason = aiError.kind === "cancelled" ? ("aborted" as const) : ("error" as const);
    outer.push({ type: "error", reason, error: message });
    outer.end(message);
  };

  const pushTerminalDone = (message: AssistantMessage) => {
    if (!settle()) return;
    const finalMessage = cloneAssistantMessage(message, secrets);
    outer.push({ type: "done", reason: finalMessage.stopReason as "stop" | "length" | "toolUse" | "deferred", message: finalMessage });
    outer.end(finalMessage);
  };

  const resolveGuardError = (rawMessage: string): AiError => {
    if (timedOut) return new AiError("timeout", AI_ERROR_LABELS.timeout);
    if (externalCancelled || externalSignal?.aborted) {
      return new AiError("cancelled", AI_ERROR_LABELS.cancelled);
    }
    return toAiError(rawMessage, { secrets });
  };

  void (async () => {
    let inner: AssistantMessageEventStream;
    try {
      inner = createInner(controller.signal);
    } catch (error) {
      pushTerminalError(toAiError(error, { secrets, timedOut, cancelled: externalCancelled }));
      return;
    }

    const iterator = inner[Symbol.asyncIterator]();
    try {
      while (true) {
        const nextPromise = iterator.next();
        const outcome = await Promise.race([
          nextPromise.then((result) => ({ kind: "event" as const, result })),
          abortPromise.then(() => ({ kind: "abort" as const })),
        ]);
        if (outcome.kind === "abort") {
          void nextPromise.catch(() => {});
          void Promise.resolve(iterator.return?.()).catch(() => {});
          pushTerminalError(
            timedOut
              ? new AiError("timeout", AI_ERROR_LABELS.timeout)
              : new AiError("cancelled", AI_ERROR_LABELS.cancelled),
          );
          return;
        }
        const { value, done } = outcome.result;
        if (done) {
          pushTerminalError(
            new AiError("provider", formatAiErrorMessage("provider", "模型响应流意外结束。", secrets)),
          );
          return;
        }
        if (value.type === "error") {
          const aiError = resolveGuardError(value.error.errorMessage ?? value.reason);
          pushTerminalError(aiError, cloneAssistantMessage(value.error, secrets));
          return;
        }
        if (value.type === "done") {
          pushTerminalDone(value.message);
          return;
        }
        outer.push(sanitizePartialEvent(value, secrets));
      }
    } catch (error) {
      pushTerminalError(
        timedOut
          ? new AiError("timeout", AI_ERROR_LABELS.timeout)
          : externalCancelled || externalSignal?.aborted
            ? new AiError("cancelled", AI_ERROR_LABELS.cancelled)
            : toAiError(error, { secrets }),
      );
    }
  })();

  return outer;
}

function buildStreamOptions(
  options: ChatRequestOptions,
  signal: AbortSignal,
): SimpleStreamOptions {
  return {
    signal,
    ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
  };
}

function buildRuntime(input: {
  provider: ModelProvider;
  modelName: string;
  publicConfig: PublicModelConfig;
  model: Model<Api>;
  secretApiKey: string | null;
  rawStream: (
    model: Model<Api>,
    context: Context,
    options?: SimpleStreamOptions,
  ) => AssistantMessageEventStream;
}): ModelRuntime {
  const secrets = input.secretApiKey ? [input.secretApiKey] : [];
  const { model, rawStream } = input;

  const streamFn: RuntimeStreamFn = (requestedModel, context, options) => {
    const meta = modelMeta(requestedModel);
    const externalSignal = options?.signal;
    return guardEventStream(
      (signal) =>
        rawStream(requestedModel, context, {
          ...options,
          signal,
        }),
      { secrets, meta, signal: externalSignal },
    );
  };

  const runtime: ModelRuntime = {
    provider: input.provider,
    modelName: input.modelName,
    publicConfig: input.publicConfig,
    model,
    streamFn,
    stream(context, options = {}) {
      return guardEventStream(
        (signal) => rawStream(model, context, buildStreamOptions(options, signal)),
        {
          secrets,
          meta: modelMeta(model),
          signal: options.signal,
          timeoutMs: options.timeoutMs,
        },
      );
    },
    async complete(context, options = {}) {
      try {
        const message = await runtime.stream(context, options).result();
        if (message.stopReason === "error" || message.stopReason === "aborted") {
          throw toAiError(message.errorMessage ?? message.stopReason, { secrets });
        }
        return extractChatResult(message);
      } catch (error) {
        throw toAiError(error, { secrets });
      }
    },
  };

  return runtime;
}

function isOfficialOpenAIHost(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname === "api.openai.com";
  } catch {
    return false;
  }
}

function createOpenAICompatibleRuntime(
  config: ResolvedModelConfig,
  publicConfig: PublicModelConfig,
): ModelRuntime {
  if (!config.baseUrl || !config.apiKey) {
    throw new ModelConfigError("OpenAI 兼容端点配置不完整。");
  }
  const model: Model<"openai-completions"> = {
    id: config.modelName,
    name: config.modelName,
    api: "openai-completions",
    provider: "openai-compatible",
    baseUrl: config.baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128000,
    maxTokens: 4096,
    // 第三方兼容端点通常不接受 OpenAI 专属参数，按通用兼容开关请求。
    ...(isOfficialOpenAIHost(config.baseUrl)
      ? {}
      : {
          compat: {
            supportsStore: false,
            supportsDeveloperRole: false,
            supportsReasoningEffort: false,
            maxTokensField: "max_tokens" as const,
          },
        }),
  };
  const apiKey = config.apiKey;
  const provider = createProvider({
    id: "openai-compatible",
    name: "OpenAI 兼容端点",
    baseUrl: config.baseUrl,
    auth: {
      apiKey: {
        name: "OpenAI 兼容 API Key",
        resolve: async () => ({ auth: { apiKey }, source: "OPENAI_API_KEY" }),
      },
    },
    models: [model],
    api: openAICompletionsApi(),
  });
  const models = createModels();
  models.setProvider(provider);
  const rawStream = (
    requestModel: Model<Api>,
    context: Context,
    options?: SimpleStreamOptions,
  ) => models.streamSimple(requestModel, context, options);

  return buildRuntime({
    provider: "openai-compatible",
    modelName: config.modelName,
    publicConfig,
    model,
    secretApiKey: config.apiKey,
    rawStream,
  });
}

function createFakeRuntime(
  config: ResolvedModelConfig,
  publicConfig: PublicModelConfig,
  options: FakeModelOptions = {},
): FakeModelRuntime {
  const modelName = options.modelName ?? config.modelName;
  const faux = fauxProvider({
    provider: "fake",
    models: [{ id: modelName, name: "Fake Model" }],
    ...(options.tokensPerSecond !== undefined
      ? { tokensPerSecond: options.tokensPerSecond }
      : {}),
  });
  const models = createModels();
  models.setProvider(faux.provider);
  const model = faux.getModel(modelName) ?? faux.getModel();
  if (options.responses) {
    faux.setResponses(options.responses);
  }
  const rawStream = (
    requestModel: Model<Api>,
    context: Context,
    streamOptions?: SimpleStreamOptions,
  ) => {
    if (options.respond) {
      faux.setResponses([options.respond]);
    } else if (faux.getPendingResponseCount() === 0) {
      faux.setResponses([fauxAssistantMessage(FAKE_DEFAULT_RESPONSE)]);
    }
    return models.streamSimple(requestModel, context, streamOptions);
  };

  const base = buildRuntime({
    provider: "fake",
    modelName,
    publicConfig,
    model,
    secretApiKey: null,
    rawStream,
  });

  const handle: FakeModelRuntime = Object.assign(base, {
    setResponses(responses: FauxResponseStep[]) {
      faux.setResponses(responses);
    },
    appendResponses(responses: FauxResponseStep[]) {
      faux.appendResponses(responses);
    },
    getPendingResponseCount() {
      return faux.getPendingResponseCount();
    },
  }) as FakeModelRuntime;
  Object.defineProperty(handle, "callCount", {
    get: () => faux.state.callCount,
    enumerable: true,
  });
  return handle;
}


function createAnthropicRuntime(
  config: ResolvedModelConfig,
  publicConfig: PublicModelConfig,
): ModelRuntime {
  if (!config.baseUrl || !config.apiKey) {
    throw new ModelConfigError("Anthropic 配置不完整。");
  }
  const model: Model<"anthropic-messages"> = {
    id: config.modelName,
    name: config.modelName,
    api: "anthropic-messages",
    provider: "anthropic",
    baseUrl: config.baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 200000,
    maxTokens: 4096,
  };
  const apiKey = config.apiKey;
  const provider = createProvider({
    id: "anthropic",
    name: "Anthropic",
    baseUrl: config.baseUrl,
    auth: {
      apiKey: {
        name: "Anthropic API Key",
        resolve: async () => ({ auth: { apiKey }, source: "ANTHROPIC_API_KEY" }),
      },
    },
    models: [model],
    api: anthropicMessagesApi(),
  });
  const models = createModels();
  models.setProvider(provider);
  const rawStream = (
    requestModel: Model<Api>,
    context: Context,
    options?: SimpleStreamOptions,
  ) => models.streamSimple(requestModel, context, options);
  return buildRuntime({
    provider: "anthropic",
    modelName: config.modelName,
    publicConfig,
    model,
    secretApiKey: config.apiKey,
    rawStream,
  });
}

export function getModelRuntimeForState(
  state: ModelConfigState,
  options: { env?: ModelEnv } = {},
): ModelRuntime {
  const env = options.env ?? process.env;
  if (!state.config) {
    throw new ModelConfigError(state.publicConfig.error ?? "模型配置无效。");
  }
  if (state.config.provider === "fake") {
    const script = env.FAKE_MODEL_SCRIPT?.trim();
    if (script) {
      if (script !== E2E_WRITING_SCRIPT && script !== E2E_WORKBENCH_SCRIPT) {
        throw new ModelConfigError(
          `FAKE_MODEL_SCRIPT 配置非法：仅支持 ${E2E_WRITING_SCRIPT}、${E2E_WORKBENCH_SCRIPT}。`,
        );
      }
      return createFakeRuntime(state.config, state.publicConfig, {
        respond:
          script === E2E_WORKBENCH_SCRIPT
            ? createE2EWorkbenchResponder()
            : createE2EWritingResponder(),
      });
    }
    return createFakeRuntime(state.config, state.publicConfig);
  }
  if (state.config.provider === "anthropic") {
    return createAnthropicRuntime(state.config, state.publicConfig);
  }
  return createOpenAICompatibleRuntime(state.config, state.publicConfig);
}

export function getModelRuntime(env: ModelEnv = process.env): ModelRuntime {
  return getModelRuntimeForState(loadModelConfig(env), { env });
}

export function createFakeModelRuntime(options: FakeModelOptions = {}): FakeModelRuntime {
  const state = loadModelConfig({
    MODEL_PROVIDER: "fake",
    ...(options.modelName ? { MODEL_NAME: options.modelName } : {}),
  });
  const publicConfig = state.publicConfig;
  const config: ResolvedModelConfig = {
    provider: "fake",
    modelName: publicConfig.modelName ?? "fake-model",
    baseUrl: null,
    apiKey: null,
  };
  return createFakeRuntime(config, publicConfig, options);
}

export {
  fauxAssistantMessage,
  fauxText,
  fauxThinking,
  fauxToolCall,
  type FauxResponseFactory,
  type FauxResponseStep,
} from "@earendil-works/pi-ai";
