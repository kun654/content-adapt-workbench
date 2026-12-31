import Link from "next/link";
import { Eye, FileText, Heart, Users } from "lucide-react";
import { CountUpNumber } from "@/components/dashboard/count-up-number";
import { DataConclusions } from "@/components/dashboard/data-conclusions";
import { RealPlatformCards } from "@/components/dashboard/real-platform-cards";
import { StatCard, TrendHeroCard } from "@/components/dashboard/stat-cards";
import { TrendChart } from "@/components/dashboard/demo-trend-chart";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import type { DashboardModel } from "@/lib/dashboard/analytics";
import { formatDateTime } from "@/lib/shared/format";
import type { TrafficRangeDays, TrafficSummary } from "@/lib/traffic/summary";
import type { DemoFanPoint } from "./demo-data";

function sourceText(sources: TrafficSummary["sources"]): string {
  if (sources.length === 0) return "暂无数据";
  return sources.map((source) => TRAFFIC_SOURCE_LABELS[source]).join("、");
}

function buildTrendPoints(summary: TrafficSummary): DemoFanPoint[] {
  const byDate = new Map<string, { views: number }>();
  for (const platform of summary.byPlatform) {
    for (const point of platform.daily) {
      const current = byDate.get(point.date) ?? { views: 0 };
      current.views += point.views;
      byDate.set(point.date, current);
    }
  }
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value], index, list) => {
      const previous = index === 0 ? null : list[index - 1][1];
      return {
        dateKey: date,
        label: `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`,
        value: value.views,
        gained: previous ? value.views - previous.views : value.views,
      };
    });
}

function buildFanTrendPoints(summary: TrafficSummary): DemoFanPoint[] {
  const byDate = new Map<string, number>();
  for (const platform of summary.byPlatform) {
    for (const point of platform.daily) {
      byDate.set(point.date, (byDate.get(point.date) ?? 0) + point.followerDelta);
    }
  }
  let cumulative = 0;
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, delta]) => {
      cumulative += delta;
      return {
        dateKey: date,
        label: `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`,
        value: cumulative,
        gained: delta,
      };
    });
}

export function RealDataOverview({
  summary,
  model,
  days,
}: {
  summary: TrafficSummary;
  model: DashboardModel;
  days: TrafficRangeDays;
}) {
  const engagementRate =
    summary.hasData && summary.totals.views > 0
      ? (summary.totals.interactions / summary.totals.views) * 100
      : null;
  const trendPoints = buildTrendPoints(summary);
  const fanTrendPoints = buildFanTrendPoints(summary);
  const dataTime = summary.hasData
    ? summary.latestStatDate
      ? `统计日期 ${summary.latestStatDate}${
          summary.latestSyncedAt
            ? ` · 同步于 ${formatDateTime(new Date(summary.latestSyncedAt))}`
            : ""
        }`
      : `近 ${days} 天`
    : `近 ${days} 天暂无数据`;

  return (
    <section
      aria-label="我的数据概览"
      data-testid="real-data-overview"
      className="flex flex-col gap-4"
    >
      {!summary.hasData ? (
        <>
          <p data-testid="dashboard-total-data-time" className="text-xs text-muted-foreground">
            {dataTime}
          </p>
          <div
            data-testid="traffic-empty-state"
            className="flex flex-col items-start gap-2 rounded-none border border-dashed border-border bg-card p-5 text-sm text-muted-foreground"
          >
            <p className="font-medium text-foreground">近 {days} 天还没有流量数据</p>
            <p>连接平台账号或导入 CSV 后，这里会显示真实播放、互动与粉丝变化。</p>
            <Link
              href="/settings/data"
              className="font-medium text-[var(--color-brand-ink)] hover:underline"
            >
              去数据导入 →
            </Link>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <TrendHeroCard
              testId="real-kpi-card-fans"
              title="粉丝变化趋势"
              label="区间累计粉丝净增"
              value={
                <CountUpNumber
                  value={summary.totals.followerDelta}
                  signed
                  grouping={false}
                  testId="dashboard-total-followers"
                  className="text-[38px] leading-none font-extrabold tracking-[-0.03em] sm:text-[42px]"
                />
              }
              badge={`近 ${days} 天`}
              hint={`近 ${days} 天每日粉丝净增累计 · 悬停或使用左右方向键查看每日数据`}
              icon={<Users className="size-5" aria-hidden="true" />}
              chart={
                <TrendChart
                  points={fanTrendPoints}
                  title="粉丝变化趋势"
                  metricName="累计粉丝净增"
                  valueLabel="累计粉丝净增"
                  deltaLabel="当日净变化"
                />
              }
            />
            <TrendHeroCard
              testId="real-kpi-card-views"
              title="播放 / 阅读趋势"
              label="全平台播放 / 阅读总量"
              value={
                <CountUpNumber
                  value={summary.totals.views}
                  grouping={false}
                  testId="dashboard-total-views"
                  className="text-[38px] leading-none font-extrabold tracking-[-0.03em] sm:text-[42px]"
                />
              }
              badge={`近 ${days} 天`}
              hint={`近 ${days} 天每日全平台播放 / 阅读变化 · 数据来源：${sourceText(summary.sources)}`}
              icon={<Eye className="size-5" aria-hidden="true" />}
              chart={
                <TrendChart
                  points={trendPoints}
                  title="播放 / 阅读趋势"
                  metricName="播放 / 阅读"
                  valueLabel="播放 / 阅读"
                  deltaLabel="较前一日"
                />
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <StatCard
              label="互动率"
              value={
                <span className="text-[32px] leading-none font-extrabold tracking-[-0.03em] sm:text-[36px]">
                  {engagementRate === null ? "—" : `${engagementRate.toFixed(1)}%`}
                </span>
              }
              hint={`互动 ${summary.totals.interactions}（赞 ${summary.totals.likes} · 评 ${summary.totals.comments} · 藏 ${summary.totals.favorites}）`}
              icon={<Heart className="size-4" aria-hidden="true" />}
            />
            <StatCard
              label="发布内容"
              value={
                <span
                  data-testid="dashboard-work-count"
                  className="text-[32px] leading-none font-extrabold tracking-[-0.03em] sm:text-[36px]"
                >
                  {summary.workCount} 个
                </span>
              }
              hint={`共 ${summary.recordCount} 条流量记录`}
              icon={<FileText className="size-4" aria-hidden="true" />}
            />
          </div>

          <p data-testid="dashboard-total-data-time" className="text-xs text-muted-foreground">
            {dataTime}
          </p>

          <RealPlatformCards rows={model.platforms} />

          <DataConclusions lines={model.conclusions} />
        </>
      )}
    </section>
  );
}
