import Link from "next/link";
import { KpiRow } from "@/components/dashboard/kpi-row";
import { PlatformShareBar } from "@/components/dashboard/platform-share-bar";
import { StackedTrendChart } from "@/components/dashboard/stacked-trend-chart";
import { DataConclusions } from "@/components/dashboard/data-conclusions";
import { PlatformCompareTable } from "@/components/dashboard/platform-compare-table";
import { ContentMatrix } from "@/components/dashboard/content-matrix";
import type { DashboardModel } from "@/lib/dashboard/analytics";

const CARD_CLASS =
  "flex min-w-0 flex-col gap-3.5 rounded-none border border-border bg-card p-5";

export function DataDashboard({ model }: { model: DashboardModel }) {
  const isDemo = model.mode === "demo";
  const rootTestId = isDemo ? "demo-overview" : "real-data-overview";

  return (
    <section
      aria-label={isDemo ? "演示数据概览" : "我的数据概览"}
      data-testid={rootTestId}
      className="flex min-w-0 flex-col gap-4"
    >
      <p data-testid="dashboard-total-data-time" className="text-[12.5px] text-muted-foreground">
        {model.dataTime}
      </p>
      {!model.hasData ? (
        <div
          data-testid="traffic-empty-state"
          className="flex flex-col items-start gap-2 rounded-none border border-dashed border-border bg-card p-5 text-sm text-muted-foreground"
        >
          <p className="font-medium text-foreground">近 {model.days} 天还没有流量数据</p>
          <p>连接平台账号或导入 CSV 后，这里会显示真实播放、互动与粉丝变化。</p>
          <Link
            href="/settings/data"
            className="font-medium text-[var(--color-brand-ink)] hover:underline"
          >
            去数据导入 →
          </Link>
        </div>
      ) : (
        <>
          <KpiRow kpis={model.kpis} />
          <article aria-label="平台趋势" className={CARD_CLASS}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.01em]">播放 / 阅读趋势 · 按平台</h2>
              <span className="text-[12.5px] text-muted-foreground">{model.rangeLabel}</span>
            </div>
            <StackedTrendChart
              points={model.trend}
              platforms={model.trendShares}
              title="播放 / 阅读趋势"
            />
          </article>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <PlatformShareBar items={model.share} />
            <DataConclusions lines={model.conclusions} />
          </div>
          <PlatformCompareTable rows={model.platforms} mode={model.mode} />
          <ContentMatrix rows={model.matrix} />
        </>
      )}
    </section>
  );
}
