"use client";

import { useActionState } from "react";
import { syncPlatformAction, type ConnectorActionState } from "@/app/actions/connector";
import { Button } from "@/components/ui/button";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import {
  CONNECTION_STATE_LABELS,
  type ConnectionState,
  type ConnectorBatchStatus,
  type TrafficSource,
} from "@/lib/connector/types";

const INITIAL_STATE: ConnectorActionState = {};

function stateBadgeClass(state: ConnectionState): string {
  if (state === "connected") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (state === "login_required") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-[var(--color-surface-muted)] text-muted-foreground";
}

function batchBadgeClass(status: ConnectorBatchStatus): string {
  if (status === "succeeded") {
    return "bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "failed" || status === "login_required") {
    return "bg-[var(--color-danger-soft)] text-destructive";
  }
  return "bg-card text-muted-foreground";
}

export type LatestConnectorBatchView = {
  status: ConnectorBatchStatus;
  statusLabel: string;
  recordCount: number;
  startedAtLabel: string;
  errorKindLabel: string | null;
  errorMessage: string | null;
};

export function DataSourceCard({
  platform,
  displayName,
  state,
  connectorReachable,
  riskAccepted,
  paired,
  configError,
  lastSuccessAtLabel,
  latestBatch,
  sources,
  recordCount,
  latestStatDate,
  latestSyncedAtLabel,
}: {
  platform: string;
  displayName: string;
  state: ConnectionState;
  connectorReachable: boolean;
  riskAccepted: boolean;
  paired: boolean;
  configError: string | null;
  lastSuccessAtLabel: string | null;
  latestBatch: LatestConnectorBatchView | null;
  sources: TrafficSource[];
  recordCount: number;
  latestStatDate: string | null;
  latestSyncedAtLabel: string | null;
}) {
  const [syncState, syncAction, syncPending] = useActionState(
    syncPlatformAction,
    INITIAL_STATE,
  );

  const syncDisabled =
    !connectorReachable ||
    !riskAccepted ||
    !paired ||
    Boolean(configError) ||
    syncPending;

  let disabledHint = "";
  if (!connectorReachable) {
    disabledHint = "连接器未运行；旧数据仍保留，可继续使用 CSV 导入或演示数据。";
  } else if (!riskAccepted) {
    disabledHint = "需先在连接器终端确认风险告知后才能同步。";
  } else if (!paired) {
    disabledHint = "请先到连接设置完成配对后再同步。";
  }

  const sourcesText =
    sources.length > 0
      ? sources.map((source) => TRAFFIC_SOURCE_LABELS[source]).join("、")
      : "暂无数据";

  return (
    <section
      data-testid={`data-platform-card-${platform}`}
      aria-label={`${displayName} 数据源状态`}
      className="flex flex-col gap-4 rounded-xl border border-border/70 bg-card/95 p-5 text-card-foreground shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-primary shadow-[0_0_0_4px_var(--color-brand-soft)]"
          />
          <h3 className="text-lg font-bold tracking-tight">{displayName}</h3>
        </div>
        <span
          data-testid={`data-connection-state-${platform}`}
          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${stateBadgeClass(state)}`}
        >
          {CONNECTION_STATE_LABELS[state]}
        </span>
      </div>

      <dl className="grid gap-2.5 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">上次成功同步</dt>
          <dd data-testid={`data-last-success-${platform}`}>
            {lastSuccessAtLabel ?? "尚无成功同步记录"}
          </dd>
        </div>
        <div
          data-testid={`data-latest-batch-${platform}`}
          className="flex flex-col gap-1.5 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 px-3 py-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">最近批次结果</span>
            {latestBatch ? (
              <span className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`rounded-full px-2 py-0.5 font-medium ${batchBadgeClass(latestBatch.status)}`}
                >
                  {latestBatch.statusLabel}
                </span>
                <span className="text-muted-foreground">
                  {latestBatch.status === "succeeded"
                    ? `成功写入 ${latestBatch.recordCount} 条`
                    : `${latestBatch.recordCount} 条记录`}{" "}
                  · {latestBatch.startedAtLabel}
                </span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">暂无同步批次</span>
            )}
          </div>
          {latestBatch &&
          (latestBatch.status === "failed" || latestBatch.status === "login_required") ? (
            <p
              data-testid={`data-latest-batch-error-${platform}`}
              className="text-xs leading-relaxed text-destructive"
            >
              {latestBatch.status === "login_required" ? "需重新登录" : "失败原因"}：
              {latestBatch.errorKindLabel ? `${latestBatch.errorKindLabel} · ` : ""}
              {latestBatch.errorMessage ?? "未提供错误信息"}；已保留上次成功同步的数据。
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">数据来源</dt>
          <dd data-testid={`data-sources-${platform}`} className="text-right">
            {sourcesText} · {recordCount} 条记录
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">数据时间</dt>
          <dd
            data-testid={`data-latest-time-${platform}`}
            className="text-right text-xs text-muted-foreground"
          >
            {latestStatDate
              ? `统计日期 ${latestStatDate}${latestSyncedAtLabel ? ` · 同步于 ${latestSyncedAtLabel}` : ""}`
              : "暂无数据时间"}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <form action={syncAction}>
          <input type="hidden" name="platform" value={platform} />
          <Button type="submit" size="sm" disabled={syncDisabled}>
            {syncPending ? "同步中…" : "立即同步"}
          </Button>
        </form>
        <span className="text-xs text-muted-foreground">
          同步失败或连接器不可用时保留旧数据，不写入空数据。
        </span>
      </div>

      {disabledHint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{disabledHint}</p>
      ) : null}

      {syncState.message ? (
        <p
          role={syncState.ok ? "status" : "alert"}
          data-testid={`data-sync-message-${platform}`}
          className={
            syncState.ok
              ? "rounded-[10px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-sm text-[var(--color-success)]"
              : "rounded-[10px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive"
          }
        >
          {syncState.message}
        </p>
      ) : null}
    </section>
  );
}
