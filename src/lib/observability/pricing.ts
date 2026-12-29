export const MICROS_PER_USD = 1_000_000;

export type CostStatus = "priced" | "unpriced";

/**
 * 单价单位：微美元 / 每百万 token（micros USD per 1M tokens）。
 * cost_micros = round((promptTokens × input + completionTokens × output) / 1,000,000)。
 */
export type ModelPricing = {
  inputMicrosPerMillionTokens: number;
  outputMicrosPerMillionTokens: number;
};

export type ModelEnv = Record<string, string | undefined>;

/** 集中价格表（键 `provider:model`）；仅用于估算展示，不承诺账单精度。 */
export const DEFAULT_MODEL_PRICES: Readonly<Record<string, ModelPricing>> = Object.freeze({});

export function modelPriceKey(provider: string, model: string): string {
  return `${provider}:${model}`;
}

function parsePrice(raw: string | undefined): number | null {
  const value = raw?.trim();
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || !Number.isInteger(parsed)) return null;
  return parsed;
}

export function resolveModelPricing(
  provider: string,
  model: string,
  env: ModelEnv = process.env,
  table: Readonly<Record<string, ModelPricing>> = DEFAULT_MODEL_PRICES,
): ModelPricing | null {
  const rawInput = env.MODEL_PRICE_INPUT_PER_MTOK_MICROS?.trim();
  const rawOutput = env.MODEL_PRICE_OUTPUT_PER_MTOK_MICROS?.trim();
  if (rawInput || rawOutput) {
    const input = parsePrice(rawInput);
    const output = parsePrice(rawOutput);
    if (input === null || output === null) return null;
    return { inputMicrosPerMillionTokens: input, outputMicrosPerMillionTokens: output };
  }
  return table[modelPriceKey(provider, model)] ?? null;
}

export function calculateCostMicros(input: {
  promptTokens: number;
  completionTokens: number;
  pricing: ModelPricing;
}): number {
  const prompt = Math.max(0, Math.round(input.promptTokens));
  const completion = Math.max(0, Math.round(input.completionTokens));
  return Math.round(
    (prompt * input.pricing.inputMicrosPerMillionTokens +
      completion * input.pricing.outputMicrosPerMillionTokens) /
      MICROS_PER_USD,
  );
}

export type PricedUsage = {
  costMicros: number | null;
  costStatus: CostStatus;
  pricing: ModelPricing | null;
};

export function priceUsage(input: {
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  env?: ModelEnv;
  table?: Readonly<Record<string, ModelPricing>>;
}): PricedUsage {
  const pricing = resolveModelPricing(input.provider, input.model, input.env, input.table);
  if (!pricing) {
    return { costMicros: null, costStatus: "unpriced", pricing: null };
  }
  return {
    costMicros: calculateCostMicros({
      promptTokens: input.promptTokens,
      completionTokens: input.completionTokens,
      pricing,
    }),
    costStatus: "priced",
    pricing,
  };
}

export function formatMicrosUsd(micros: number | null): string {
  if (micros === null) return "未定价";
  return `$${(micros / MICROS_PER_USD).toFixed(6)}`;
}

export const COST_STATUS_LABELS: Record<CostStatus, string> = {
  priced: "已定价",
  unpriced: "未定价",
};
