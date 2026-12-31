"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAsset, moveAsset, uploadAsset, AssetNotFoundError } from "@/lib/assets/service";
import { AssetValidationError } from "@/lib/assets/validation";
import {
  ContentNotFoundError,
  ContentValidationError,
  getVariant,
  initializeVariant,
  listVariants,
  type PlatformVariant,
} from "@/lib/content/service";
import {
  checkVariant,
  checkVariantCompliance,
  ContentHardLimitError,
  saveVariantWithSpecCheck,
} from "@/lib/content/rules/service";
import {
  initVariantSchema,
  parseTags,
  toVariantFieldErrors,
  variantInputSchema,
  type VariantFieldErrors,
} from "@/lib/content/validation";
import { learnFromVariantEdit } from "@/lib/memory/edit-learning";
import { projectIdSchema } from "@/lib/projects/validation";
import {
  generatePlatformVariants,
  regeneratePlatformVariant,
  suggestCompliance,
  toWorkbenchAiErrorMessage,
  WorkbenchAiError,
} from "@/lib/workbench-ai";
import { PLATFORM_IDS, isPlatformId } from "@/lib/content/platforms";
import { AiError, ModelConfigError } from "@/lib/ai";
import { fieldText } from "@/lib/shared/forms";

export type InitVariantState = {
  message?: string;
};

export type SaveVariantState = {
  errors?: VariantFieldErrors;
  message?: string;
  saved?: boolean;
};

export type UploadAssetState = {
  error?: string;
  success?: string;
};

export type RecheckVariantState = {
  message?: string;
  error?: string;
  checkedAt?: string;
};

export type SerializedVariant = {
  platform: string;
  title: string;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
};

export type GenerateSelectedState = {
  ok?: boolean;
  message?: string;
  variants?: SerializedVariant[];
  generatedPlatforms?: string[];
};

export type SaveVariantEditorState = {
  ok?: boolean;
  message?: string;
  variant?: SerializedVariant;
};

function serializeVariant(variant: PlatformVariant): SerializedVariant {
  return {
    platform: variant.platform,
    title: variant.titleCandidates[variant.selectedTitleIndex] ?? variant.titleCandidates[0] ?? "",
    body: variant.body,
    tags: variant.tags,
    intro: variant.intro,
    coverText: variant.coverText,
  };
}

