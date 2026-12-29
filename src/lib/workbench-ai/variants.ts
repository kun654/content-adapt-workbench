import type { PlatformId } from "@/lib/content/platforms";
import { getPlatformConfig, PLATFORM_IDS } from "@/lib/content/platforms";
import type { PlatformRuleProfile } from "@/lib/content/rules/types";
import { evaluateSpecRules, getHardLimitViolations } from "@/lib/content/rules/spec-check";
import type { PlatformVariant } from "@/lib/content/service";
import { getVariant } from "@/lib/content/service";
import {
  listPlatformRules,
  saveGeneratedVariantWithSpecCheck,
  saveVariantWithSpecCheck,
} from "@/lib/content/rules/service";
import {
  generatedPlatformVariantsSchema,
  type PlatformVariantDraft,
} from "@/lib/content/ai-schemas";
import { variantInputSchema, type VariantInput } from "@/lib/content/validation";
import { learnFromVariantEdit } from "@/lib/memory/edit-learning";
import { buildMemoryPromptContext } from "@/lib/memory/prompt-injection";
import { getProject } from "@/lib/projects/service";
import {
  generateObject,
} from "@/lib/ai";
import { WorkbenchAiError, type AiCallOptions } from "./errors";

export type GeneratePlatformVariantsOptions = AiCallOptions & {
  projectId: string;
  platforms?: readonly PlatformId[];
  mode?: "generate" | "regenerate";
};

export type GeneratedVariant = {
  id: string;
  projectId: string;
  platform: PlatformId;
  platformName: string;
  batch: number;
  titleCandidates: string[];
  selectedTitleIndex: number;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
  updatedAt: string;
};

function platformName(platform: PlatformId): string {
  return getPlatformConfig(platform)?.name ?? platform;
}

function normalizePlatforms(platforms?: readonly PlatformId[]): PlatformId[] {
  if (!platforms || platforms.length === 0) {
    return [...PLATFORM_IDS];
  }
  const seen = new Set<PlatformId>();
  const result: PlatformId[] = [];
  for (const platform of platforms) {
    if (!seen.has(platform)) {
      seen.add(platform);
      result.push(platform);
    }
  }
  return result;
}

function ruleSummary(rules: PlatformRuleProfile[]): string {
  if (rules.length === 0) {
    return "暂无已配置规格规则；以平台发布页提示为准。";
  }
  return rules
    .map((rule) => {
      const unit = rule.metric === "max_length" ? "字" : "个";
      const level =
        rule.level === "hard" && rule.verified && rule.source.trim().length > 0
          ? "已核实硬上限"
          : "软建议，以平台发布页为准";
      return `${rule.label} ≤ ${rule.threshold} ${unit}（${level}）`;
    })
    .join("；");
}

function platformHint(platform: PlatformId): string {
  return getPlatformConfig(platform)?.fieldHint ?? "";
}

