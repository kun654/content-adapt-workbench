import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_PRICES,
  calculateCostMicros,
  formatMicrosUsd,
  priceUsage,
  resolveModelPricing,
} from "./pricing";

describe("模型单价与成本", () => {
  it("默认价格表为空，未配置单价时为 unpriced 且成本为 null（不是 0）", () => {
    expect(DEFAULT_MODEL_PRICES).toEqual({});
    expect(resolveModelPricing("fake", "fake-model", {})).toBeNull();
    expect(
      priceUsage({ provider: "fake", model: "fake-model", promptTokens: 100, completionTokens: 50, env: {} }),
    ).toEqual({ costMicros: null, costStatus: "unpriced", pricing: null });
    expect(formatMicrosUsd(null)).toBe("未定价");
  });

  it("两个环境变量都合法时按每百万 token 微美元计算并四舍五入", () => {
    const env = {
      MODEL_PRICE_INPUT_PER_MTOK_MICROS: "1000000",
      MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "2000000",
    };
    const priced = priceUsage({
      provider: "openai",
      model: "gpt-x",
      promptTokens: 1500,
      completionTokens: 500,
      env,
    });
    expect(priced.costStatus).toBe("priced");
    // 1500×1 + 500×2 = 2500 micros
    expect(priced.costMicros).toBe(2500);
    expect(formatMicrosUsd(2500)).toBe("$0.002500");
  });

  it("小数/负数/非整数单价与只设置一项时整体视为未定价", () => {
    expect(resolveModelPricing("p", "m", { MODEL_PRICE_INPUT_PER_MTOK_MICROS: "1" })).toBeNull();
    expect(
      resolveModelPricing("p", "m", {
        MODEL_PRICE_INPUT_PER_MTOK_MICROS: "-1",
        MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "2",
      }),
    ).toBeNull();
    expect(
      resolveModelPricing("p", "m", {
        MODEL_PRICE_INPUT_PER_MTOK_MICROS: "1.5",
        MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "2",
      }),
    ).toBeNull();
    expect(
      resolveModelPricing("p", "m", {
        MODEL_PRICE_INPUT_PER_MTOK_MICROS: "abc",
        MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "2",
      }),
    ).toBeNull();
  });

  it("零单价是合法已定价配置，零 token 成本为 0", () => {
    const env = {
      MODEL_PRICE_INPUT_PER_MTOK_MICROS: "0",
      MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "0",
    };
    expect(
      priceUsage({ provider: "p", model: "m", promptTokens: 10, completionTokens: 10, env }),
    ).toMatchObject({ costStatus: "priced", costMicros: 0 });
  });

  it("环境变量未设置时回退到集中价格表，环境变量优先", () => {
    const table = {
      "p:m": { inputMicrosPerMillionTokens: 500, outputMicrosPerMillionTokens: 1000 },
    };
    expect(
      calculateCostMicros({
        promptTokens: 2000,
        completionTokens: 1000,
        pricing: table["p:m"],
      }),
    ).toBe(2);
    expect(priceUsage({ provider: "p", model: "m", promptTokens: 2000, completionTokens: 0, env: {}, table }))
      .toMatchObject({ costStatus: "priced", costMicros: 1 });
    expect(
      priceUsage({
        provider: "p",
        model: "m",
        promptTokens: 1000,
        completionTokens: 0,
        env: { MODEL_PRICE_INPUT_PER_MTOK_MICROS: "1000000", MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "0" },
        table,
      }),
    ).toMatchObject({ costStatus: "priced", costMicros: 1000 });
  });
});
