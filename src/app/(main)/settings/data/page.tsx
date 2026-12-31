import type { Metadata } from "next";
import Link from "next/link";
import { CsvBatchList } from "@/components/data/csv-batch-list";
import { CsvImportPanel } from "@/components/data/csv-import-panel";
import {
  AutoBackupPanel,
  ClearAllDangerPanel,
  ExportScopePanel,
} from "@/components/data/data-management-panel";
import { DemoDataButton } from "@/components/data/demo-data-button";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { fetchConnectorStatus } from "@/lib/connector/client";
import { getPlatformConfig } from "@/lib/content/platforms";
import { getDb } from "@/lib/db";
import { getWorkbenchSettings } from "@/lib/settings/workbench-settings";
import { formatDateTime } from "@/lib/shared/format";
import { listCsvBatches } from "@/lib/traffic/service";

export const metadata: Metadata = {
  title: "数据与导入 · 创作工作台",
};

export default async function DataSettingsPage() {
  const [statusResult, csvBatches, db] = await Promise.all([
    fetchConnectorStatus(),
    listCsvBatches(),
    getDb(),
  ]);
  const settings = getWorkbenchSettings(db);
  const connectorReachable = statusResult.reachable;

  const batchViews = csvBatches.map((batch) => ({
    id: batch.id,
    platformName: getPlatformConfig(batch.platform)?.name ?? batch.platform,
    recordCount: batch.recordCount,
    importedAtLabel: formatDateTime(batch.importedAt),
  }));

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="数据与导入"
        description="备份、导入或清理本地工作区数据。"
      />

      {!connectorReachable ? (
        <p
          role="status"
          data-testid="data-connector-offline"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
        >
          <span>尚未连接平台，已保存的数据仍会展示；可先使用 CSV 导入或演示数据。</span>
          <Link
            href="/settings/connections"
            className="shrink-0 rounded-[3px] border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-[var(--color-fill-2)]"
          >
            去连接
          </Link>
        </p>
      ) : null}

      <SettingsSection title="导出">
        <ExportScopePanel initialScope={settings.exportScope} />
      </SettingsSection>

      <SettingsSection
        title="导入 CSV"
        description="上传 .csv 文件后预览并匹配列，校验日期、平台与数值；重复导入同一作品同一天的数据会被更新而不是重复累加。"
      >
        <CsvImportPanel />
        <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
          <h4 className="text-[13px] font-semibold">演示数据</h4>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            用于在尚未连接真实平台时体验数据页与周报：生成四个平台近 7 天的示例记录，重复加载会替换原有演示数据，不影响真实同步与 CSV 导入的数据。
          </p>
          <DemoDataButton />
        </div>
      </SettingsSection>

      <SettingsSection
        title="CSV 导入批次"
        description="按平台记录每次导入的条数与时间；清除批次只删除该批次导入的记录，不影响其他批次。"
      >
        <CsvBatchList batches={batchViews} />
      </SettingsSection>

      <SettingsSection title="自动备份">
        <AutoBackupPanel initialEnabled={settings.autoBackup} />
      </SettingsSection>

      <SettingsSection title="危险操作">
        <ClearAllDangerPanel />
      </SettingsSection>
    </div>
  );
}
