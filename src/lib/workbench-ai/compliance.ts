import {
  AI_COMPLIANCE_DISCLAIMER,
  complianceSuggestionsSchema,
  type ComplianceSuggestion,
} from "@/lib/content/ai-schemas";
import { getPlatformConfig } from "@/lib/content/platforms";
import type { ComplianceCheckReport } from "@/lib/content/rules/types";
import { getVariant } from "@/lib/content/service";
import { generateObject } from "@/lib/ai";
import { toWorkbenchAiErrorMessage, type AiCallOptions } from "./errors";

export type ComplianceAiResult =
  | {
      status: "ok";
      suggestions: ComplianceSuggestion[];
      disclaimer: string;
    }
  | {
      status: "fallback";
      suggestions: [];
      error: string;
      disclaimer: string;
    };

function fieldLabel(field: string): string {
  switch (field) {
    case "title":
      return "选定标题";
    case "body":
      return "正文/口播稿";
    case "tags":
      return "标签";
    case "intro":
      return "简介";
    case "coverText":
      return "封面文案";
    default:
      return field;
  }
}

export async function suggestCompliance(input: {
  projectId: string;
  platform: string;
  report: ComplianceCheckReport;
} & AiCallOptions): Promise<ComplianceAiResult> {
  const variant = await getVariant(input.projectId, input.platform);
  if (!variant) {
    return {
      status: "fallback",
      suggestions: [],
      error: "平台版本不存在，已返回仅规则检查结果。",
      disclaimer: AI_COMPLIANCE_DISCLAIMER,
    };
  }
  const platformName = getPlatformConfig(input.platform)?.name ?? input.platform;
  const selectedTitle =
    variant.titleCandidates[variant.selectedTitleIndex] ?? variant.titleCandidates[0] ?? "";
  const hitLines =
    input.report.hits.length === 0
      ? "（规则未命中词表/正则风险）"
      : input.report.hits
          .map((hit) => `- ${fieldLabel(hit.field)}「${hit.matchedText}」：${hit.ruleTitle}（${hit.riskLevel}）`)
          .join("\n");
  const reminderLines =
    input.report.reminders.length === 0
      ? "（无固定提醒）"
      : input.report.reminders
          .map((reminder) => `- ${reminder.title}（${reminder.riskLevel}）：${reminder.message}`)
          .join("\n");
  const prompt = [
    `平台：${platformName}（${input.platform}）`,
    `## 待检查内容`,
    `选定标题：${selectedTitle}`,
    `正文/口播稿：\n${variant.body}`,
    `标签：${variant.tags.join("、") || "（无）"}`,
    `简介：${variant.intro || "（无）"}`,
    `封面文案：${variant.coverText || "（无）"}`,
    `## 规则检查已命中`,
    hitLines,
    `## 规则固定提醒`,
    reminderLines,
    `## 任务`,
    "请在规则检查之外补充最多 8 条可能被平台处置或违反广告法/联系方式/版权/AI 标识要求的风险建议，不要编造不存在的违规；没有补充风险时可返回空数组。每条包含 field（title/body/tags/intro/coverText）、riskLevel（high/medium/low）、issue、suggestion。",
  ].join("\n\n");
  const system = [
    "你是自媒体内容合规预检助手，只输出符合要求的 JSON。",
    "只基于给出的内容与规则结果提出审慎、可执行的修改建议，不编造规则或法律条文，不承诺内容不会被处置。",
    "输出 JSON 对象 {\"suggestions\":[...]}；每条包含 field、riskLevel、issue、suggestion。",
  ].join("\n");
  try {
    const result = await generateObject({
      schema: complianceSuggestionsSchema,
      system,
      prompt,
      runtime: input.runtime,
      env: input.env,
      signal: input.signal,
      timeoutMs: input.timeoutMs ?? 20_000,
      temperature: 0.1,
    });
    return {
      status: "ok",
      suggestions: result.object.suggestions,
      disclaimer: AI_COMPLIANCE_DISCLAIMER,
    };
  } catch (error) {
    return {
      status: "fallback",
      suggestions: [],
      error: `AI 合规建议生成失败，已降级为仅规则检查结果：${toWorkbenchAiErrorMessage(error)}`,
      disclaimer: AI_COMPLIANCE_DISCLAIMER,
    };
  }
}
