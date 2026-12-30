import { Eye } from "lucide-react";
import { CountUpNumber } from "./count-up-number";
import { DemoPlatformTable } from "./demo-platform-table";
import { DemoTrendChart } from "./demo-trend-chart";
import { KpiCard, KpiRow } from "./kpi-row";
import type { DemoDashboardData } from "./demo-data";

function formatFull(value: number): string {
  return value.toLocaleString("zh-CN");
}

export function DemoOverview({ data }: { data: DemoDashboardData }) {
  const fansGrowthRate =
    data.fansTotal > data.fansGrowth
      ? (data.fansGrowth / (data.fansTotal - data.fansGrowth)) * 100
      : 0;

  return (
    <section
      aria-label="演示数据概览"
      data-testid="demo-overview"
      className="flex flex-col gap-4"
    >
      <KpiRow>
        <KpiCard
          testId="demo-kpi-card-fans"
          label="粉丝"
          value={
            <CountUpNumber value={data.fansTotal} testId="demo-kpi-fans" />
          }
          hint={`较期初 ${data.fansGrowth >= 0 ? "+" : ""}${formatFull(data.fansGrowth)}（+${fansGrowthRate.toFixed(1)}%）`}
        />
        <KpiCard
          testId="demo-kpi-card-views"
          label="播放 / 阅读"
          value={<CountUpNumber value={data.viewsTotal} compact testId="demo-kpi-views" />}
          hint={`较上一周期 ${data.viewsGrowthRate >= 0 ? "+" : ""}${data.viewsGrowthRate}%`}
        />
        <KpiCard
          testId="demo-kpi-card-engagement"
          label="互动率"
          value={
            <CountUpNumber
              value={data.engagementRate}
              decimals={1}
              suffix="%"
              testId="demo-kpi-engagement"
            />
          }
          hint={`较上一周期 +${data.engagementDelta} 个百分点`}
        />
        <KpiCard
          testId="demo-kpi-card-posts"
          label="发布数"
          value={<CountUpNumber value={data.posts} suffix=" 篇" testId="demo-kpi-posts" />}
          hint={data.rangeLabel}
        />
      </KpiRow>

      <article className="flex min-w-0 flex-col gap-4 rounded-[22px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight">播放 / 阅读趋势</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {data.rangeLabel}每日全平台播放 / 阅读变化
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brand-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-brand-ink)]">
            <Eye className="size-3.5" aria-hidden="true" />
            合计 {formatFull(data.viewsTotal)}
          </span>
        </div>
        <DemoTrendChart
          points={data.viewsSeries}
          title="播放 / 阅读趋势"
          metricName="播放 / 阅读"
          valueLabel="播放 / 阅读"
          deltaLabel="较前一日"
        />
      </article>

      <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">平台对比</h2>
          <span className="text-xs text-muted-foreground">展开行查看各平台粉丝画像</span>
        </div>
        <DemoPlatformTable platforms={data.platforms} totalFollowers={data.fansTotal} />
      </article>

      <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight">内容表现 Top 5</h2>
          <span className="text-xs text-muted-foreground">按播放 / 阅读排序</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 text-xs text-muted-foreground">
                <th className="w-10 py-2 pr-2 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">标题</th>
                <th className="py-2 pr-3 font-medium">平台</th>
                <th className="py-2 pr-3 font-medium">播放 / 阅读</th>
                <th className="py-2 pr-3 font-medium">互动</th>
                <th className="py-2 font-medium">涨粉</th>
              </tr>
            </thead>
            <tbody>
              {data.topContent.map((item, index) => (
                <tr key={item.id} className="border-b border-border/50 last:border-0">
                  <td className="py-3 pr-2 text-xs font-semibold tabular-nums text-muted-foreground">
                    {index + 1}
                  </td>
                  <td className="max-w-[18rem] py-3 pr-3">
                    <p className="line-clamp-1 font-medium">{item.title}</p>
                  </td>
                  <td className="py-3 pr-3 text-xs text-muted-foreground">{item.platformName}</td>
                  <td className="py-3 pr-3 tabular-nums">
                    <CountUpNumber
                      value={item.views}
                      compact
                      testId={index === 0 ? "demo-top-content-views" : undefined}
                    />
                  </td>
                  <td className="py-3 pr-3 tabular-nums">
                    <CountUpNumber value={item.interactions} compact />
                    <span className="ml-1 text-xs text-muted-foreground">
                      ({item.engagementRate}%)
                    </span>
                  </td>
                  <td className="py-3 tabular-nums">
                    <CountUpNumber value={item.followerGain} signed />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
