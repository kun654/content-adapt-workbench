import type { Metadata } from "next";
import Link from "next/link";
import { CsvBatchList } from "@/components/data/csv-batch-list";
import { CsvImportPanel } from "@/components/data/csv-import-panel";
import { DataManagementPanel } from "@/components/data/data-management-panel";
import { DemoDataButton } from "@/components/data/demo-data-button";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { fetchConnectorStatus } from "@/lib/connector/client";
import { getPlatformConfig } from "@/lib/content/platforms";
import { formatDateTime } from "@/lib/shared/format";
import { listCsvBatches } from "@/lib/traffic/service";

export const metadata: Metadata = {
  title: "数据导入导出 · 创作工作台",
};

export default async function DataSettingsPage() {
  const [statusResult, csvBatches] = await Promise.all([
    fetchConnectorStatus(),
    listCsvBatches(),
  ]);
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
        title="数据导入导出"
        description="导入流量数据、加载演示数据，或导出与清空工作台本地数据。"
      />

      {!connectorReachable ? (
        <p
          role="status"
          data-testid="data-connector-offline"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
        >
          <span>尚未连接平台，已保存的数据仍会展示；可先使用 CSV 导入或演示数据。</span>
          <Link
            href="/settings/connections"
            className="shrink-0 rounded-full border border-border/70 bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-[var(--color-fill-2)]"
          >
            去连接
          </Link>
        </p>
      ) : null}

      <SettingsSection
        title="导入数据"
        description="连接器同步可在「平台账号」中操作；这里提供 CSV 导入与演示数据两种补充方式。"
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold tracking-tight">CSV 导入</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              上传 .csv 文件后预览并匹配列，校验日期、平台与数值；重复导入同一作品同一天的数据会被更新而不是重复累加。
            </p>
            <CsvImportPanel />
          </div>

          <div className="flex flex-col gap-2 border-t border-border/60 pt-5">
            <h3 className="text-base font-semibold tracking-tight">演示数据</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              用于在尚未连接真实平台时体验数据页与周报：生成四个平台近 7 天的示例记录，重复加载会替换原有演示数据，不影响真实同步与 CSV 导入的数据。
            </p>
            <DemoDataButton />
          </div>

          <div className="flex flex-col gap-2 border-t border-border/60 pt-5">
            <h3 className="text-base font-semibold tracking-tight">CSV 导入批次</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              按平台记录每次导入的条数与时间；清除批次只删除该批次导入的记录，不影响其他批次。
            </p>
            <CsvBatchList batches={batchViews} />
          </div>
        </div>
      </SettingsSection>

      <section
        aria-label="数据导出与清空"
        data-testid="data-management-section"
        className="flex flex-col gap-4"
      >
        <DataManagementPanel />
      </section>
    </div>
  );
}
