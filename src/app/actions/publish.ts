"use server";

import { revalidatePath } from "next/cache";
import { fieldText } from "@/lib/shared/forms";
import {
  resetPublishChecklist,
  setPublishChecklistItem,
} from "@/lib/publish/assist";
import { updateProjectStatus } from "@/lib/publish/inventory";
import {
  detectPublishReceiptForVariant,
  prefillVariantForPublish,
  type PublishPrefillOutcome,
} from "@/lib/publish/prefill";
import { markPlatformPublished, upsertPublishReceipt } from "@/lib/publish/receipts";
import {
  createCalendarEntries,
  createCalendarEntry,
  deleteCalendarEntry,
  updateCalendarEntry,
} from "@/lib/publish/schedule";
import {
  updateAutomationSettings,
  type AutomationSettings,
  type AutomationSettingsInput,
} from "@/lib/publish/automation";
import {
  MissingVariantContentError,
  publishProjectImmediately,
} from "@/lib/publish/immediate";
import {
  PublishNotFoundError,
  PublishValidationError,
  type PublishFieldErrors,
} from "@/lib/publish/types";
import type { ConnectorReceiptDetectionOutcome } from "@/lib/connector/types";

export type PublishAssistActionState = {
  ok?: boolean;
  message?: string;
  prefill?: PublishPrefillOutcome;
  detection?: ConnectorReceiptDetectionOutcome;
};

export type ChecklistActionState = {
  ok?: boolean;
  message?: string;
};

export type PublishFormState = {
  errors?: PublishFieldErrors;
  message?: string;
  saved?: boolean;
};

function revalidatePublishPaths(projectId?: string): void {
  revalidatePath("/");
  revalidatePath("/workspace");
  revalidatePath("/calendar");
  revalidatePath("/reports");
  if (projectId) {
    revalidatePath(`/projects/${projectId}`);
  }
}

function toErrorState(error: unknown, fallback: string): PublishFormState {
  if (error instanceof PublishValidationError) {
    return { errors: error.fieldErrors };
  }
  if (error instanceof PublishNotFoundError) {
    return { message: error.message };
  }
  return { message: fallback };
}

export async function createCalendarEntryAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState> {
  const projectId = fieldText(formData, "projectId");
  const autoPublish = ["true", "on", "1"].includes(fieldText(formData, "autoPublish"));
  const platforms = formData
    .getAll("platforms")
    .filter((value): value is string => typeof value === "string" && value.trim() !== "");
  try {
    if (platforms.length > 0) {
      const entries = await createCalendarEntries({
        projectId,
        platforms,
        scheduledAt: fieldText(formData, "scheduledAt"),
        autoPublish,
      });
      revalidatePublishPaths(entries[0]?.projectId ?? projectId);
      return { saved: true, message: "已加入发布日历。" };
    }
    const entry = await createCalendarEntry({
      projectId,
      platform: fieldText(formData, "platform"),
      scheduledAt: fieldText(formData, "scheduledAt"),
      autoPublish,
    });
    revalidatePublishPaths(entry.projectId);
    return { saved: true, message: "已加入发布日历。" };
  } catch (error) {
    return toErrorState(error, "排期保存失败，请稍后重试。");
  }
}

export async function saveAutomationSettingsAction(
  _previousState: { ok?: boolean; message?: string } | undefined,
  formData: FormData,
): Promise<{ ok?: boolean; message?: string; settings?: AutomationSettings }> {
  const field = fieldText(formData, "field");
  const enabled = fieldText(formData, "enabled") === "true";
  const patch: AutomationSettingsInput = {};
  if (field === "master") patch.masterEnabled = enabled;
  else if (field === "autoPublish") patch.autoPublishEnabled = enabled;
  else if (field === "precheck") patch.precheckEnabled = enabled;
  else if (field === "backfill") patch.backfillEnabled = enabled;
  else return { ok: false, message: "自动化选项无效。" };
  try {
    const settings = await updateAutomationSettings(patch);
    revalidatePublishPaths();
    return { ok: true, settings };
  } catch {
    return { ok: false, message: "自动化配置保存失败，请稍后重试。" };
  }
}

export async function runAutomationNowAction(): Promise<{
  ok: boolean;
  queued?: number;
  skipped?: number;
  message?: string;
}> {
  try {
    const { runDueAutomation } = await import("@/lib/publish/automation");
    const result = await runDueAutomation();
    revalidatePublishPaths();
    return { ok: true, queued: result.queued, skipped: result.skipped };
  } catch {
    return { ok: false, message: "自动化执行失败，请稍后重试。" };
  }
}

export async function publishProjectNowAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState & { projectId?: string }> {
  const projectId = fieldText(formData, "projectId");
  const platforms = formData
    .getAll("platforms")
    .filter((value): value is string => typeof value === "string" && value.trim() !== "");
  try {
    const result = await publishProjectImmediately({ projectId, platforms });
    revalidatePublishPaths(result.projectId);
    return { saved: true, message: "已加入浏览器扩展发布队列，等待扩展执行。", projectId: result.projectId };
  } catch (error) {
    if (error instanceof MissingVariantContentError) {
      return { errors: { platforms: "所选平台还有未生成的内容，请先补齐后再发布。" } };
    }
    return toErrorState(error, "发布失败，请稍后重试。");
  }
}

