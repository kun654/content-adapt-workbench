"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAsset, moveAsset, uploadAsset, AssetNotFoundError } from "@/lib/assets/service";
import { AssetValidationError } from "@/lib/assets/validation";
import {
  ContentNotFoundError,
  ContentValidationError,
  initializeVariant,
} from "@/lib/content/service";
import {
  checkVariant,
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
import { projectIdSchema } from "@/lib/projects/validation";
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

  try {
    await saveVariantWithSpecCheck(projectId, fieldText(formData, "platform"), parsed.data);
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

  revalidateProject(projectId);
  return { saved: true, message: "平台版本已保存。" };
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
