import {
  AiError,
  formatAiErrorMessage,
  ModelConfigError,
  type ModelEnv,
  type ModelRuntime,
} from "@/lib/ai";

export type AiCallOptions = {
  runtime?: ModelRuntime;
  env?: ModelEnv;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export class WorkbenchAiError extends Error {
  readonly code: "validation_error" | "invalid_output";

  constructor(code: "validation_error" | "invalid_output", message: string) {
    super(message);
    this.name = "WorkbenchAiError";
    this.code = code;
  }
}

export function toWorkbenchAiErrorMessage(error: unknown): string {
  if (error instanceof ModelConfigError) {
    return error.message;
  }
  if (error instanceof AiError) {
    return formatAiErrorMessage(error.kind, error.message);
  }
  if (error instanceof WorkbenchAiError) {
    return error.message;
  }
  return "AI 生成失败，请稍后重试。";
}
