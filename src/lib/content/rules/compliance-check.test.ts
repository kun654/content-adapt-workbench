import { describe, expect, it } from "vitest";
import {
  COMPLIANCE_DISCLAIMER,
  evaluateCompliance,
} from "./compliance-check";
import { COMPLIANCE_RULES_SEED } from "./seed";
import type { ComplianceRule, VariantSpecFields } from "./types";

const UPDATED_AT = new Date("2026-12-27T00:00:00.000Z");

const safeFields: VariantSpecFields = {
  title: "我的早起方法",
  body: "第一，早睡。第二，少看手机。",
  tags: ["效率", "早起"],
  intro: "普通简介",
  coverText: "早安封面",
};

function makeRule(overrides: Partial<ComplianceRule> = {}): ComplianceRule {
  return {
    id: "temp-rule",
    ruleKey: "temp-rule",
    category: "ad_law",
    title: "测试规则",
    matchType: "terms",
    terms: [],
    pattern: null,
    riskLevel: "high",
    suggestion: "修改建议",
    source: "测试来源",
    verified: false,
    platforms: [],
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

describe("合规检查纯函数", () => {
  it("普通文案不误报，也不把“第一”当成极限词", () => {
    const report = evaluateCompliance(safeFields, COMPLIANCE_RULES_SEED, "xiaohongshu");
    expect(report.hits).toEqual([]);
    expect(report.reminders.map((item) => item.title)).toEqual([
      "AI 生成内容标识提醒",
      "版权/水印提示",
    ]);
    expect(report.disclaimer).toBe(COMPLIANCE_DISCLAIMER);
    expect(report.disclaimer).toContain("不是法律意见");
    expect(report.disclaimer).toContain("不承诺");
  });

  it("词表命中输出字段、位置、命中词、风险等级、建议与来源", () => {
    const rule = makeRule({
      terms: ["全网第一"],
      riskLevel: "high",
      suggestion: "删除或替换绝对化表述",
      source: "广告法公开整理（待核实）",
    });
    const report = evaluateCompliance(
      { ...safeFields, body: "这是全网第一的早起方法" },
      [rule],
      "xiaohongshu",
    );
    expect(report.hits).toHaveLength(1);
    expect(report.hits[0]).toMatchObject({
      ruleId: "temp-rule",
      ruleKey: "temp-rule",
      ruleTitle: "测试规则",
      category: "ad_law",
      riskLevel: "high",
      field: "body",
      fieldLabel: "正文/口播稿",
      matchedText: "全网第一",
      position: 2,
      end: 6,
      suggestion: "删除或替换绝对化表述",
      source: "广告法公开整理（待核实）",
      verified: false,
      updatedAt: UPDATED_AT,
    });
    expect(report.highRiskCount).toBe(1);
  });

  it("词表匹配忽略英文大小写，并优先匹配更长的词", () => {
    const rule = makeRule({ terms: ["vx", "加我vx"] });
    const report = evaluateCompliance(
      { ...safeFields, body: "欢迎加我VX了解" },
      [rule],
      "xiaohongshu",
    );
    expect(report.hits).toHaveLength(1);
    expect(report.hits[0]).toMatchObject({
      matchedText: "加我VX",
      position: 2,
      end: 6,
    });
  });

  it("正则规则匹配联系方式，并定位到对应标签", () => {
    const rule = makeRule({
      category: "contact",
      title: "站外引流/联系方式",
      matchType: "regex",
      terms: [],
      pattern: "(?:加|加我|私信|联系).{0,4}(?:微信|vx|v信|qq|公众号)",
      riskLevel: "medium",
      suggestion: "避免直接留联系方式",
    });
    const report = evaluateCompliance(
      {
        ...safeFields,
        body: "你好，加我微信聊",
        tags: ["效率", "私信vx领资料"],
      },
      [rule],
      "xiaohongshu",
    );
    expect(report.hits).toHaveLength(2);
    const bodyHit = report.hits.find((hit) => hit.field === "body");
    expect(bodyHit).toMatchObject({
      matchedText: "加我微信",
      fieldLabel: "正文/口播稿",
      position: 3,
      end: 7,
      riskLevel: "medium",
      suggestion: "避免直接留联系方式",
    });
    const tagHit = report.hits.find((hit) => hit.field === "tags");
    expect(tagHit).toMatchObject({
      matchedText: "私信vx",
      fieldLabel: "标签 2",
      position: 0,
      end: 4,
    });
    expect(report.highRiskCount).toBe(0);
  });

  it("命中结果按风险等级排序（高风险在前）", () => {
    const rules = [
      makeRule({
        id: "contact",
        ruleKey: "contact",
        category: "contact",
        matchType: "regex",
        pattern: "加我微信",
        riskLevel: "medium",
        suggestion: "去掉联系方式",
      }),
      makeRule({
        id: "absolute",
        ruleKey: "absolute",
        terms: ["全网第一"],
        riskLevel: "high",
        suggestion: "去掉极限词",
      }),
    ];
    const report = evaluateCompliance(
      { ...safeFields, title: "全网第一", body: "加我微信" },
      rules,
      "xiaohongshu",
    );
    expect(report.hits.map((hit) => hit.ruleKey)).toEqual(["absolute", "contact"]);
    expect(report.highRiskCount).toBe(1);
  });

  it("按平台适用规则，提醒项按平台过滤并保留来源与建议", () => {
    const rules = [
      makeRule({
        id: "xhs-reminder",
        ruleKey: "xhs-reminder",
        category: "ai_label",
        title: "AI 生成内容标识提醒",
        matchType: "reminder",
        riskLevel: "medium",
        suggestion: "请添加 AI 生成标识",
        source: "平台规则（待核实）",
        platforms: ["xiaohongshu"],
      }),
      makeRule({
        id: "xhs-term",
        ruleKey: "xhs-term",
        terms: ["全网第一"],
        platforms: ["xiaohongshu"],
      }),
    ];

    const xhs = evaluateCompliance(
      { ...safeFields, body: "全网第一" },
      rules,
      "xiaohongshu",
    );
    expect(xhs.hits).toHaveLength(1);
    expect(xhs.reminders).toEqual([
      expect.objectContaining({
        title: "AI 生成内容标识提醒",
        message: "请添加 AI 生成标识",
        source: "平台规则（待核实）",
        updatedAt: UPDATED_AT,
        riskLevel: "medium",
      }),
    ]);

    const wechat = evaluateCompliance(
      { ...safeFields, body: "全网第一" },
      rules,
      "wechat",
    );
    expect(wechat.hits).toEqual([]);
    expect(wechat.reminders).toEqual([]);
  });

  it("种子规则包含 AI 标识、版权/水印提醒及词表/正则规则", () => {
    expect(COMPLIANCE_RULES_SEED.some((rule) => rule.category === "ai_label")).toBe(true);
    expect(COMPLIANCE_RULES_SEED.some((rule) => rule.category === "copyright")).toBe(true);
    expect(COMPLIANCE_RULES_SEED.some((rule) => rule.matchType === "terms")).toBe(true);
    expect(COMPLIANCE_RULES_SEED.some((rule) => rule.matchType === "regex")).toBe(true);
    const adLaw = COMPLIANCE_RULES_SEED.find((rule) => rule.category === "ad_law");
    const aiLabel = COMPLIANCE_RULES_SEED.find((rule) => rule.category === "ai_label");
    const copyright = COMPLIANCE_RULES_SEED.find((rule) => rule.category === "copyright");
    const prohibited = COMPLIANCE_RULES_SEED.find((rule) => rule.category === "prohibited");
    const contact = COMPLIANCE_RULES_SEED.find((rule) => rule.category === "contact");
    expect(adLaw).toMatchObject({ verified: true });
    expect(adLaw?.source).toContain("广告法");
    expect(aiLabel).toMatchObject({ verified: true });
    expect(aiLabel?.source).toContain("人工智能生成合成内容标识办法");
    expect(copyright).toMatchObject({ verified: true });
    expect(copyright?.source).toContain("著作权法");
    expect(prohibited).toMatchObject({ verified: false });
    expect(prohibited?.source).toContain("待核实");
    expect(contact).toMatchObject({ verified: false });
    expect(contact?.source).toContain("待核实");
    for (const rule of COMPLIANCE_RULES_SEED) {
      expect(rule.source.length).toBeGreaterThan(0);
      expect(rule.updatedAt).toEqual(UPDATED_AT);
    }
  });
});
