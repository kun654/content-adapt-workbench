import type { ReactNode } from "react";
import {
  Bookmark,
  Eye,
  FileText,
  Heart,
  Lightbulb,
  MessageCircle,
  Share2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { DemoBadge } from "@/components/layout/demo-badge";
import { DemoFanChart } from "./demo-fan-chart";
import {
  DEMO_DATA_NOTE,
  DEMO_DATA_SNAPSHOT_LABEL,
  type DemoDashboardData,
  type DemoPlatformFans,
} from "./demo-data";
import { Sparkline } from "./sparkline";

function formatFull(value: number): string {
  return value.toLocaleString("zh-CN");
}

function formatCompact(value: number): string {
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`;
  return formatFull(value);
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${formatFull(value)}`;
}

function platformShare(platform: DemoPlatformFans, total: number): number {
  return total > 0 ? (platform.followers / total) * 100 : 0;
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  sparkline,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
  sparkline?: { values: number[]; label: string };
}) {
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
        >
          {icon}
        </span>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-[26px] leading-none font-bold tracking-tight tabular-nums">
          {value}
        </p>
        {sparkline ? (
          <Sparkline
            values={sparkline.values}
            label={sparkline.label}
            className="h-8 w-20 shrink-0"
          />
        ) : null}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
    </article>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-muted)]">
      <div
        className="h-full rounded-full bg-primary"
        style={{ width: `${Math.max(4, Math.min(100, percent))}%` }}
      />
    </div>
  );
}

export function DemoOverview({ data }: { data: DemoDashboardData }) {
  const totalFollowers = data.fansTotal;
  const fansGrowthRate =
    totalFollowers > data.fansGrowth
      ? (data.fansGrowth / (totalFollowers - data.fansGrowth)) * 100
      : 0;

  return (
    <section
      aria-label="演示数据概览"
      data-testid="demo-overview"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-2 rounded-[14px] border border-[color-mix(in_oklab,var(--color-warning)_24%,transparent)] bg-[var(--color-warning-soft)]/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <DemoBadge className="shrink-0" />
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
            {DEMO_DATA_NOTE}
          </p>
        </div>
        <p className="shrink-0 pl-1 text-[11px] text-muted-foreground sm:pl-3">
          {DEMO_DATA_SNAPSHOT_LABEL}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="全平台粉丝"
          value={formatFull(data.fansTotal)}
          hint={`近 ${data.days} 天 ${formatSigned(data.fansGrowth)}（较期初 +${fansGrowthRate.toFixed(1)}%）`}
          icon={<Users className="size-4" aria-hidden="true" />}
          sparkline={{
            values: data.fanSeries.map((point) => point.value),
            label: `近 ${data.days} 天粉丝增长迷你趋势`,
          }}
        />
        <KpiCard
          label="播放 / 阅读"
          value={formatCompact(data.viewsTotal)}
          hint={`较上一周期 ${data.viewsGrowthRate >= 0 ? "+" : ""}${data.viewsGrowthRate}%`}
          icon={<Eye className="size-4" aria-hidden="true" />}
        />
        <KpiCard
          label="互动率"
          value={`${data.engagementRate}%`}
          hint={`较上一周期 +${data.engagementDelta} 个百分点`}
          icon={<Heart className="size-4" aria-hidden="true" />}
        />
        <KpiCard
          label="发布内容"
          value={`${data.posts} 篇`}
          hint={`其中 ${data.days === 7 ? 2 : 5} 条为视频 / 口播内容`}
          icon={<FileText className="size-4" aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
        <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">粉丝增长趋势</h2>
                <DemoBadge />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {data.rangeLabel} · 当前全平台粉丝 {formatFull(data.fansTotal)} · 悬停或使用左右方向键查看每日数据
              </p>
            </div>
            <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-brand-ink)] tabular-nums">
              {formatSigned(data.fansGrowth)} / {data.days} 天
            </span>
          </div>
          <DemoFanChart points={data.fanSeries} />
        </article>

        <div className="flex min-w-0 flex-col gap-4">
          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold tracking-tight">平台粉丝分布</h2>
              <DemoBadge />
            </div>
            <ul className="flex flex-col gap-3">
              {data.platforms.map((platform) => {
                const share = platformShare(platform, totalFollowers);
                return (
                  <li key={platform.platformId} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{platform.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatFull(platform.followers)} · {share.toFixed(1)}%
                      </span>
                    </div>
                    <ProgressBar percent={share} />
                    <p className="text-[11px] text-muted-foreground">
                      30 日净增 {formatSigned(platform.growth30d)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </article>

          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold tracking-tight">粉丝画像</h2>
              <DemoBadge />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold text-muted-foreground">年龄分布</h3>
                <ul className="flex flex-col gap-2">
                  {data.ageBreakdown.map((item) => (
                    <li key={item.label} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span>{item.label}</span>
                        <span className="text-muted-foreground tabular-nums">{item.value}%</span>
                      </div>
                      <ProgressBar percent={item.share} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold text-muted-foreground">城市分布 Top 5</h3>
                <ul className="flex flex-col gap-2">
                  {data.cityBreakdown.map((item) => (
                    <li key={item.label} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span>{item.label}</span>
                        <span className="text-muted-foreground tabular-nums">{item.value}%</span>
                      </div>
                      <ProgressBar percent={item.share} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
        <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight">内容表现 Top 5</h2>
              <DemoBadge />
            </div>
            <span className="text-xs text-muted-foreground">按播放 / 阅读排序</span>
          </div>
          <ul className="flex flex-col divide-y divide-border/60">
            {data.topContent.map((item, index) => (
              <li
                key={item.id}
                className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                      index < 3
                        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                        : "bg-[var(--color-surface-muted)] text-muted-foreground"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-medium leading-snug">{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/55 px-2 py-0.5">
                        {item.platformName}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Eye className="size-3" aria-hidden="true" />
                        {formatCompact(item.views)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Heart className="size-3" aria-hidden="true" />
                        {formatCompact(item.interactions)}
                      </span>
                      <span className="tabular-nums">互动率 {item.engagementRate}%</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3 pl-9 text-xs sm:pl-0 sm:text-right">
                  <div className="flex flex-col">
                    <span className="text-[11px] text-muted-foreground">涨粉</span>
                    <span className="font-semibold tabular-nums">
                      {formatSigned(item.followerGain)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </article>

        <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Lightbulb className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-tight">运营提示</h2>
            <DemoBadge label="演示建议" />
          </div>
          <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-muted-foreground">
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              25–34 岁人群占比约 46%，标题可优先使用具体场景与可执行清单。
            </li>
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              口播类内容互动率更高，可把本周高收藏图文改写为 60 秒口播版本。
            </li>
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              小红书贡献约 37.8% 粉丝，保持每周 3 篇图文节奏并观察收藏率变化。
            </li>
          </ul>
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <Link
              href="/projects/new"
              className="inline-flex h-8 items-center rounded-[14px] bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-[color-mix(in_oklab,var(--color-brand-fill)_92%,black)]"
            >
              写下一篇内容
            </Link>
            <Link
              href="/reports"
              className="inline-flex h-8 items-center rounded-[14px] border border-border/70 bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-[var(--color-fill-2)]"
            >
              查看周报
            </Link>
          </div>
        </article>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <Bookmark className="size-3" aria-hidden="true" />
        <MessageCircle className="size-3" aria-hidden="true" />
        <Share2 className="size-3" aria-hidden="true" />
        <span>演示数据仅用于界面预览，不写入本地数据库，也不代表真实平台表现。</span>
      </div>
    </section>
  );
}
