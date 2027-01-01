"use server";

import { revalidatePath } from "next/cache";
import {
  cancelPublishJob,
  completePublishJobManually,
  createPublishJob,
  retryPublishJob,
} from "@/lib/extension/jobs";
import { revokeExtensionDevice } from "@/lib/extension/devices";
import {
  ExtensionConflictError,
  ExtensionNotFoundError,
  ExtensionValidationError,
} from "@/lib/extension/types";

export type ExtensionActionState = {
  ok?: boolean;
  message?: string;
};

function revalidateExtensionPaths(projectId?: string): void {
  revalidatePath("/");
  revalidatePath("/workspace");
  revalidatePath("/calendar");
  revalidatePath("/settings/connections");
  revalidatePath("/settings/developer");
  if (projectId) {
    revalidatePath(`/projects/${projectId}`);
  }
}

function toState(error: unknown, fallback: string): ExtensionActionState {
  if (
    error instanceof ExtensionValidationError ||
    error instanceof ExtensionConflictError ||
    error instanceof ExtensionNotFoundError
  ) {
    return { ok: false, message: error.message };
  }
  return { ok: false, message: fallback };
}

export async function revokeExtensionDeviceAction(input: {
  id: string;
}): Promise<ExtensionActionState> {
  try {
    await revokeExtensionDevice(input.id);
    revalidateExtensionPaths();
    return { ok: true, message: "已撤销该扩展设备；扩展会停止自动连接，如需恢复请在扩展弹窗点击「重新连接」。" };
  } catch (error) {
    return toState(error, "撤销扩展设备失败，请稍后重试。");
  }
}

export async function createPublishJobAction(input: {
  projectId: string;
  platform: string;
  mode: string;
}): Promise<ExtensionActionState> {
  try {
    const job = await createPublishJob({
      projectId: input.projectId,
      platform: input.platform,
      mode: input.mode,
      source: "manual",
    });
    revalidateExtensionPaths(job.projectId);
    return {
      ok: true,
      message:
        job.mode === "fill"
          ? "已加入队列：扩展会填好内容并停在发布前，等待你确认。"
          : "已加入队列：扩展上线后会按任务自动发布。",
    };
  } catch (error) {
    return toState(error, "创建发布任务失败，请稍后重试。");
  }
}

export async function cancelPublishJobAction(input: {
  jobId: string;
}): Promise<ExtensionActionState> {
  try {
    const job = await cancelPublishJob(input.jobId);
    revalidateExtensionPaths(job.projectId);
    return { ok: true, message: "发布任务已取消。" };
  } catch (error) {
    return toState(error, "取消发布任务失败，请稍后重试。");
  }
}

export async function retryPublishJobAction(input: {
  jobId: string;
  confirmNotPublished?: boolean;
}): Promise<ExtensionActionState> {
  try {
    const job = await retryPublishJob(input.jobId, {
      confirmNotPublished: input.confirmNotPublished === true,
    });
    revalidateExtensionPaths(job.projectId);
    return { ok: true, message: "已重新加入发布队列。" };
  } catch (error) {
    return toState(error, "重试发布任务失败，请稍后重试。");
  }
}

export async function completePublishJobManuallyAction(input: {
  jobId: string;
  link?: string;
}): Promise<ExtensionActionState> {
  try {
    const job = await completePublishJobManually(input.jobId, { link: input.link });
    revalidateExtensionPaths(job.projectId);
    return { ok: true, message: "已标记为已发布并写入回执。" };
  } catch (error) {
    return toState(error, "标记发布失败，请稍后重试。");
  }
}
