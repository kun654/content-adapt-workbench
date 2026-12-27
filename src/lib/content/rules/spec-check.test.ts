import { describe, expect, it } from "vitest";
import { evaluateSpecRules, getHardLimitViolations, SPEC_CHECK_ADVICE } from "./spec-check";
import type { PlatformRuleProfile, VariantSpecFields } from "./types";

const UPDATED_AT = new Date("2026-12-27T00:00:00.000Z");

const baseFields: VariantSpecFields = {
  title: "标题",
  body: "正文",
  tags: ["标签"],
  intro: "简介",
  coverText: "封面",
};

function makeRule(overrides: Partial<PlatformRuleProfile> = {}): PlatformRuleProfile {
  return {
    id: "temp-title-length",
    platform: "xiaohongshu",
    field: "title",
    label: "标题长度",
    metric: "max_length",
    threshold: 5,
    level: "soft",
    source: "测试来源",
    note: "以平台发布页实际提示为准",
    verified: false,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

describe("规格检查纯函数", () => {
  it("长度边界：等于上限通过，超过 1 个字按软建议警告，按码点计数", () => {
    const rules = [makeRule()];
    const equal = evaluateSpecRules({ ...baseFields, title: "一二三四五" }, rules, "xiaohongshu");
    expect(equal.results[0]).toMatchObject({
      current: 5,
      limit: 5,
      level: "soft",
      status: "pass",
    });
    expect(equal.passedCount).toBe(1);
    expect(equal.warningCount).toBe(0);
    expect(equal.hardCount).toBe(0);

    const over = evaluateSpecRules({ ...baseFields, title: "一二三四五六" }, rules, "xiaohongshu");
    expect(over.results[0]).toMatchObject({
      current: 6,
      limit: 5,
      level: "soft",
      status: "warning",
    });
    expect(over.results[0].message).toContain("超出软建议上限");
    expect(over.warningCount).toBe(1);

    const emojiEqual = evaluateSpecRules({ ...baseFields, title: "😀😀😀😀😀" }, rules, "xiaohongshu");
    expect(emojiEqual.results[0].current).toBe(5);
    expect(emojiEqual.results[0].status).toBe("pass");
    const emojiOver = evaluateSpecRules({ ...baseFields, title: "😀😀😀😀😀😀" }, rules, "xiaohongshu");
    expect(emojiOver.results[0].current).toBe(6);
    expect(emojiOver.results[0].status).toBe("warning");
  });

  it("已核实且有来源的 hard 规则超限时输出 exceeded 并列为硬上限拦截项", () => {
    const rules = [
      makeRule({
        level: "hard",
        verified: true,
        source: "平台官方发布页（2026-12-27 核对）",
      }),
    ];
    const equal = evaluateSpecRules({ ...baseFields, title: "一二三四五" }, rules, "xiaohongshu");
    expect(equal.results[0].status).toBe("pass");
    expect(equal.results[0].level).toBe("hard");

    const over = evaluateSpecRules({ ...baseFields, title: "一二三四五六" }, rules, "xiaohongshu");
    expect(over.results[0]).toMatchObject({ level: "hard", status: "exceeded" });
    expect(over.results[0].message).toContain("超出硬性上限");
    expect(over.hardCount).toBe(1);
    expect(getHardLimitViolations(over)).toHaveLength(1);

    const passReport = evaluateSpecRules({ ...baseFields, title: "一二三四五" }, rules, "xiaohongshu");
    expect(getHardLimitViolations(passReport)).toEqual([]);
  });

  it("未核实或来源缺失的 hard 规则一律降级为 soft", () => {
    const unverified = evaluateSpecRules(
      { ...baseFields, title: "一二三四五六" },
      [makeRule({ level: "hard", verified: false, source: "待核实来源" })],
      "xiaohongshu",
    );
    expect(unverified.results[0]).toMatchObject({ level: "soft", status: "warning", verified: false });
    expect(unverified.hardCount).toBe(0);
    expect(getHardLimitViolations(unverified)).toEqual([]);

    const missingSource = evaluateSpecRules(
      { ...baseFields, title: "一二三四五六" },
      [makeRule({ level: "hard", verified: true, source: "   " })],
      "xiaohongshu",
    );
    expect(missingSource.results[0]).toMatchObject({ level: "soft", status: "warning" });
    expect(missingSource.hardCount).toBe(0);
  });

  it("支持数量上限与单个标签长度，并保留来源、更新时间与提示", () => {
    const rules = [
      makeRule({
        id: "tags-count",
        field: "tags",
        label: "标签数量",
        metric: "max_count",
        threshold: 2,
      }),
      makeRule({
        id: "tag-length",
        field: "tag",
        label: "单个标签长度",
        metric: "max_length",
        threshold: 3,
      }),
    ];
    const report = evaluateSpecRules(
      { ...baseFields, tags: ["三个字", "四个字呢"] },
      rules,
      "xiaohongshu",
    );
    expect(report.results[0]).toMatchObject({
      field: "tags",
      current: 2,
      limit: 2,
      status: "pass",
      source: "测试来源",
      note: "以平台发布页实际提示为准",
      updatedAt: UPDATED_AT,
    });
    expect(report.results[1]).toMatchObject({
      field: "tag",
      current: 4,
      limit: 3,
      status: "warning",
    });
    expect(report.advice).toBe(SPEC_CHECK_ADVICE);
    expect(report.advice).toContain("以平台发布页实际提示为准");
  });

  it("没有规则时返回空结果并保留建议文案", () => {
    const report = evaluateSpecRules(baseFields, [], "xiaohongshu");
    expect(report.hasRules).toBe(false);
    expect(report.results).toEqual([]);
    expect(report.passedCount).toBe(0);
    expect(report.advice).toContain("以平台发布页实际提示为准");
  });
});
