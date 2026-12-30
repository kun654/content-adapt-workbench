import type { Metadata } from "next";
import Link from "next/link";
import { CsvBatchList } from "@/components/data/csv-batch-list";
import { CsvImportPanel } from "@/components/data/csv-import-panel";
import { DataManagementPanel } from "@/components/data/data-management-panel";
import { DataSourceCard, type LatestConnectorBatchView } from "@/components/data/data-source-card";
import { DemoDataButton } from "@/components/data/demo-data-button";
import { SettingsHeader } from "@/components/settings/settings-section";
import { fetchConnectorStatus } from "@/lib/connector/client";
import { getSyncOverview } from "@/lib/connector/ingest";
import { isConnectorTokenActive } from "@/lib/connector/pairing";
import {
  CONNECTOR_BATCH_STATUS_LABELS,
  CONNECTOR_ERROR_KIND_LABELS,
  deriveConnectionState,
  type ConnectorErrorKind,
} from "@/lib/connector/types";
import { getPlatformConfig, PLATFORMS } from "@/lib/content/platforms";
import { formatDateTime } from "@/lib/shared/format";
import { getPlatformDataSources, listCsvBatches } from "@/lib/traffic/service";

export const metadata: Metadata = {
  title: "数据源与导入 · 创作工作台",
};

export default async function DataSettingsPage() {
  const [statusResult, overview, dataSources, csvBatches] = await Promise.all([
    fetchConnectorStatus(),
    getSyncOverview(),
    getPlatformDataSources(),
    listCsvBatches(),
  ]);

  const connectorReachable = statusResult.reachable;
  const status = statusResult.reachable ? statusResult.status : null;
  const riskAccepted = status?.riskAccepted ?? false;
  const tokenActive =
    status?.paired && status.tokenId
      ? await isConnectorTokenActive(status.tokenId)
      : null;
  const paired = Boolean(status?.paired) && tokenActive !== false;

  const batchViews = csvBatches.map((batch) => ({
    id: batch.id,
    platformName: getPlatformConfig(batch.platform)?.name ?? batch.platform,
    recordCount: batch.recordCount,
    importedAtLabel: formatDateTime(batch.importedAt),
  }));

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="数据源与导入"
        description="查看 4 个平台的连接状态、上次成功同步时间、最近批次结果与数据来源；连接器不可用或同步失败时保留旧数据，仍可使用 CSV 兜底导入与演示数据。"
      />

        {!connectorReachable ? (
          <p
            role="status"
            data-testid="data-connector-offline"
            className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
          >
            连接器未运行：已保存的流量数据仍会展示；可继续使用下方「高级 / 兜底导入」中的 CSV
            导入或演示数据，或在本机终端执行{" "}
            <code className="rounded-[10px] bg-card px-1.5 py-0.5 font-mono text-xs">
              npm run connector
            </code>{" "}
            启动连接器。
          </p>
        ) : null}

        <section aria-label="数据源状态" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight">数据源状态</h2>
            <Link
              href="/settings/connections"
              className="text-sm text-[var(--color-brand-ink)] hover:underline"
            >
              平台连接与配对
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {PLATFORMS.map((platform) => {
              const latest = overview.latestByPlatform[platform.id] ?? null;
              const latestBatch: LatestConnectorBatchView | null = latest
                ? {
                    status: latest.status,
                    statusLabel: CONNECTOR_BATCH_STATUS_LABELS[latest.status],
                    recordCount: latest.recordCount,
                    startedAtLabel: formatDateTime(latest.startedAt),
                    errorKindLabel: latest.errorKind
                      ? CONNECTOR_ERROR_KIND_LABELS[latest.errorKind as ConnectorErrorKind]
                      : null,
                    errorMessage: latest.errorMessage,
                  }
                : null;
              const state = deriveConnectionState({
                connectorReachable,
                riskAccepted,
                paired,
                latestBatchStatus: latest?.status ?? null,
              });
              const lastSuccess = overview.lastSuccessAtByPlatform[platform.id] ?? null;
              const dataInfo = dataSources.find((item) => item.platform === platform.id);
              return (
                <DataSourceCard
                  key={platform.id}
                  platform={platform.id}
                  displayName={platform.name}
                  state={state}
                  connectorReachable={connectorReachable}
                  riskAccepted={riskAccepted}
                  paired={paired}
                  configError={status?.configErrors?.[platform.id] ?? null}
                  lastSuccessAtLabel={lastSuccess ? formatDateTime(lastSuccess) : null}
                  latestBatch={latestBatch}
                  sources={dataInfo?.sources ?? []}
                  recordCount={dataInfo?.recordCount ?? 0}
                  latestStatDate={dataInfo?.latestStatDate ?? null}
                  latestSyncedAtLabel={
                    dataInfo?.latestSyncedAt
                      ? formatDateTime(dataInfo.latestSyncedAt)
                      : null
                  }
                />
              );
            })}
          </div>
        </section>

        <section
          aria-label="本地数据导出与清空"
          data-testid="data-management-section"
          className="flex flex-col gap-4 border-b border-border/60 pb-6"
        >
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-bold tracking-tight">本地数据导出与清空</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                单用户本地数据维护：可随时导出 JSON 备份或重置工作台；清空前请先用
                npm run db:backup 备份数据库。
              </p>
            </div>
            <DataManagementPanel />
          </div>
        </section>

        <section
          aria-label="高级与兜底导入"
          data-testid="advanced-import-section"
          className="flex flex-col border-b border-border/60 pb-6"
        >
          <details data-testid="advanced-import">
            <summary
              data-testid="advanced-import-toggle"
              className="cursor-pointer py-2 text-base font-semibold tracking-tight outline-none"
            >
              高级 / 兜底导入（CSV 导入与演示数据）
            </summary>
            <div className="flex flex-col gap-5 border-t border-border/60 pt-5">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="text-lg font-bold tracking-tight">CSV 兜底导入</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    上传 .csv 文件后预览并映射列，校验日期、平台与数值；导入写入
                    traffic_records（source=csv，带批次 ID），与连接器使用同一去重键规则。
                  </p>
                </div>
                <CsvImportPanel />
              </div>

              <div className="flex flex-col gap-3 border-t border-border/60 pt-5">
                <div className="flex flex-col gap-1">
                  <h2 className="text-lg font-bold tracking-tight">演示数据</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    生成确定性演示记录（source=demo），用于在未连接真实平台时体验仪表盘与周报。重复加载会替换原有演示数据，不影响连接器与
                    CSV 数据。
                  </p>
                </div>
                <DemoDataButton />
              </div>

              <div className="flex flex-col gap-3 border-t border-border/60 pt-5">
                <div className="flex flex-col gap-1">
                  <h2 className="text-lg font-bold tracking-tight">CSV 导入批次</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    导入成功的 CSV 按平台记录批次，可查看批次条数与导入时间。清除批次只删除该批次导入的记录（被 CSV
                    覆盖过的同键记录会一并移除，可重新同步连接器恢复），其他批次不受影响。
                  </p>
                </div>
                <CsvBatchList batches={batchViews} />
              </div>
            </div>
          </details>
        </section>
    </div>
  );
}
