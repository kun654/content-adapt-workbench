import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db";
import { workbenchSettings } from "@/lib/db/schema";
import {
  computeNextSyncLabel,
  formatShanghaiTime,
  nextDailySyncAt,
  shanghaiParts,
  SYNC_TIMEZONE,
} from "./sync-label";
import {
  SETTINGS_SINGLETON_ID,
  SYNC_MODES,
  type AssistantPreferences,
  type ExportScope,
  type SyncMode,
  type SyncScope,
  type SyncSettings,
  type WorkbenchSettings,
} from "./types";

export const DEFAULT_SYNC_TIMES = ["09:00", "18:00"];

export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingsValidationError";
  }
}

export const DEFAULT_WORKBENCH_SETTINGS: WorkbenchSettings = {
  assistant: { showPoints: true, attachProject: true, confirmPublish: true },
  sync: {
    mode: "daily",
    times: [...DEFAULT_SYNC_TIMES],
    intervalHours: 4,
    scope: { content: true, followers: true, comments: false },
  },
  exportScope: { content: true, schedule: true, data: true, prefs: false },
  autoBackup: true,
  updatedAt: null,
};

type WorkbenchSettingsRow = typeof workbenchSettings.$inferSelect;

function toSettings(row: WorkbenchSettingsRow): WorkbenchSettings {
  return {
    assistant: {
      showPoints: row.assistantShowPoints,
      // 发布前确认始终开启，读取时也强制为 true。
      attachProject: row.assistantAttachProject,
      confirmPublish: true,
    },
    sync: {
      mode: row.syncMode,
      times: normalizeSyncTimes(row.syncTimesJson, { allowEmpty: true }) ?? [...DEFAULT_SYNC_TIMES],
      intervalHours: row.syncIntervalHours,
      scope: {
        content: row.syncScopeContent,
        followers: row.syncScopeFollowers,
        comments: row.syncScopeComments,
      },
    },
    exportScope: {
      content: row.exportContent,
      schedule: row.exportSchedule,
      data: row.exportData,
      prefs: row.exportPrefs,
    },
    autoBackup: row.autoBackup,
    updatedAt: row.updatedAt,
  };
}

function rowValuesFromSettings(settings: WorkbenchSettings, updatedAt: Date) {
  return {
    id: SETTINGS_SINGLETON_ID,
    assistantShowPoints: settings.assistant.showPoints,
    assistantAttachProject: settings.assistant.attachProject,
    assistantConfirmPublish: true,
    syncMode: settings.sync.mode,
    syncTimesJson: settings.sync.times,
    syncIntervalHours: settings.sync.intervalHours,
    syncScopeContent: settings.sync.scope.content,
    syncScopeFollowers: settings.sync.scope.followers,
    syncScopeComments: settings.sync.scope.comments,
    exportContent: settings.exportScope.content,
    exportSchedule: settings.exportScope.schedule,
    exportData: settings.exportScope.data,
    exportPrefs: settings.exportScope.prefs,
    autoBackup: settings.autoBackup,
    updatedAt,
  };
}

export function getWorkbenchSettings(db: Database): WorkbenchSettings {
  const row = db
    .select()
    .from(workbenchSettings)
    .where(eq(workbenchSettings.id, SETTINGS_SINGLETON_ID))
    .get();
  if (row) return toSettings(row);
  const now = new Date();
  db.insert(workbenchSettings)
    .values(rowValuesFromSettings(DEFAULT_WORKBENCH_SETTINGS, now))
    .onConflictDoNothing()
    .run();
  return { ...DEFAULT_WORKBENCH_SETTINGS, assistant: { ...DEFAULT_WORKBENCH_SETTINGS.assistant }, updatedAt: now };
}

function saveSettings(db: Database, next: WorkbenchSettings, now: Date): WorkbenchSettings {
  const updated: WorkbenchSettings = { ...next, updatedAt: now };
  const values = rowValuesFromSettings(updated, now);
  db.insert(workbenchSettings)
    .values(values)
    .onConflictDoUpdate({
      target: workbenchSettings.id,
      set: {
        assistantShowPoints: values.assistantShowPoints,
        assistantAttachProject: values.assistantAttachProject,
        assistantConfirmPublish: true,
        syncMode: values.syncMode,
        syncTimesJson: values.syncTimesJson,
        syncIntervalHours: values.syncIntervalHours,
        syncScopeContent: values.syncScopeContent,
        syncScopeFollowers: values.syncScopeFollowers,
        syncScopeComments: values.syncScopeComments,
        exportContent: values.exportContent,
        exportSchedule: values.exportSchedule,
        exportData: values.exportData,
        exportPrefs: values.exportPrefs,
        autoBackup: values.autoBackup,
        updatedAt: now,
      },
    })
    .run();
  return updated;
}

const HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizeSyncTimes(
  raw: unknown,
  options: { allowEmpty?: boolean } = {},
): string[] | null {
  if (!Array.isArray(raw)) return null;
  const times: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return null;
    const trimmed = item.trim();
    if (!HH_MM_PATTERN.test(trimmed)) return null;
    if (!times.includes(trimmed)) times.push(trimmed);
  }
  times.sort();
  if (times.length === 0 && !options.allowEmpty) return null;
  if (times.length > 12) return null;
  return times;
}