function revalidateProject(projectId: string): void {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/projects/${projectId}/variants`);
  revalidatePath(`/projects/${projectId}/publish-pack`);
}

export async function initializeVariantAction(
  _previousState: InitVariantState | undefined,
  formData: FormData,
): Promise<InitVariantState> {
  const parsed = initVariantSchema.safeParse({
    projectId: fieldText(formData, "projectId"),
    platform: fieldText(formData, "platform"),
    mode: fieldText(formData, "mode"),
  });
  if (!parsed.success) {
    return { message: "初始化失败：参数无效。" };
  }

  try {
    await initializeVariant(parsed.data);
  } catch (error) {
    if (error instanceof ContentNotFoundError) {
      return { message: error.message };
    }
    if (error instanceof ContentValidationError) {
      return { message: "初始化失败：参数无效。" };
    }
    return { message: "初始化失败，请稍后重试。" };
  }

  revalidateProject(parsed.data.projectId);
  redirect(`/projects/${parsed.data.projectId}/variants?platform=${parsed.data.platform}`);
}

export async function saveVariantAction(
  _previousState: SaveVariantState | undefined,
  formData: FormData,
): Promise<SaveVariantState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { message: "项目 ID 无效。" };
  }

  const rawSelectedIndex = fieldText(formData, "selectedTitleIndex");
  const selectedNumber = rawSelectedIndex.trim() === "" ? -1 : Number(rawSelectedIndex);
  const selectedTitleIndex = Number.isInteger(selectedNumber) ? selectedNumber : -1;

  const parsed = variantInputSchema.safeParse({
    titleCandidates: [0, 1, 2].map((index) => fieldText(formData, `title${index}`)),
    selectedTitleIndex,
    body: fieldText(formData, "body"),
    tags: parseTags(fieldText(formData, "tags")),
    intro: fieldText(formData, "intro"),
    coverText: fieldText(formData, "coverText"),
  });
  if (!parsed.success) {
    return { errors: toVariantFieldErrors(parsed.error) };
  }

  const platform = fieldText(formData, "platform");
  let before = null;
  try {
    before = await getVariant(projectId, platform);
  } catch {
    before = null;
  }
  try {
    await saveVariantWithSpecCheck(projectId, platform, parsed.data);
  } catch (error) {
    if (error instanceof ContentHardLimitError) {
      return { message: error.message };
    }
    if (error instanceof ContentValidationError) {
      return { errors: error.fieldErrors as VariantFieldErrors };
    }
    if (error instanceof ContentNotFoundError) {
      return { message: error.message };
    }
    return { message: "保存失败，请稍后重试。" };
  }

  if (before) {
    try {
      const after = await getVariant(projectId, platform);
      if (after) {
        await learnFromVariantEdit({
          projectId,
          platform,
          variantId: after.id,
          updatedAt: after.updatedAt,
          before,
          after,
        });
      }
    } catch {
      // 编辑学习是读后编排增强，失败不影响平台版本保存。
    }
  }

  revalidateProject(projectId);
  return { saved: true, message: "各平台内容已保存。" };
}

export async function recheckVariantAction(
  _previousState: RecheckVariantState | undefined,
  formData: FormData,
): Promise<RecheckVariantState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { error: "项目 ID 无效。" };
  }
  const platform = fieldText(formData, "platform");
  try {
    await checkVariant(projectId, platform);
  } catch (error) {
    if (error instanceof ContentNotFoundError) {
      return { error: error.message };
    }
    if (error instanceof ContentValidationError) {
      return { error: "不支持的平台。" };
    }
    return { error: "检查失败，请稍后重试。" };
  }
  revalidateProject(projectId);
  return { message: "已重新检查", checkedAt: new Date().toISOString() };
}

function safeAiErrorMessage(error: unknown): string {
  if (error instanceof WorkbenchAiError) {
    return error.message;
  }
  if (error instanceof AiError || error instanceof ModelConfigError) {
    return toWorkbenchAiErrorMessage(error);
  }
  if (error instanceof ContentValidationError) {
    return `生成结果校验失败：${error.message}`;
  }
  if (error instanceof ContentNotFoundError) {
    return error.message;
  }
  return "AI 操作失败，请稍后重试。";
}

export type AiVariantActionState = {
  ok?: boolean;
  message?: string;
};

export async function generateVariantsAction(
  _previousState: AiVariantActionState | undefined,
  formData: FormData,
): Promise<AiVariantActionState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { ok: false, message: "项目 ID 无效。" };
  }
  const platform = fieldText(formData, "platform");
  const mode = fieldText(formData, "mode");
  const targetPlatform = isPlatformId(platform) ? platform : null;
  if (mode === "platform" && !targetPlatform) {
    return { ok: false, message: "不支持的平台。" };
  }
  try {
    if (mode === "platform" && targetPlatform) {
      const variant = await regeneratePlatformVariant({
        projectId,
        platform: targetPlatform,
      });
      revalidateProject(projectId);
      return {
        ok: true,
        message: `已重新生成${variant.platformName}版本（批次 ${variant.batch}）。`,
      };
    }
    const result = await generatePlatformVariants({
      projectId,
      platforms: [...PLATFORM_IDS],
    });
    revalidateProject(projectId);
    return {
      ok: true,
      message: `已生成 ${result.variants.length} 个平台内容。`,
    };
  } catch (error) {
    return { ok: false, message: safeAiErrorMessage(error) };
  }
}

export async function generateSelectedVariantsAction(
  _previousState: GenerateSelectedState | undefined,
  formData: FormData,
): Promise<GenerateSelectedState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { ok: false, message: "项目 ID 无效。" };
  }
  const selected = formData
    .getAll("platforms")
    .filter((value): value is string => typeof value === "string" && value.trim() !== "");
  if (selected.length === 0) {
    return { ok: false, message: "请至少选择一个发布平台。" };
  }
  const generated: string[] = [];
  try {
    for (const platform of selected) {
      if (!isPlatformId(platform)) {
        return { ok: false, message: "不支持的平台。" };
      }
      const existing = await getVariant(projectId, platform);
      if (!existing) {
        await initializeVariant({ projectId, platform, mode: "master" });
        generated.push(platform);
      }
    }
    const variants = await listVariants(projectId);
    revalidateProject(projectId);
    return {
      ok: true,
      message:
        generated.length > 0
          ? `已为 ${generated.length} 个平台生成基础内容，可逐个修改。`
          : "所选平台均已有内容，可直接编辑；如需重写可在 AI 区域重新生成。",
      variants: variants.map(serializeVariant),
      generatedPlatforms: generated,
    };
  } catch (error) {
    if (error instanceof ContentNotFoundError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "生成失败，请稍后重试。" };
  }
}

export async function saveVariantEditorAction(
  _previousState: SaveVariantEditorState | undefined,
  formData: FormData,
): Promise<SaveVariantEditorState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { ok: false, message: "项目 ID 无效。" };
  }
  const platform = fieldText(formData, "platform");
  if (!isPlatformId(platform)) {
    return { ok: false, message: "不支持的平台。" };
  }
  const existing = await getVariant(projectId, platform).catch(() => null);
  if (!existing) {
    return { ok: false, message: "各平台内容不存在，请先生成。" };
  }
  const title = fieldText(formData, "title");
  const body = fieldText(formData, "body");
  const tags = parseTags(fieldText(formData, "tags"));
  const coverText = fieldText(formData, "coverText");
  const introField = formData.get("intro");
  const intro = typeof introField === "string" ? introField : existing.intro;
  const safeTitle = title.trim() ? title : (existing.titleCandidates[0] ?? "");
  const titleCandidates = [
    safeTitle,
    existing.titleCandidates[1]?.trim() ? existing.titleCandidates[1] : safeTitle,
    existing.titleCandidates[2]?.trim() ? existing.titleCandidates[2] : safeTitle,
  ];
  try {
    await saveVariantWithSpecCheck(projectId, platform, {
      titleCandidates,
      selectedTitleIndex: 0,
      body,
      tags,
      intro,
      coverText,
    });
    const saved = await getVariant(projectId, platform);
    revalidateProject(projectId);
    return {
      ok: true,
      message: "各平台内容已保存。",
      variant: saved ? serializeVariant(saved) : undefined,
    };
  } catch (error) {
    if (error instanceof ContentHardLimitError) {
      return { ok: false, message: error.message };
    }
    if (error instanceof ContentValidationError) {
      const messages = Object.values(error.fieldErrors as Record<string, unknown>)
        .flatMap((value) => (Array.isArray(value) ? value : [value]))
        .filter((value): value is string => typeof value === "string" && value.length > 0);
      return { ok: false, message: messages[0] ?? "内容校验失败。" };
    }
    if (error instanceof ContentNotFoundError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "保存失败，请稍后重试。" };
  }
}

export type AiComplianceActionState = {
  ok?: boolean;
  status?: "ok" | "fallback";
  suggestions?: Array<{
    field: string;
    riskLevel: string;
    issue: string;
    suggestion: string;
  }>;
  disclaimer?: string;
  message?: string;
};

export async function aiComplianceAction(
  _previousState: AiComplianceActionState | undefined,
  formData: FormData,
): Promise<AiComplianceActionState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { ok: false, message: "项目 ID 无效。" };
  }
  const platform = fieldText(formData, "platform");
  if (!isPlatformId(platform)) {
    return { ok: false, message: "不支持的平台。" };
  }
  try {
    const report = await checkVariantCompliance(projectId, platform);
    const ai = await suggestCompliance({ projectId, platform, report });
    if (ai.status === "fallback") {
      return {
        ok: true,
        status: "fallback",
        suggestions: [],
        disclaimer: ai.disclaimer,
        message: ai.error,
      };
    }
    return {
      ok: true,
      status: "ok",
      suggestions: ai.suggestions,
      disclaimer: ai.disclaimer,
    };
  } catch (error) {
    if (error instanceof ContentNotFoundError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "AI 合规建议生成失败，请稍后重试。" };
  }
}

export async function uploadAssetAction(
  _previousState: UploadAssetState | undefined,
  formData: FormData,
): Promise<UploadAssetState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { error: "项目 ID 无效。" };
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "请选择要上传的图片文件。" };
  }

  let filename = file.name;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const asset = await uploadAsset(projectId, {
      filename: file.name,
      mimeType: file.type,
      bytes,
    });
    filename = asset.filename;
  } catch (error) {
    if (error instanceof AssetValidationError) {
      return { error: error.message };
    }
    if (error instanceof AssetNotFoundError) {
      return { error: "项目不存在。" };
    }
    return { error: "上传失败，请稍后重试。" };
  }

  revalidateProject(projectId);
  return { success: `已上传 ${filename}` };
}

export async function moveAssetAction(formData: FormData): Promise<void> {
  const projectId = fieldText(formData, "projectId");
  const assetId = fieldText(formData, "assetId");
  const direction = fieldText(formData, "direction");
  if (
    !projectIdSchema.safeParse(projectId).success ||
    !projectIdSchema.safeParse(assetId).success ||
    (direction !== "up" && direction !== "down")
  ) {
    return;
  }
  try {
    await moveAsset(projectId, assetId, direction);
  } catch (error) {
    if (!(error instanceof AssetNotFoundError)) {
      throw error;
    }
  }
  revalidateProject(projectId);
}

export async function deleteAssetAction(formData: FormData): Promise<void> {
  const projectId = fieldText(formData, "projectId");
  const assetId = fieldText(formData, "assetId");
  if (
    !projectIdSchema.safeParse(projectId).success ||
    !projectIdSchema.safeParse(assetId).success
  ) {
    return;
  }
  try {
    await deleteAsset(projectId, assetId);
  } catch (error) {
    if (!(error instanceof AssetNotFoundError)) {
      throw error;
    }
  }
  revalidateProject(projectId);
}
