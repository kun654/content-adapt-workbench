import { z } from "zod";
import { ModelConfigError, type ModelEnv, type ModelProvider } from "./config";
import { AI_ERROR_LABELS, AiError, toAiError } from "./errors";
import {
  getModelRuntime,
  type AiUsage,
  type ModelRuntime,
} from "./runtime";

export type GenerateObjectOptions<S extends z.ZodType> = {
  schema: S;
  prompt: string;
  system?: string;
  runtime?: ModelRuntime;
  env?: ModelEnv;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxTokens?: number;
  temperature?: number;
};

export type GenerateObjectResult<T> = {
  object: T;
  usage: AiUsage;
  model: string;
  provider: ModelProvider;
};

const DEFAULT_SYSTEM_PROMPT = "你是一个严谨的助手，只输出符合要求的 JSON。";

function buildJsonInstruction(schema: z.ZodType): string {
  const lines = [
    "请只返回一个符合以下 JSON Schema 的 JSON 对象，不要输出任何解释、前后缀或 Markdown 代码块。",
  ];
  try {
    lines.push(JSON.stringify(z.toJSONSchema(schema)));
  } catch {
    // 某些 Zod schema 无法转为 JSON Schema 时仍由提示约束并由 Zod 最终校验。
  }
  return lines.join("\n");
}

export function parseModelJson(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new AiError("invalid_output", `${AI_ERROR_LABELS.invalid_output}：返回内容为空。`);
  }

  const candidates: string[] = [];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.trim()) {
    candidates.push(fenced[1].trim());
  }
  candidates.push(trimmed);
  const start = trimmed.search(/[[{]/);
  const end = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));
  if (start >= 0 && end > start) {
    candidates.push(trimmed.slice(start, end + 1));
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // 尝试下一个候选文本。
    }
  }
  throw new AiError("invalid_output", `${AI_ERROR_LABELS.invalid_output}：返回内容不是合法 JSON。`);
}

export async function generateObject<S extends z.ZodType>(
  options: GenerateObjectOptions<S>,
): Promise<GenerateObjectResult<z.infer<S>>> {
  const runtime =
    options.runtime ??
    (options.env
      ? getModelRuntime(options.env)
      : await (await import("@/lib/settings/model-settings")).getEffectiveModelRuntimeFromDb(
          process.env,
        ));

  const system = options.system
    ? `${options.system}\n\n${buildJsonInstruction(options.schema)}`
    : `${DEFAULT_SYSTEM_PROMPT}\n\n${buildJsonInstruction(options.schema)}`;

  try {
    const result = await runtime.complete(
      {
        systemPrompt: system,
        messages: [{ role: "user", content: options.prompt, timestamp: Date.now() }],
      },
      {
        signal: options.signal,
        timeoutMs: options.timeoutMs,
        maxTokens: options.maxTokens,
        temperature: options.temperature,
      },
    );
    const parsedJson = parseModelJson(result.text);
    const parsed = options.schema.safeParse(parsedJson);
    if (!parsed.success) {
      throw new AiError(
        "invalid_output",
        `${AI_ERROR_LABELS.invalid_output}：返回 JSON 不符合预期结构。`,
      );
    }
    return {
      object: parsed.data as z.infer<S>,
      usage: result.usage,
      model: runtime.modelName,
      provider: runtime.provider,
    };
  } catch (error) {
    if (error instanceof ModelConfigError) throw error;
    throw toAiError(error);
  }
}
