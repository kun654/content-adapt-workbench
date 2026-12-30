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
import { CountUpNumber } from "./count-up-number";
import { DemoPlatformCards } from "./demo-platform-cards";
import { DemoTrendChart } from "./demo-trend-chart";
import {
  DEMO_DATA_NOTE,
  DEMO_DATA_SNAPSHOT_LABEL,
  type DemoDashboardData,
} from "./demo-data";

function formatFull(value: number): string {
  return value.toLocaleString("zh-CN");
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : ""}${formatFull(value)}`;
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  testId,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
  testId?: string;
}) {
  return (
    <article
      data-testid={testId}
      className="dashboard-card group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-[22px] border border-border/70 bg-card/95 p-5"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-[radial-gradient(circle,var(--color-brand-soft),transparent_68%)] opacity-80 transition-transform duration-300 group-hover:scale-110"
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)] ring-1 ring-[color-mix(in_oklab,var(--color-brand)_16%,transparent)]"
        >
          {icon}
        </span>
      </div>
      <div className="relative flex items-end">{value}</div>
      <p className="relative text-xs leading-relaxed text-muted-foreground">{hint}</p>
    </article>
  );
}

function TrendHeroCard({
  title,
  label,
  value,
  badge,
  hint,
  icon,
  chart,
  testId,
}: {
  title: string;
  label: string;
  value: ReactNode;
  badge: string;
  hint: string;
  icon: ReactNode;
  chart: ReactNode;
  testId?: string;
}) {
  return (
    <article
      data-testid={testId}
      className="dashboard-card group relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-[22px] border border-border/70 bg-card/95 p-4 sm:p-5"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-14 size-40 rounded-full bg-[radial-gradient(circle,var(--color-brand-soft),transparent_68%)] opacity-90 transition-transform duration-300 group-hover:scale-110"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            <DemoBadge />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        </div>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)] ring-1 ring-[color-mix(in_oklab,var(--color-brand)_16%,transparent)]"
        >
          {icon}
        </span>
      </div>
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {value}
        </div>
        <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-brand-ink)] tabular-nums">
          {badge}
        </span>
      </div>
      <div className="relative">{chart}</div>
    </article>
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

      <div className="grid gap-4 xl:grid-cols-2">
        <TrendHeroCard
          testId="demo-kpi-card-fans"
          title="粉丝增长趋势"
          label="全平台粉丝总量"
          value={
            <CountUpNumber
              value={data.fansTotal}
              testId="demo-kpi-fans"
              className="text-[38px] leading-none font-bold tracking-[-0.03em] sm:text-[44px]"
            />
          }
          badge={`${formatSigned(data.fansGrowth)} / ${data.days} 天`}
          hint={`${data.rangeLabel} 较期初 +${fansGrowthRate.toFixed(1)}% · 悬停或使用左右方向键查看每日数据`}
          icon={<Users className="size-5" aria-hidden="true" />}
          chart={
            <DemoTrendChart
              points={data.fanSeries}
              title="粉丝增长趋势"
              metricName="粉丝"
              valueLabel="粉丝总数"
              deltaLabel="当日净增"
            />
          }
        />
        <TrendHeroCard
          testId="demo-kpi-card-views"
          title="播放 / 阅读趋势"
          label="全平台播放 / 阅读总量"
          value={
            <CountUpNumber
              value={data.viewsTotal}
              compact
              testId="demo-kpi-views"
              className="text-[38px] leading-none font-bold tracking-[-0.03em] sm:text-[44px]"
            />
          }
          badge={`较上一周期 ${data.viewsGrowthRate >= 0 ? "+" : ""}${data.viewsGrowthRate}%`}
          hint={`${data.rangeLabel} 每日播放 / 阅读变化 · 悬停或使用左右方向键查看每日数据`}
          icon={<Eye className="size-5" aria-hidden="true" />}
          chart={
            <DemoTrendChart
              points={data.viewsSeries}
              title="播放 / 阅读趋势"
              metricName="播放 / 阅读"
              valueLabel="播放 / 阅读"
              deltaLabel="较前一日"
            />
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <KpiCard
          testId="demo-kpi-card-engagement"
          label="互动率"
          value={
            <CountUpNumber
              value={data.engagementRate}
              decimals={1}
              suffix="%"
              testId="demo-kpi-engagement"
              className="text-[34px] leading-none font-bold tracking-[-0.03em] sm:text-[38px]"
            />
          }
          hint={`较上一周期 +${data.engagementDelta} 个百分点`}
          icon={<Heart className="size-4" aria-hidden="true" />}
        />
        <KpiCard
          testId="demo-kpi-card-posts"
          label="发布内容"
          value={
            <CountUpNumber
              value={data.posts}
              suffix=" 篇"
              testId="demo-kpi-posts"
              className="text-[34px] leading-none font-bold tracking-[-0.03em] sm:text-[38px]"
            />
          }
          hint={`其中 ${Math.max(1, Math.round(data.posts * 0.3))} 条为视频 / 口播内容`}
          icon={<FileText className="size-4" aria-hidden="true" />}
        />
      </div>

      <DemoPlatformCards platforms={data.platforms} totalFollowers={totalFollowers} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
        <article className="dashboard-card flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 sm:p-5">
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
                        <CountUpNumber
                          value={item.views}
                          compact
                          testId={index === 0 ? "demo-top-content-views" : undefined}
                        />
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Heart className="size-3" aria-hidden="true" />
                        <CountUpNumber value={item.interactions} compact />
                      </span>
                      <span className="tabular-nums">
                        互动率{" "}
                        <CountUpNumber value={item.engagementRate} decimals={1} suffix="%" />
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3 pl-9 text-xs sm:pl-0 sm:text-right">
                  <div className="flex flex-col">
                    <span className="text-[11px] text-muted-foreground">涨粉</span>
                    <span className="font-semibold tabular-nums">
                      <CountUpNumber value={item.followerGain} signed />
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </article>

        <article className="dashboard-card flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 sm:p-5">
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