function buildVariantPrompt(input: {
  master: { title: string; body: string };
  platforms: PlatformId[];
  rulesByPlatform: Map<PlatformId, PlatformRuleProfile[]>;
  preferencesText: string;
  memoriesText: string;
  mode: "generate" | "regenerate";
  existing?: PlatformVariant[];
}): { system: string; prompt: string } {
  const platformLines = input.platforms.map((platform) => {
    const lines = [
      `- ${platformName(platform)}（${platform}）：${platformHint(platform)}`,
      `  规格摘要：${ruleSummary(input.rulesByPlatform.get(platform) ?? [])}`,
    ];
    return lines.join("\n");
  });
  const existingSection =
    input.mode === "regenerate" && input.existing && input.existing.length > 0
      ? [
          "## 当前版本（仅重生成指定平台，其他平台保持不变；可保留其中可用信息）",
          ...input.existing.flatMap((variant) => [
            `### ${platformName(variant.platform)}（${variant.platform}）`,
            `标题候选：${variant.titleCandidates.join(" / ")}`,
            `正文：\n${variant.body}`,
            `标签：${variant.tags.join("、")}`,
            `简介：${variant.intro}`,
            `封面文案：${variant.coverText}`,
          ]),
        ].join("\n\n")
      : "";
  const prompt = [
    `## 母稿\n标题：${input.master.title}\n正文：\n${input.master.body}`,
    `## 目标平台（必须全部生成且不重复、不遗漏，顺序一致）\n目标平台：${input.platforms.join(",")}\n${platformLines.join("\n")}`,
    existingSection,
    `## 用户显式风格偏好（强约束，不可被学习记忆覆盖）\n${input.preferencesText}`,
    `## 相关长期记忆（仅作参考；与显式偏好冲突时以显式偏好为准）\n${input.memoriesText}`,
    "请输出 JSON 对象 {\"variants\":[...]}，每个平台一条，包含 platform、titleCandidates（恰好 3 个）、body、tags、intro、coverText。",
  ]
    .filter(Boolean)
    .join("\n\n");
  const system = [
    input.mode === "regenerate"
      ? "你是自媒体内容运营工作台的平台适配助手，本次只重生成指定平台版本。"
      : "你是自媒体内容运营工作台的平台适配助手，负责把母稿轻度改编为多平台版本。",
    "只输出符合要求的 JSON，不输出解释或 Markdown 代码块。",
    "基于母稿做平台调性、结构、篇幅与表达方式的轻度改写，不编造母稿没有的事实、数据、身份或承诺。",
    "每个平台必须输出恰好 3 个标题候选、正文/口播稿、标签、简介与封面文案；标签不带 # 号。",
    "严格遵守各平台规格摘要中的硬上限与用户显式风格偏好（强约束，不可被学习记忆覆盖）；相关记忆只作参考，发生冲突时以显式偏好为准。",
    "目标平台集合必须与目标平台列表完全一致，不重复、不遗漏、不添加额外平台。",
  ].join("\n");
  return { system, prompt };
}

