import Link from "next/link";
import { Eye, FileText, Heart, Users } from "lucide-react";
import { CountUpNumber } from "@/components/dashboard/count-up-number";
import { StatCard, TrendHeroCard } from "@/components/dashboard/stat-cards";
import { TrendChart } from "@/components/dashboard/demo-trend-chart";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { getPlatformConfig } from "@/lib/content/platforms";
import { formatDateTime } from "@/lib/shared/format";
import type { TrafficRangeDays, TrafficSummary } from "@/lib/traffic/summary";
import type { DemoFanPoint } from "./demo-data";

function sourceText(sources: TrafficSummary["sources"]): string {
  if (sources.length === 0) return "暂无数据";
  return sources.map((source) => TRAFFIC_SOURCE_LABELS[source]).join("、");
}

function formatFull(value: number): string {
  return value.toLocaleString("zh-CN");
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
  days,
}: {
  summary: TrafficSummary;
  days: TrafficRangeDays;
}) {
  const engagementRate =
    summary.hasData && summary.totals.views > 0
      ? (summary.totals.interactions / summary.totals.views) * 100
      : null;
  const trendPoints = buildTrendPoints(summary);
  const fanTrendPoints = buildFanTrendPoints(summary);
  const topWorks = summary.works.slice(0, 5);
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

          <article className="flex min-w-0 flex-col gap-3.5 rounded-none border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.01em]">平台对比</h2>
              <span className="text-xs text-muted-foreground">
                共 {summary.recordCount} 条记录 · 覆盖 {summary.platforms.length - summary.missingPlatforms.length} / {summary.platforms.length} 个平台
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-[12px] text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">平台</th>
                    <th className="py-2 pr-3 font-medium">播放 / 阅读</th>
                    <th className="py-2 pr-3 font-medium">互动</th>
                    <th className="py-2 pr-3 font-medium">互动率</th>
                    <th className="py-2 pr-3 font-medium">粉丝变化</th>
                    <th className="py-2 pr-3 font-medium">来源</th>
                    <th className="py-2 font-medium">数据时间</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.byPlatform.map((platform) => {
                    const platformEngagementRate =
                      platform.hasData && platform.views > 0
                        ? (platform.interactions / platform.views) * 100
                        : null;
                    const name =
                      platform.displayName ||
                      getPlatformConfig(platform.platform)?.name ||
                      platform.platform;
                    return (
                      <tr
                        key={platform.platform}
                        data-testid={`dashboard-traffic-${platform.platform}`}
                        className="border-b border-border align-middle transition-colors last:border-0 hover:bg-[var(--color-surface-muted)]/20"
                      >
                        <td className="py-3 pr-3 font-medium">{name}</td>
                        <td className="py-3 pr-3 tabular-nums">
                          {platform.hasData ? (
                            <CountUpNumber
                              value={platform.views}
                              grouping={false}
                              testId={`traffic-views-${platform.platform}`}
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3 pr-3 tabular-nums">
                          {platform.hasData ? (
                            <CountUpNumber
                              value={platform.interactions}
                              grouping={false}
                              testId={`traffic-interactions-${platform.platform}`}
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3 pr-3 tabular-nums">
                          {platformEngagementRate === null
                            ? "—"
                            : `${platformEngagementRate.toFixed(1)}%`}
                        </td>
                        <td className="py-3 pr-3 tabular-nums">
                          {platform.hasData
                            ? `${platform.followerDelta >= 0 ? "+" : ""}${platform.followerDelta}`
                            : "—"}
                        </td>
                        <td className="py-3 pr-3 text-xs text-muted-foreground">
                          <span data-testid={`traffic-source-${platform.platform}`}>
                            {platform.hasData ? sourceText(platform.sources) : "—"}
                          </span>
                        </td>
                        <td
                          data-testid={`traffic-time-${platform.platform}`}
                          className="py-3 text-xs text-muted-foreground"
                        >
                          {platform.hasData ? (
                            <span>
                              {platform.latestStatDate ?? "—"}
                              {platform.latestSyncedAt
                                ? ` · ${formatDateTime(new Date(platform.latestSyncedAt))}`
                                : ""}
                            </span>
                          ) : (
                            <Link
                              href="/settings/data"
                              className="text-[var(--color-brand-ink)] hover:underline"
                            >
                              去导入
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>

          <article className="flex min-w-0 flex-col gap-3.5 rounded-none border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.01em]">Top 5 内容</h2>
              <span className="text-xs text-muted-foreground">按播放 / 阅读排序</span>
            </div>
            {topWorks.length === 0 ? (
              <div className="flex flex-col items-start gap-2 rounded-none border border-dashed border-border p-4 text-sm text-muted-foreground">
                <p>还没有内容表现数据。</p>
                <Link
                  href="/settings/data"
                  className="font-medium text-[var(--color-brand-ink)] hover:underline"
                >
                  去导入数据 →
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-[12px] text-muted-foreground">
                      <th className="w-10 py-2 pr-2 font-medium">#</th>
                      <th className="py-2 pr-3 font-medium">标题</th>
                      <th className="py-2 pr-3 font-medium">平台</th>
                      <th className="py-2 pr-3 font-medium">播放 / 阅读</th>
                      <th className="py-2 pr-3 font-medium">互动</th>
                      <th className="py-2 font-medium">粉丝变化</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topWorks.map((work, index) => (
                      <tr key={`${work.platform}-${work.identity}`} className="border-b border-border align-middle transition-colors last:border-0 hover:bg-[var(--color-surface-muted)]/20">
                        <td className="py-3 pr-2 text-xs font-semibold tabular-nums text-muted-foreground">
                          {index + 1}
                        </td>
                        <td className="max-w-[18rem] py-3 pr-3">
                          <p className="line-clamp-1 font-medium">{work.title || "（无标题）"}</p>
                        </td>
                        <td className="py-3 pr-3 text-xs text-muted-foreground">
                          {getPlatformConfig(work.platform)?.name ?? work.platform}
                        </td>
                        <td className="py-3 pr-3 tabular-nums">
                          {formatFull(work.views)}
                        </td>
                        <td className="py-3 pr-3 tabular-nums">
                          {formatFull(work.interactions)}
                        </td>
                        <td className="py-3 tabular-nums">
                          {work.followerDelta === null
                            ? "—"
                            : `${work.followerDelta >= 0 ? "+" : ""}${work.followerDelta}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </>
      )}
    </section>
  );
}
