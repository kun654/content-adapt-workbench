import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { automationSettings } from "@/lib/db/schema";
import { createPublishJob, listCalendarEntryPublishJobIds } from "@/lib/extension/jobs";
import { listCalendarEntries } from "./schedule";

export type AutomationSettings = {
  masterEnabled: boolean;
  autoPublishEnabled: boolean;
  precheckEnabled: boolean;
  backfillEnabled: boolean;
  updatedAt: Date | null;
};

export type AutomationSettingsInput = Partial<
  Pick<
    AutomationSettings,
    "masterEnabled" | "autoPublishEnabled" | "precheckEnabled" | "backfillEnabled"
  >
>;

const DEFAULT_SETTINGS: AutomationSettings = {
  masterEnabled: true,
  autoPublishEnabled: true,
  precheckEnabled: true,
  backfillEnabled: true,
  updatedAt: null,
};

const SETTINGS_ID = "default";

const settingsColumns = {
  masterEnabled: automationSettings.masterEnabled,
  autoPublishEnabled: automationSettings.autoPublishEnabled,
  precheckEnabled: automationSettings.precheckEnabled,
  backfillEnabled: automationSettings.backfillEnabled,
  updatedAt: automationSettings.updatedAt,
};

export async function getAutomationSettings(): Promise<AutomationSettings> {
  const db = await getDb();
  await db.insert(automationSettings).values({ id: SETTINGS_ID }).onConflictDoNothing();
  const [row] = await db
    .select(settingsColumns)
    .from(automationSettings)
    .where(eq(automationSettings.id, SETTINGS_ID))
    .limit(1);
  return row ? { ...row } : { ...DEFAULT_SETTINGS };
}

export async function updateAutomationSettings(
  input: AutomationSettingsInput,
  now = new Date(),
): Promise<AutomationSettings> {
  const current = await getAutomationSettings();
  const next = {
    masterEnabled: input.masterEnabled ?? current.masterEnabled,
    autoPublishEnabled: input.autoPublishEnabled ?? current.autoPublishEnabled,
    precheckEnabled: input.precheckEnabled ?? current.precheckEnabled,
    backfillEnabled: input.backfillEnabled ?? current.backfillEnabled,
    updatedAt: now,
  };
  const db = await getDb();
  await db
    .insert(automationSettings)
    .values({ id: SETTINGS_ID, ...next })
    .onConflictDoUpdate({
      target: automationSettings.id,
      set: {
        masterEnabled: next.masterEnabled,
        autoPublishEnabled: next.autoPublishEnabled,
        precheckEnabled: next.precheckEnabled,
        backfillEnabled: next.backfillEnabled,
        updatedAt: now,
      },
    });
  return next;
}

export type AutomationRunResult = {
  processed: number;
  queued: number;
  skipped: number;
};

/**
 * 自动化执行钩子：对到期且开启自动发布的排期按平台幂等创建浏览器扩展发布任务。
 * 只入队，不写本地发布回执；真实发布结果由扩展回报后写入。
 * 缺少平台内容、校验不通过、平台不支持自动发布或已有活跃任务时跳过。
 */
export async function runDueAutomation(
  now = new Date(),
): Promise<AutomationRunResult> {
  const settings = await getAutomationSettings();
  if (!settings.masterEnabled || !settings.autoPublishEnabled) {
    return { processed: 0, queued: 0, skipped: 0 };
  }
  const entries = await listCalendarEntries();
  const due = entries.filter(
    (entry) =>
      entry.autoPublish &&
      entry.receiptStatus !== "published" &&
      entry.scheduledAt.getTime() <= now.getTime(),
  );
  if (due.length === 0) {
    return { processed: 0, queued: 0, skipped: 0 };
  }
  const existing = await listCalendarEntryPublishJobIds(due.map((entry) => entry.id));
  let queued = 0;
  let skipped = 0;
  for (const entry of due) {
    if (existing.has(entry.id)) {
      continue;
    }
    try {
      await createPublishJob(
        {
          projectId: entry.projectId,
          platform: entry.platform,
          mode: "publish",
          source: "schedule",
          calendarEntryId: entry.id,
        },
        now,
      );
      queued += 1;
    } catch {
      skipped += 1;
    }
  }
  return { processed: due.length, queued, skipped };
}