export function validateSyncInput(
  raw: unknown,
  current: SyncSettings = DEFAULT_WORKBENCH_SETTINGS.sync,
): SyncSettings {
  const base = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const mode = (base.mode ?? current.mode) as SyncMode;
  if (!SYNC_MODES.includes(mode)) {
    throw new SettingsValidationError("同步方式不合法，仅支持每天定时、间隔同步或仅手动。");
  }
  const timesRaw = base.times === undefined ? current.times : base.times;
  const times = normalizeSyncTimes(timesRaw);
  if (!times) {
    throw new SettingsValidationError("同步时间必须是 HH:MM 格式，去重后至少保留一个时间点（最多 12 个）。");
  }
  const intervalRaw = base.intervalHours === undefined ? current.intervalHours : base.intervalHours;
  const intervalHours = typeof intervalRaw === "number" ? intervalRaw : Number(intervalRaw);
  if (!Number.isInteger(intervalHours) || intervalHours < 1 || intervalHours > 24) {
    throw new SettingsValidationError("间隔同步小时数必须是 1 到 24 的整数。");
  }
  const scopeRaw = base.scope && typeof base.scope === "object" ? (base.scope as Record<string, unknown>) : {};
  const scope: SyncScope = {
    content: scopeRaw.content === undefined ? current.scope.content : Boolean(scopeRaw.content),
    followers: scopeRaw.followers === undefined ? current.scope.followers : Boolean(scopeRaw.followers),
    comments: scopeRaw.comments === undefined ? current.scope.comments : Boolean(scopeRaw.comments),
  };
  if (!scope.content && !scope.followers && !scope.comments) {
    throw new SettingsValidationError("同步内容至少选择一项（作品数据、粉丝数据或评论数据）。");
  }
  return { mode, times, intervalHours, scope };
}

export function updateSyncSettings(
  db: Database,
  input: unknown,
  options: { now?: Date } = {},
): WorkbenchSettings {
  const current = getWorkbenchSettings(db);
  const sync = validateSyncInput(input, current.sync);
  return saveSettings(db, { ...current, sync }, options.now ?? new Date());
}

export function validateAssistantInput(
  raw: unknown,
  current: AssistantPreferences = DEFAULT_WORKBENCH_SETTINGS.assistant,
): AssistantPreferences {
  const base = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    showPoints: base.showPoints === undefined ? current.showPoints : Boolean(base.showPoints),
    attachProject: base.attachProject === undefined ? current.attachProject : Boolean(base.attachProject),
    // 安全边界：发布前始终确认，不允许关闭。
    confirmPublish: true,
  };
}

export function updateAssistantPreferences(
  db: Database,
  input: unknown,
  options: { now?: Date } = {},
): WorkbenchSettings {
  const current = getWorkbenchSettings(db);
  const assistant = validateAssistantInput(input, current.assistant);
  return saveSettings(db, { ...current, assistant }, options.now ?? new Date());
}

export function validateExportScopeInput(
  raw: unknown,
  current: ExportScope = DEFAULT_WORKBENCH_SETTINGS.exportScope,
): ExportScope {
  const base = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    content: base.content === undefined ? current.content : Boolean(base.content),
    schedule: base.schedule === undefined ? current.schedule : Boolean(base.schedule),
    data: base.data === undefined ? current.data : Boolean(base.data),
    prefs: base.prefs === undefined ? current.prefs : Boolean(base.prefs),
  };
}

export function updateExportScope(
  db: Database,
  input: unknown,
  options: { now?: Date } = {},
): WorkbenchSettings {
  const current = getWorkbenchSettings(db);
  const exportScope = validateExportScopeInput(input, current.exportScope);
  return saveSettings(db, { ...current, exportScope }, options.now ?? new Date());
}

export function setAutoBackup(db: Database, enabled: boolean, options: { now?: Date } = {}): WorkbenchSettings {
  const current = getWorkbenchSettings(db);
  return saveSettings(db, { ...current, autoBackup: enabled }, options.now ?? new Date());
}

export { computeNextSyncLabel, formatShanghaiTime, nextDailySyncAt, shanghaiParts, SYNC_TIMEZONE };

export const syncInputSchema = z
  .object({
    mode: z.enum(SYNC_MODES).optional(),
    times: z.array(z.string()).optional(),
    intervalHours: z.number().int().min(1).max(24).optional(),
    scope: z
      .object({
        content: z.boolean().optional(),
        followers: z.boolean().optional(),
        comments: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

export const assistantInputSchema = z
  .object({
    showPoints: z.boolean().optional(),
    attachProject: z.boolean().optional(),
    confirmPublish: z.boolean().optional(),
  })
  .strict();

export const exportScopeInputSchema = z
  .object({
    content: z.boolean().optional(),
    schedule: z.boolean().optional(),
    data: z.boolean().optional(),
    prefs: z.boolean().optional(),
  })
  .strict();
