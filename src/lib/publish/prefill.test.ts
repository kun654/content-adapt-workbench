import { describe, expect, it } from "vitest";
import { evaluateCompliance } from "@/lib/content/rules/compliance-check";
import { evaluateSpecRules } from "@/lib/content/rules/spec-check";
import {
  COMPLIANCE_RULES_SEED,
  PLATFORM_RULE_PROFILES_SEED,
} from "@/lib/content/rules/seed";
import type { VariantCheckReport } from "@/lib/content/rules/types";
import { PLATFORM_PUBLISH_CONFIGS } from "./platform-config";
import {
  collectPrefillBlockingReasons,
  computeReceiptMatchWindow,
} from "./prefill";

function buildReport(
  platform: "xiaohongshu",
  fields: { title: string; body: string; tags: string[]; intro: string; coverText: string },
): VariantCheckReport {
  return {
    spec: evaluateSpecRules(
      fields,
      PLATFORM_RULE_PROFILES_SEED.filter((rule) => rule.platform === platform),
      platform,
    ),
    compliance: evaluateCompliance(fields, COMPLIANCE_RULES_SEED, platform),
  };
}

const cleanFields = {
  title: "早起方法",
  body: "第一，早睡。第二，少看手机。",
  tags: ["早起"],
  intro: "普通简介",
  coverText: "普通封面",
};

const context = (fields: typeof cleanFields) => ({
  config: PLATFORM_PUBLISH_CONFIGS.xiaohongshu,
  variant: {
    titleCandidates: [fields.title, "", ""],
    selectedTitleIndex: 0,
    body: fields.body,
  },
});

describe("预填前置校验（复用票 05 规则）", () => {
  it("干净内容不阻止预填", () => {
    const report = buildReport("xiaohongshu", cleanFields);
    expect(collectPrefillBlockingReasons(report, context(cleanFields))).toEqual([]);
  });

  it("规格硬上限、合规高风险/站外联系方式与必填标题正文为空会阻止预填", () => {
    const hardSpec = { ...cleanFields, title: "标".repeat(21) };
    const hardReasons = collectPrefillBlockingReasons(
      buildReport("xiaohongshu", hardSpec),
      context(hardSpec),
    );
    expect(hardReasons.join("；")).toContain("标题长度超出硬性上限");

    const contact = { ...cleanFields, body: "欢迎加我微信了解" };
    const contactReasons = collectPrefillBlockingReasons(
      buildReport("xiaohongshu", contact),
      context(contact),
    );
    expect(contactReasons.join("；")).toContain("站外引流/联系方式命中「加我微信」");

    const highRisk = { ...cleanFields, body: "这是全网第一的方法" };
    const highReasons = collectPrefillBlockingReasons(
      buildReport("xiaohongshu", highRisk),
      context(highRisk),
    );
    expect(highReasons.join("；")).toContain("广告法极限词命中「全网第一」");

    const empty = { ...cleanFields, title: "", body: " " };
    const emptyReasons = collectPrefillBlockingReasons(
      buildReport("xiaohongshu", empty),
      context(empty),
    );
    expect(emptyReasons).toContain("必需字段「选定标题」为空");
    expect(emptyReasons).toContain("必需字段「正文/口播稿」为空");
  });

  it("软建议提醒与提醒类合规模块不阻止预填", () => {
    const longIntro = { ...cleanFields, intro: "简".repeat(101) };
    const reasons = collectPrefillBlockingReasons(
      buildReport("xiaohongshu", longIntro),
      context(longIntro),
    );
    expect(reasons).toEqual([]);
  });
});

describe("回执匹配窗口", () => {
  const now = new Date("2026-12-27T12:00:00.000Z");

  it("有回执发布时间取 ±24h，其次最近排期 ±24h，否则最近 30 天至当前 +24h", () => {
    const day = 24 * 60 * 60 * 1000;
    const fromReceipt = computeReceiptMatchWindow({
      now,
      receiptPublishedAt: new Date("2026-12-26T00:00:00.000Z"),
      scheduledAt: new Date("2026-12-20T00:00:00.000Z"),
    });
    expect(fromReceipt.windowStart).toBe("2026-12-25T00:00:00.000Z");
    expect(fromReceipt.windowEnd).toBe("2026-12-27T00:00:00.000Z");

    const fromSchedule = computeReceiptMatchWindow({
      now,
      receiptPublishedAt: null,
      scheduledAt: new Date("2026-12-27T08:00:00.000Z"),
    });
    expect(fromSchedule.windowStart).toBe("2026-12-26T08:00:00.000Z");
    expect(fromSchedule.windowEnd).toBe("2026-12-28T08:00:00.000Z");

    const fallback = computeReceiptMatchWindow({
      now,
      receiptPublishedAt: null,
      scheduledAt: null,
    });
    expect(fallback.windowStart).toBe(new Date(now.getTime() - 30 * day).toISOString());
    expect(fallback.windowEnd).toBe(new Date(now.getTime() + day).toISOString());
  });
});
