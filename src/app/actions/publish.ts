"use server";

import { revalidatePath } from "next/cache";
import { fieldText } from "@/lib/shared/forms";
import { updateProjectStatus } from "@/lib/publish/inventory";
import { markPlatformPublished, upsertPublishReceipt } from "@/lib/publish/receipts";
import {
  createCalendarEntry,
  deleteCalendarEntry,
  updateCalendarEntry,
} from "@/lib/publish/schedule";
import {
  PublishNotFoundError,
  PublishValidationError,
  type PublishFieldErrors,
} from "@/lib/publish/types";

export type PublishFormState = {
  errors?: PublishFieldErrors;
  message?: string;
  saved?: boolean;
};

function revalidatePublishPaths(projectId?: string): void {
  revalidatePath("/workspace");
  revalidatePath("/calendar");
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
  try {
    const entry = await createCalendarEntry({
      projectId: fieldText(formData, "projectId"),
      platform: fieldText(formData, "platform"),
      scheduledAt: fieldText(formData, "scheduledAt"),
    });
    revalidatePublishPaths(entry.projectId);
    return { saved: true, message: "已加入发布日历。" };
  } catch (error) {
    return toErrorState(error, "排期保存失败，请稍后重试。");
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
    return { saved: true, message: "回执已保存。" };
  } catch (error) {
    return toErrorState(error, "回执保存失败，请稍后重试。");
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
