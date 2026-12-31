export {
  DEFAULT_MODEL_PROVIDER,
  FAKE_MODEL_NAME,
  getPublicModelConfig,
  loadModelConfig,
  MODEL_PROVIDER_LABELS,
  MODEL_PROVIDERS,
  ModelConfigError,
  requireModelConfig,
  type ModelConfigState,
  type ModelEnv,
  type ModelProvider,
  type PublicModelConfig,
  type ResolvedModelConfig,
} from "./config";

export { E2E_WORKBENCH_SCRIPT, E2E_WRITING_SCRIPT } from "./fake-scripts";

export {
  AI_ERROR_KINDS,
  AI_ERROR_LABELS,
  AiError,
  detectAiErrorKind,
  formatAiErrorMessage,
  redactSensitiveText,
  toAiError,
  type AiErrorKind,
  type ModelErrorContext,
} from "./errors";

export {
  createFakeModelRuntime,
  FAKE_DEFAULT_RESPONSE,
  fauxAssistantMessage,
  fauxText,
  fauxThinking,
  fauxToolCall,
  getModelRuntime,
  getModelRuntimeForState,
  type AiToolCall,
  type AiUsage,
  type ChatRequestOptions,
  type ChatResult,
  type FakeModelOptions,
  type FakeModelRuntime,
  type FauxResponseFactory,
  type FauxResponseStep,
  type ModelRuntime,
  type RuntimeStreamFn,
} from "./runtime";

export {
  generateObject,
  parseModelJson,
  type GenerateObjectOptions,
  type GenerateObjectResult,
} from "./structured";

export {
  CONNECTION_TEST_TIMEOUT_MS,
  testModelConnection,
  testModelConnectionFromState,
  type ConnectionTestResult,
  type TestConnectionOptions,
} from "./connection";

export type {
  Api,
  AssistantMessage,
  AssistantMessageEvent,
  Context,
  Message,
  Model,
  SimpleStreamOptions,
  TranscriptContext,
} from "@earendil-works/pi-ai";