export async function updateCalendarEntryAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState> {
  try {
    const entry = await updateCalendarEntry({
      id: fieldText(formData, "id"),
      scheduledAt: fieldText(formData, "scheduledAt"),
    });
    revalidatePublishPaths(entry.projectId);
    return { saved: true, message: "排期已更新。" };
  } catch (error) {
    return toErrorState(error, "排期更新失败，请稍后重试。");
  }
}

export async function deleteCalendarEntryAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState> {
  try {
    const entry = await deleteCalendarEntry(fieldText(formData, "id"));
    revalidatePublishPaths(entry.projectId);
    return { saved: true, message: "排期已删除。" };
  } catch (error) {
    return toErrorState(error, "排期删除失败，请稍后重试。");
  }
}

export async function saveReceiptAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState> {
  try {
    const receipt = await upsertPublishReceipt({
      projectId: fieldText(formData, "projectId"),
      platform: fieldText(formData, "platform"),
      status: fieldText(formData, "status"),
      publishedAt: fieldText(formData, "publishedAt"),
      link: fieldText(formData, "link"),
    });
    revalidatePublishPaths(receipt.projectId);
    return { saved: true, message: "发布结果已保存。" };
  } catch (error) {
    return toErrorState(error, "发布结果保存失败，请稍后重试。");
  }
}

export async function markPublishedAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState> {
  try {
    const receipt = await markPlatformPublished(
      fieldText(formData, "projectId"),
      fieldText(formData, "platform"),
    );
    revalidatePublishPaths(receipt.projectId);
    return { saved: true, message: "已标记为已发布。" };
  } catch (error) {
    return toErrorState(error, "标记失败，请稍后重试。");
  }
}

export async function updateProjectStatusAction(
  _previousState: PublishFormState | undefined,
  formData: FormData,
): Promise<PublishFormState> {
  try {
    const project = await updateProjectStatus({
      projectId: fieldText(formData, "projectId"),
      status: fieldText(formData, "status"),
    });
    revalidatePublishPaths(project.id);
    return { saved: true, message: "项目状态已更新。" };
  } catch (error) {
    return toErrorState(error, "项目状态更新失败，请稍后重试。");
  }
}

export async function toggleChecklistItemAction(
  _previousState: ChecklistActionState | undefined,
  formData: FormData,
): Promise<ChecklistActionState> {
  try {
    const projectId = fieldText(formData, "projectId");
    const platform = fieldText(formData, "platform");
    const itemKey = fieldText(formData, "itemKey");
    const checked = formData.getAll("checked").some((value) => value === "true");
    await setPublishChecklistItem({ projectId, platform, itemKey, checked });
    revalidatePublishPaths(projectId);
    return { ok: true };
  } catch (error) {
    if (error instanceof PublishValidationError) {
      return {
        ok: false,
        message: Object.values(error.fieldErrors).filter(Boolean).join("；") || "核对项更新失败。",
      };
    }
    if (error instanceof PublishNotFoundError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "核对项更新失败，请稍后重试。" };
  }
}

export async function resetChecklistAction(
  _previousState: ChecklistActionState | undefined,
  formData: FormData,
): Promise<ChecklistActionState> {
  try {
    const projectId = fieldText(formData, "projectId");
    const platform = fieldText(formData, "platform");
    await resetPublishChecklist(projectId, platform);
    revalidatePublishPaths(projectId);
    return { ok: true, message: "核对清单已重置。" };
  } catch (error) {
    if (error instanceof PublishValidationError) {
      return {
        ok: false,
        message: Object.values(error.fieldErrors).filter(Boolean).join("；") || "核对清单重置失败。",
      };
    }
    return { ok: false, message: "核对清单重置失败，请稍后重试。" };
  }
}

export async function prefillPublishAction(
  _previousState: PublishAssistActionState | undefined,
  formData: FormData,
): Promise<PublishAssistActionState> {
  const projectId = fieldText(formData, "projectId");
  const platform = fieldText(formData, "platform");
  try {
    const prefill = await prefillVariantForPublish(projectId, platform);
    revalidatePublishPaths(projectId);
    return { ok: prefill.ok, message: prefill.message, prefill };
  } catch {
    return {
      ok: false,
      message: "预填请求失败，请稍后重试或使用发布辅助 A 手动复制发布。",
    };
  }
}

export async function detectReceiptAction(
  _previousState: PublishAssistActionState | undefined,
  formData: FormData,
): Promise<PublishAssistActionState> {
  const projectId = fieldText(formData, "projectId");
  const platform = fieldText(formData, "platform");
  try {
    const detection = await detectPublishReceiptForVariant(projectId, platform);
    revalidatePublishPaths(projectId);
    return { ok: detection.ok, message: detection.message, detection };
  } catch {
    return {
      ok: false,
      message: "检测发布结果失败，请稍后重试或手动填写发布结果。",
    };
  }
}
