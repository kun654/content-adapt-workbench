import Link from "next/link";
import { TrafficTrend } from "@/components/dashboard/traffic-trend";
import { Card } from "@/components/ui/card";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { formatDateTime } from "@/lib/shared/format";
import type { TrafficRangeDays, TrafficSummary } from "@/lib/traffic/summary";

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function sourceText(sources: TrafficSummary["sources"]): string {
  if (sources.length === 0) return "暂无数据";
  return sources.map((source) => TRAFFIC_SOURCE_LABELS[source]).join("、");
}

function rangeLinkClass(isActive: boolean): string {
  return `relative min-h-8 min-w-11 rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition-colors duration-[var(--motion-duration-fast)] before:absolute before:-inset-x-1 before:-inset-y-[7px] before:content-[''] ${
    isActive
      ? "bg-[var(--segment-selected)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12),0_3px_8px_rgba(0,0,0,0.06)]"
      : "text-muted-foreground hover:text-foreground"
  }`;
}

export function DashboardTraffic({
  summary,
  days,
}: {
  summary: TrafficSummary;
  days: TrafficRangeDays;
}) {
  const coveredCount = summary.platforms.length - summary.missingPlatforms.length;
  const totalDataTime = summary.hasData
    ? summary.latestStatDate
      ? `统计日期 ${summary.latestStatDate}${
          summary.latestSyncedAt
            ? ` · 同步于 ${formatDateTime(new Date(summary.latestSyncedAt))}`
            : ""
        }`
      : "暂无数据"
    : "暂无数据";

  return (
    <section
      aria-label="流量汇总"
      data-testid="dashboard-traffic-section"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-bold tracking-tight">流量汇总</h2>
          <p className="text-sm text-muted-foreground">
            以下为本地数据库中的真实流量记录（连接器 / CSV / 已加载演示数据），每个平台单独标注来源与数据时间。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="流量统计区间"
            className="flex items-center gap-[2px] rounded-[9px] bg-[var(--segment-track)] p-[2px]"
          >
            <Link
              href="/data?range=7"
              aria-current={days === 7 ? "page" : undefined}
              className={rangeLinkClass(days === 7)}
            >
              近 7 天
            </Link>
            <Link
              href="/data?range=30"
              aria-current={days === 30 ? "page" : undefined}
              className={rangeLinkClass(days === 30)}
            >
              近 30 天
            </Link>
          </div>
          <Link
            href="/settings/data"
            className="text-sm text-[var(--color-brand-ink)] hover:underline"
          >
            数据源与导入
          </Link>
        </div>
      </div>

      {!summary.hasData ? (
        <div
          data-testid="traffic-empty-state"
          className="flex flex-col gap-2 rounded-[14px] border border-dashed border-border/80 bg-card/80 p-4 text-sm text-muted-foreground"
        >
          <p className="font-medium text-foreground">
            近 {days} 天暂无流量数据
          </p>
          <p className="leading-relaxed">
            可以到「数据」页通过连接器同步、CSV 兜底导入或加载演示数据。没有数据时不会编造播放与互动数字。
          </p>
          <Link
            href="/settings/data"
            className="w-fit font-medium text-[var(--color-brand-ink)] hover:underline"
          >
            去数据页同步或导入 →
          </Link>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card size="sm" className="border-border/70 bg-card/95">
          <div className="flex flex-col gap-1 px-4">
            <p className="text-xs font-medium text-muted-foreground">播放/阅读总计</p>
            <p
              data-testid="dashboard-total-views"
              className="text-2xl font-bold tracking-tight tabular-nums"
            >
              {summary.hasData ? summary.totals.views : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              来源：{summary.hasData ? sourceText(summary.sources) : "暂无数据"}
            </p>
          </div>
        </Card>
        <Card size="sm" className="border-border/70 bg-card/95">
          <div className="flex flex-col gap-1 px-4">
            <p className="text-xs font-medium text-muted-foreground">互动合计</p>
            <p
              data-testid="dashboard-total-interactions"
              className="text-2xl font-bold tracking-tight tabular-nums"
            >
              {summary.hasData ? summary.totals.interactions : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              点赞 {summary.hasData ? summary.totals.likes : "—"} · 评论{" "}
              {summary.hasData ? summary.totals.comments : "—"} · 分享{" "}
              {summary.hasData ? summary.totals.shares : "—"} · 收藏{" "}
              {summary.hasData ? summary.totals.favorites : "—"}
            </p>
          </div>
        </Card>
        <Card size="sm" className="border-border/70 bg-card/95">
          <div className="flex flex-col gap-1 px-4">
            <p className="text-xs font-medium text-muted-foreground">粉丝变化</p>
            <p
              data-testid="dashboard-total-followers"
              className="text-2xl font-bold tracking-tight tabular-nums"
            >
              {summary.hasData ? signed(summary.totals.followerDelta) : "—"}
            </p>
            <p className="text-xs text-muted-foreground">按区间内记录累加</p>
          </div>
        </Card>
        <Card size="sm" className="border-border/70 bg-card/95">
          <div className="flex flex-col gap-1 px-4">
            <p className="text-xs font-medium text-muted-foreground">数据时间</p>
            <p
              data-testid="dashboard-total-data-time"
              className="text-sm font-semibold leading-snug break-words"
            >
              {totalDataTime}
            </p>
            <p className="text-xs text-muted-foreground">
              覆盖 {coveredCount} / {summary.platforms.length} 个平台 · 共{" "}
              {summary.hasData ? summary.recordCount : 0} 条记录
            </p>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {summary.byPlatform.map((platform) => {
          const dataTime = platform.hasData
            ? `数据时间：统计日期 ${platform.latestStatDate ?? "—"}${
                platform.latestSyncedAt
                  ? ` · 同步于 ${formatDateTime(new Date(platform.latestSyncedAt))}`
                  : ""
              }`
            : "暂无数据时间";
          return (
            <article
              key={platform.platform}
              data-testid={`dashboard-traffic-${platform.platform}`}
              aria-label={`${platform.displayName} 流量汇总`}
              className="flex flex-col gap-4 rounded-xl border border-border/70 bg-card/95 p-5 text-card-foreground shadow-[var(--shadow-card)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full bg-primary shadow-[0_0_0_4px_var(--color-brand-soft)]"
                  />
                  <h3 className="text-lg font-bold tracking-tight">
                    {platform.displayName}
                  </h3>
                </div>
                <span
                  data-testid={`traffic-source-${platform.platform}`}
                  className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                >
                  来源：{sourceText(platform.sources)}
                </span>
              </div>

              {platform.hasData ? (
                <>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-[14px] bg-[var(--color-surface-muted)]/50 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">播放/阅读</dt>
                      <dd
                        data-testid={`traffic-views-${platform.platform}`}
                        className="mt-0.5 text-xl font-bold tabular-nums"
                      >
                        {platform.views}
                      </dd>
                    </div>
                    <div className="rounded-[14px] bg-[var(--color-surface-muted)]/50 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">互动合计</dt>
                      <dd
                        data-testid={`traffic-interactions-${platform.platform}`}
                        className="mt-0.5 text-xl font-bold tabular-nums"
                      >
                        {platform.interactions}
                      </dd>
                    </div>
                  </dl>
                  <p className="break-words text-xs leading-relaxed text-muted-foreground">
                    点赞 {platform.likes} · 评论 {platform.comments} · 分享{" "}
                    {platform.shares} · 收藏 {platform.favorites} · 粉丝变化{" "}
                    {signed(platform.followerDelta)}
                  </p>
                  <div className="flex flex-col gap-1">
                    <TrafficTrend
                      points={platform.daily}
                      label={`${platform.displayName}近 ${platform.daily.length} 天播放/阅读趋势`}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      近 {platform.daily.length} 天播放/阅读趋势
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-2 rounded-[14px] border border-dashed border-border/70 p-3 text-sm text-muted-foreground">
                  <p>该平台暂无流量数据。</p>
                  <Link
                    href="/settings/data"
                    className="w-fit font-medium text-[var(--color-brand-ink)] hover:underline"
                  >
                    去同步或导入 →
                  </Link>
                </div>
              )}

              <p
                data-testid={`traffic-time-${platform.platform}`}
                className="border-t border-border/60 pt-3 text-xs leading-relaxed text-muted-foreground"
              >
                {dataTime}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
