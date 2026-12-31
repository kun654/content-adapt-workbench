import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { automationSettings } from "@/lib/db/schema";
import { checkVariant } from "@/lib/content/rules/service";
import { getVariant } from "@/lib/content/service";
import { updateProjectStatus } from "./inventory";
import { upsertPublishReceipt } from "./receipts";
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
  published: number;
  skipped: number;
};

/**
 * 自动化执行钩子：只处理本地排期与本地发布结果，不调用连接器、不驱动浏览器点击平台发布。
 * 开启发布前检查时先跑规则检查；缺少对应平台内容或存在硬上限超限的排期跳过。
 */
export async function runDueAutomation(
  now = new Date(),
): Promise<AutomationRunResult> {
  const settings = await getAutomationSettings();
  if (!settings.masterEnabled || !settings.autoPublishEnabled) {
    return { processed: 0, published: 0, skipped: 0 };
  }
  const entries = await listCalendarEntries();
  const due = entries.filter(
    (entry) =>
      entry.autoPublish &&
      entry.receiptStatus !== "published" &&
      entry.scheduledAt.getTime() <= now.getTime(),
  );
  let published = 0;
  let skipped = 0;
  const touchedProjects = new Set<string>();
  for (const entry of due) {
    const variant = await getVariant(entry.projectId, entry.platform).catch(() => null);
    if (!variant || (!variant.body.trim() && !variant.titleCandidates.some((item) => item.trim()))) {
      skipped += 1;
      continue;
    }
    if (settings.precheckEnabled) {
      try {
        const report = await checkVariant(entry.projectId, entry.platform);
        if (report.spec.hardCount > 0) {
          skipped += 1;
          continue;
        }
      } catch {
        skipped += 1;
        continue;
      }
    }
    await upsertPublishReceipt({
      projectId: entry.projectId,
      platform: entry.platform,
      status: "published",
      publishedAt: now.toISOString(),
      link: entry.receiptLink ?? "",
      source: "automation",
    });
    touchedProjects.add(entry.projectId);
    published += 1;
  }
  for (const projectId of touchedProjects) {
    await updateProjectStatus({ projectId, status: "published" }).catch(() => undefined);
  }
  return { processed: due.length, published, skipped };
}
