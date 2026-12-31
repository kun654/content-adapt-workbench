"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { saveModelSettings } from "@/lib/settings/model-settings";
import {
  setAutoBackup,
  SettingsValidationError,
  updateAssistantPreferences,
  updateExportScope,
  updateSyncSettings,
} from "@/lib/settings/workbench-settings";
import type { SyncSettings } from "@/lib/settings/types";

export type SettingsActionState = {
  ok: boolean;
  message: string;
  sync?: SyncSettings;
  assistant?: {
    showPoints: boolean;
    attachProject: boolean;
    confirmPublish: boolean;
  };
  exportScope?: {
    content: boolean;
    schedule: boolean;
    data: boolean;
    prefs: boolean;
  };
  autoBackup?: boolean;
};

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof SettingsValidationError) return error.message;
  return fallback;
}

function revalidateSettings(): void {
  revalidatePath("/settings", "layout");
}

export async function saveModelSettingsAction(
  _previousState: SettingsActionState | undefined,
  formData: FormData,
): Promise<SettingsActionState> {
  const db = await getDb();
  try {
    const saved = saveModelSettings(db, {
      provider: formData.get("provider"),
      modelName: formData.get("modelName"),
      baseUrl: formData.get("baseUrl"),
      apiKey: formData.get("apiKey"),
    });
    revalidateSettings();
    return {
      ok: true,
      message: `模型配置已保存：${saved.providerLabel}${saved.modelName ? ` · ${saved.modelName}` : ""}。API Key 只保存在服务端，不会回显。`,
    };
  } catch (error) {
    return { ok: false, message: messageOf(error, "模型配置保存失败，请稍后重试。") };
  }
}

export async function updateSyncSettingsAction(input: unknown): Promise<SettingsActionState> {
  const db = await getDb();
  try {
    const settings = updateSyncSettings(db, input);
    revalidateSettings();
    return { ok: true, message: "同步时间设置已保存。", sync: settings.sync };
  } catch (error) {
    return { ok: false, message: messageOf(error, "保存同步设置失败，请稍后重试。") };
  }
}

export async function updateAssistantPreferencesAction(input: unknown): Promise<SettingsActionState> {
  const db = await getDb();
  try {
    const settings = updateAssistantPreferences(db, input);
    revalidateSettings();
    return {
      ok: true,
      message: "助手偏好已保存。",
      assistant: settings.assistant,
    };
  } catch (error) {
    return { ok: false, message: messageOf(error, "保存助手偏好失败，请稍后重试。") };
  }
}

export async function updateExportScopeAction(input: unknown): Promise<SettingsActionState> {
  const db = await getDb();
  try {
    const settings = updateExportScope(db, input);
    revalidateSettings();
    return {
      ok: true,
      message: "导出范围已保存。",
      exportScope: settings.exportScope,
    };
  } catch (error) {
    return { ok: false, message: messageOf(error, "保存导出范围失败，请稍后重试。") };
  }
}

export async function setAutoBackupAction(enabled: boolean): Promise<SettingsActionState> {
  const db = await getDb();
  try {
    const settings = setAutoBackup(db, Boolean(enabled));
    revalidateSettings();
    return {
      ok: true,
      message: settings.autoBackup ? "已开启每天自动备份（记录到本地设置）。" : "已关闭每天自动备份。",
      autoBackup: settings.autoBackup,
    };
  } catch (error) {
    return { ok: false, message: messageOf(error, "保存自动备份设置失败，请稍后重试。") };
  }
}