function draftToVariantInput(draft: PlatformVariantDraft): VariantInput {
  const parsed = variantInputSchema.safeParse({
    titleCandidates: draft.titleCandidates,
    selectedTitleIndex: 0,
    body: draft.body,
    tags: draft.tags,
    intro: draft.intro,
    coverText: draft.coverText,
  });
  if (!parsed.success) {
    const reason = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "字段"}：${issue.message}`)
      .join("；");
    throw new WorkbenchAiError("validation_error", `平台 ${draft.platform} 生成结果校验失败：${reason}`);
  }
  return parsed.data;
}

function toGeneratedVariant(variant: PlatformVariant): GeneratedVariant {
  return {
    id: variant.id,
    projectId: variant.projectId,
    platform: variant.platform,
    platformName: platformName(variant.platform),
    batch: variant.batch,
    titleCandidates: variant.titleCandidates,
    selectedTitleIndex: variant.selectedTitleIndex,
    body: variant.body,
    tags: variant.tags,
    intro: variant.intro,
    coverText: variant.coverText,
    updatedAt: variant.updatedAt.toISOString(),
  };
}

export async function generatePlatformVariants(
  options: GeneratePlatformVariantsOptions,
): Promise<{ projectId: string; variants: GeneratedVariant[] }> {
  const project = await getProject(options.projectId);
  if (!project) {
    throw new WorkbenchAiError("validation_error", "项目不存在");
  }
  const platforms = normalizePlatforms(options.platforms);
  const mode = options.mode ?? (platforms.length === 1 && options.platforms ? "regenerate" : "generate");
  const rulesByPlatform = new Map<PlatformId, PlatformRuleProfile[]>();
  for (const platform of platforms) {
    rulesByPlatform.set(platform, await listPlatformRules(platform));
  }
  const memoryContext = await buildMemoryPromptContext({
    projectId: project.id,
    query: project.title.trim().slice(0, 100),
  });
  const existing =
    mode === "regenerate"
      ? (
          await Promise.all(platforms.map((platform) => getVariant(project.id, platform)))
        ).filter((variant): variant is PlatformVariant => variant !== null)
      : undefined;
  const { system, prompt } = buildVariantPrompt({
    master: project,
    platforms,
    rulesByPlatform,
    preferencesText: memoryContext.preferencesText,
    memoriesText: memoryContext.memoriesText,
    mode,
    existing,
  });

  const result = await generateObject({
    schema: generatedPlatformVariantsSchema,
    system,
    prompt,
    runtime: options.runtime,
    env: options.env,
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? 30_000,
    temperature: 0.3,
  });

  const drafts = result.object.variants;
  const returnedPlatforms = drafts.map((draft) => draft.platform);
  const uniqueReturned = new Set(returnedPlatforms);
  const expected = new Set(platforms);
  const platformMismatch =
    returnedPlatforms.length !== platforms.length ||
    uniqueReturned.size !== returnedPlatforms.length ||
    returnedPlatforms.some((platform) => !expected.has(platform));
  if (platformMismatch) {
    throw new WorkbenchAiError(
      "invalid_output",
      `模型输出平台不匹配：期望 ${platforms.join("、")}，实际 ${returnedPlatforms.join("、") || "无"}。`,
    );
  }

  // 先对全部平台做结构校验与硬上限预校验，全部通过后才写入，失败不触碰旧版本。
  const prepared = platforms.map((platform) => {
    const draft = drafts.find((item) => item.platform === platform)!;
    const input = draftToVariantInput(draft);
    const rules = rulesByPlatform.get(platform) ?? [];
    const fields = {
      title: input.titleCandidates[input.selectedTitleIndex] ?? "",
      body: input.body,
      tags: input.tags,
      intro: input.intro,
      coverText: input.coverText,
    };
    const report = evaluateSpecRules(fields, rules, platform);
    const violations = getHardLimitViolations(report);
    if (violations.length > 0) {
      const detail = violations
        .map((violation) => `${violation.label}当前 ${violation.current}、上限 ${violation.limit}`)
        .join("；");
      throw new WorkbenchAiError(
        "validation_error",
        `平台「${platformName(platform)}」生成结果超出硬性规格：${detail}。旧版本保持不变。`,
      );
    }
    return { platform, input };
  });

  const saved: PlatformVariant[] = [];
  for (const item of prepared) {
    saved.push(await saveGeneratedVariantWithSpecCheck(project.id, item.platform, item.input));
  }
  return { projectId: project.id, variants: saved.map(toGeneratedVariant) };
}

export async function regeneratePlatformVariant(
  options: AiCallOptions & { projectId: string; platform: PlatformId },
): Promise<GeneratedVariant> {
  const result = await generatePlatformVariants({
    ...options,
    platforms: [options.platform],
    mode: "regenerate",
  });
  return result.variants[0]!;
}

export type VariantPatch = Partial<{
  titleCandidates: string[];
  selectedTitleIndex: number;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
}>;

async function saveEditedVariant(
  projectId: string,
  platform: PlatformId,
  before: PlatformVariant,
  input: VariantInput,
): Promise<PlatformVariant> {
  await saveVariantWithSpecCheck(projectId, platform, input);
  const after = await getVariant(projectId, platform);
  if (!after) {
    throw new WorkbenchAiError("validation_error", "平台版本不存在");
  }
  try {
    await learnFromVariantEdit({
      projectId,
      platform,
      variantId: after.id,
      updatedAt: after.updatedAt,
      before,
      after,
    });
  } catch {
    // 编辑学习是增强能力，失败不影响保存。
  }
  return after;
}

function requireVariant(variant: PlatformVariant | null): PlatformVariant {
  if (!variant) {
    throw new WorkbenchAiError("validation_error", "平台版本不存在，请先初始化或生成");
  }
  return variant;
}

function toInput(variant: PlatformVariant): VariantInput {
  return {
    titleCandidates: variant.titleCandidates,
    selectedTitleIndex: variant.selectedTitleIndex,
    body: variant.body,
    tags: variant.tags,
    intro: variant.intro,
    coverText: variant.coverText,
  };
}

export async function updateVariantWithLearning(input: {
  projectId: string;
  platform: PlatformId;
  patch: VariantPatch;
}): Promise<GeneratedVariant> {
  const before = requireVariant(await getVariant(input.projectId, input.platform));
  const merged = {
    ...toInput(before),
    ...input.patch,
  };
  const parsed = variantInputSchema.safeParse(merged);
  if (!parsed.success) {
    const reason = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "字段"}：${issue.message}`)
      .join("；");
    throw new WorkbenchAiError("validation_error", `平台版本校验失败：${reason}`);
  }
  const after = await saveEditedVariant(input.projectId, input.platform, before, parsed.data);
  return toGeneratedVariant(after);
}

export async function selectVariantTitleWithLearning(input: {
  projectId: string;
  platform: PlatformId;
  selectedTitleIndex: number;
}): Promise<GeneratedVariant> {
  return updateVariantWithLearning({
    projectId: input.projectId,
    platform: input.platform,
    patch: { selectedTitleIndex: input.selectedTitleIndex },
  });
}
