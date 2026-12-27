import { z } from "zod";
import { PLATFORM_IDS } from "./platforms";

export const TITLE_CANDIDATE_COUNT = 3;
export const MAX_TITLE_LENGTH = 100;
export const MAX_BODY_LENGTH = 50000;
export const MAX_TAG_COUNT = 30;
export const MAX_TAG_LENGTH = 30;
export const MAX_INTRO_LENGTH = 1000;
export const MAX_COVER_TEXT_LENGTH = 200;

const platformSchema = z.enum(PLATFORM_IDS, { error: "不支持的平台" });

const titleCandidateSchema = z
  .string({ error: "请填写标题候选" })
  .trim()
  .min(1, { error: "请填写标题候选" })
  .max(MAX_TITLE_LENGTH, { error: `标题不能超过 ${MAX_TITLE_LENGTH} 个字` });

export const variantInputSchema = z
  .object({
    titleCandidates: z
      .array(titleCandidateSchema, { error: "请填写 3 个标题候选" })
      .length(TITLE_CANDIDATE_COUNT, { error: "需要填写 3 个标题候选" }),
    selectedTitleIndex: z
      .number({ error: "请选择 1 个选定标题" })
      .int({ error: "选定标题必须是 3 个标题候选之一" })
      .min(0, { error: "选定标题必须是 3 个标题候选之一" })
      .max(TITLE_CANDIDATE_COUNT - 1, { error: "选定标题必须是 3 个标题候选之一" }),
    body: z
      .string({ error: "正文格式不正确" })
      .trim()
      .max(MAX_BODY_LENGTH, { error: `正文不能超过 ${MAX_BODY_LENGTH} 个字` }),
    tags: z
      .array(
        z
          .string()
          .trim()
          .min(1, { error: "标签不能为空" })
          .max(MAX_TAG_LENGTH, { error: `单个标签不能超过 ${MAX_TAG_LENGTH} 个字` }),
      )
      .max(MAX_TAG_COUNT, { error: `标签不能超过 ${MAX_TAG_COUNT} 个` }),
    intro: z
      .string({ error: "简介格式不正确" })
      .trim()
      .max(MAX_INTRO_LENGTH, { error: `简介不能超过 ${MAX_INTRO_LENGTH} 个字` }),
    coverText: z
      .string({ error: "封面文案格式不正确" })
      .trim()
      .max(MAX_COVER_TEXT_LENGTH, { error: `封面文案不能超过 ${MAX_COVER_TEXT_LENGTH} 个字` }),
  })
  .superRefine((value, context) => {
    if (value.selectedTitleIndex < 0 || value.selectedTitleIndex >= value.titleCandidates.length) {
      context.addIssue({
        code: "custom",
        path: ["selectedTitleIndex"],
        message: "选定标题必须是 3 个标题候选之一",
      });
    }
  });

export type VariantInput = z.infer<typeof variantInputSchema>;

export type VariantFieldErrors = {
  platform?: string;
  titleCandidates?: string[];
  selectedTitleIndex?: string;
  body?: string;
  tags?: string;
  intro?: string;
  coverText?: string;
};

export const initVariantModeSchema = z.enum(["master", "blank"], { error: "初始化方式无效" });

export type InitVariantMode = z.infer<typeof initVariantModeSchema>;

export type InitVariantFieldErrors = {
  platform?: string;
  projectId?: string;
  mode?: string;
};

export const initVariantSchema = z.object({
  projectId: z.string().uuid({ error: "项目 ID 无效" }),
  platform: platformSchema,
  mode: initVariantModeSchema,
});

export function toVariantFieldErrors(error: z.ZodError): VariantFieldErrors {
  const errors: VariantFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field === "platform") {
      errors.platform ??= issue.message;
    } else if (field === "titleCandidates") {
      errors.titleCandidates ??= [];
      const index = typeof issue.path[1] === "number" ? issue.path[1] : -1;
      if (index >= 0 && index < TITLE_CANDIDATE_COUNT) {
        errors.titleCandidates[index] ??= issue.message;
      } else {
        errors.titleCandidates[0] ??= issue.message;
      }
    } else if (field === "selectedTitleIndex") {
      errors.selectedTitleIndex ??= issue.message;
    } else if (field === "body") {
      errors.body ??= issue.message;
    } else if (field === "tags") {
      errors.tags ??= issue.message;
    } else if (field === "intro") {
      errors.intro ??= issue.message;
    } else if (field === "coverText") {
      errors.coverText ??= issue.message;
    }
  }
  return errors;
}

export function toInitVariantFieldErrors(error: z.ZodError): InitVariantFieldErrors {
  const errors: InitVariantFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field === "projectId") {
      errors.projectId ??= issue.message;
    } else if (field === "platform") {
      errors.platform ??= issue.message;
    } else if (field === "mode") {
      errors.mode ??= issue.message;
    }
  }
  return errors;
}

export function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(/[\n,，]/)) {
    const tag = part.trim();
    if (!tag || seen.has(tag)) {
      continue;
    }
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

export function selectedTitleOf(variant: { titleCandidates: string[]; selectedTitleIndex: number }): string {
  return variant.titleCandidates[variant.selectedTitleIndex] ?? "";
}
