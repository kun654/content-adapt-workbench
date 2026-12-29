import { z } from "zod";
import { PLATFORM_IDS } from "./platforms";
import {
  MAX_BODY_LENGTH,
  MAX_COVER_TEXT_LENGTH,
  MAX_INTRO_LENGTH,
  MAX_TAG_COUNT,
  MAX_TAG_LENGTH,
  MAX_TITLE_LENGTH,
  TITLE_CANDIDATE_COUNT,
} from "./validation";

const platformSchema = z.enum(PLATFORM_IDS, { error: "不支持的平台" });

const titleCandidateSchema = z
  .string({ error: "请填写标题候选" })
  .trim()
  .min(1, { error: "请填写标题候选" })
  .max(MAX_TITLE_LENGTH, { error: `标题不能超过 ${MAX_TITLE_LENGTH} 个字` });

const tagSchema = z
  .string({ error: "标签格式不正确" })
  .trim()
  .min(1, { error: "标签不能为空" })
  .max(MAX_TAG_LENGTH, { error: `单个标签不能超过 ${MAX_TAG_LENGTH} 个字` });

export const platformVariantDraftSchema = z
  .object({
    platform: platformSchema,
    titleCandidates: z
      .array(titleCandidateSchema, { error: "请填写 3 个标题候选" })
      .length(TITLE_CANDIDATE_COUNT, { error: "需要填写 3 个标题候选" }),
    body: z
      .string({ error: "正文格式不正确" })
      .trim()
      .min(1, { error: "正文不能为空" })
      .max(MAX_BODY_LENGTH, { error: `正文不能超过 ${MAX_BODY_LENGTH} 个字` }),
    tags: z
      .array(tagSchema)
      .max(MAX_TAG_COUNT, { error: `标签不能超过 ${MAX_TAG_COUNT} 个` }),
    intro: z
      .string({ error: "简介格式不正确" })
      .trim()
      .min(1, { error: "简介不能为空" })
      .max(MAX_INTRO_LENGTH, { error: `简介不能超过 ${MAX_INTRO_LENGTH} 个字` }),
    coverText: z
      .string({ error: "封面文案格式不正确" })
      .trim()
      .min(1, { error: "封面文案不能为空" })
      .max(MAX_COVER_TEXT_LENGTH, { error: `封面文案不能超过 ${MAX_COVER_TEXT_LENGTH} 个字` }),
  })
  .strict();

export const generatedPlatformVariantsSchema = z
  .object({
    variants: z
      .array(platformVariantDraftSchema)
      .min(1, { error: "至少需要生成 1 个平台版本" })
      .max(PLATFORM_IDS.length, { error: "目标平台数量超出范围" }),
  })
  .strict();

export type PlatformVariantDraft = z.infer<typeof platformVariantDraftSchema>;
export type GeneratedPlatformVariants = z.infer<typeof generatedPlatformVariantsSchema>;

export const COMPLIANCE_SUGGESTION_FIELDS = ["title", "body", "tags", "intro", "coverText"] as const;
export const COMPLIANCE_SUGGESTION_RISKS = ["high", "medium", "low"] as const;

export const complianceSuggestionSchema = z
  .object({
    field: z.enum(COMPLIANCE_SUGGESTION_FIELDS, { error: "建议字段无效" }),
    riskLevel: z.enum(COMPLIANCE_SUGGESTION_RISKS, { error: "风险等级无效" }),
    issue: z.string().trim().min(1).max(300),
    suggestion: z.string().trim().min(1).max(500),
  })
  .strict();

export const complianceSuggestionsSchema = z
  .object({
    suggestions: z.array(complianceSuggestionSchema).max(8),
  })
  .strict();

export type ComplianceSuggestion = z.infer<typeof complianceSuggestionSchema>;
export type ComplianceSuggestions = z.infer<typeof complianceSuggestionsSchema>;

export const weeklyReportNarrativeSchema = z
  .object({
    narrative: z.string().trim().min(1).max(2000),
    nextWeekSuggestions: z
      .array(z.string().trim().min(1).max(300))
      .min(1)
      .max(5),
  })
  .strict();

export type WeeklyReportNarrative = z.infer<typeof weeklyReportNarrativeSchema>;

export const projectReviewAdviceSchema = z
  .object({
    narrative: z.string().trim().min(1).max(2000),
    suggestions: z
      .array(z.string().trim().min(1).max(300))
      .min(1)
      .max(5),
  })
  .strict();

export type ProjectReviewAdvice = z.infer<typeof projectReviewAdviceSchema>;

export const AI_COMPLIANCE_DISCLAIMER =
  "AI 建议仅为辅助参考，不是法律意见，也不承诺内容不会被处置；请以平台规则与人工判断为准。";
