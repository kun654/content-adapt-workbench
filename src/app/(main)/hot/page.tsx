import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Compass, Flame, Layers, Radio, Sparkles } from "lucide-react";
import { DemoBadge } from "@/components/layout/demo-badge";
import { PageHeader } from "@/components/layout/page-header";
import { PendingBadge, PendingPanel } from "@/components/layout/pending-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { HOT_TABS } from "@/components/layout/nav";
import { HotBoard } from "@/components/hot/hot-board";
import {
  DEMO_HOT_CLUSTERS,
  DEMO_HOT_INSIGHTS,
  DEMO_HOT_ITEMS,
  DEMO_HOT_NOTE,
  DEMO_HOT_PLATFORMS,
  DEMO_HOT_SNAPSHOT_LABEL,
} from "@/components/hot/demo-hot-data";
import { buttonVariants } from "@/components/ui/button";
import { isDemoSectionsEnabled } from "@/lib/shared/demo-mode";

export const metadata: Metadata = {
  title: "热点 · 创作工作台",
};

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
}) {
  return (
    <article className="flex min-w-0 items-start gap-3 rounded-[20px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-xl leading-none font-bold tracking-tight tabular-nums">
          {value}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
      </div>
    </article>
  );
}

export default function HotPage() {
  const showDemo = isDemoSectionsEnabled();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="热点"
          title="热点"
          badge={showDemo ? <DemoBadge label="演示热榜" /> : <PendingBadge />}
          description={
            showDemo
              ? "聚合多平台热榜与行业新闻，快速找到适合你赛道的选题方向。当前热榜为界面演示用模拟数据，不联网抓取、不代表真实平台榜单。"
              : "聚合多平台热榜与行业新闻，快速找到适合你赛道的选题方向。聚合热榜待接入公开数据源，可先使用选题研究的搜索与灵感池能力。"
          }
        />

        <SectionTabs items={HOT_TABS} ariaLabel="热点导航" />

        {showDemo ? (
          <HotDemoContent />
        ) : (
          <PendingPanel
            title="聚合热榜待接入"
            description="多平台热榜与跨平台热议需要接入公开数据源后展示；不抓取平台原生热榜，也不展示模拟数据。"
            items={["多平台热榜聚合", "平台筛选与快照时间", "跨平台热议", "选题提示"]}
            action={
              <Link href="/research" className={buttonVariants({ size: "sm" })}>
                去选题研究
              </Link>
            }
          />
        )}
      </main>
    </div>
  );
}

function HotDemoContent() {
  const newCount = DEMO_HOT_ITEMS.filter((item) => item.trend === "new").length;
  const hotCount = DEMO_HOT_ITEMS.filter((item) => item.trend === "rising").length;
  const platformNameById = new Map(DEMO_HOT_PLATFORMS.map((item) => [item.id, item.name]));

  return (
    <>
      <div className="flex flex-col gap-2 rounded-[18px] border border-[color-mix(in_oklab,var(--color-warning)_24%,transparent)] bg-[var(--color-warning-soft)]/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <DemoBadge className="shrink-0" />
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
            {DEMO_HOT_NOTE}
          </p>
        </div>
        <p className="shrink-0 pl-1 text-[11px] text-muted-foreground sm:pl-3">
          {DEMO_HOT_SNAPSHOT_LABEL}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="样例上榜条目"
          value={`${DEMO_HOT_ITEMS.length} 条`}
          hint="用于预览聚合热榜的列表与筛选"
          icon={<Flame className="size-4" aria-hidden="true" />}
        />
        <StatCard
          label="上升话题"
          value={`${hotCount} 个`}
          hint="模拟热度较上一快照上升"
          icon={<Radio className="size-4" aria-hidden="true" />}
        />
        <StatCard
          label="新上榜"
          value={`${newCount} 个`}
          hint="适合快速判断选题时效"
          icon={<Sparkles className="size-4" aria-hidden="true" />}
        />
        <StatCard
          label="覆盖平台"
          value={`${DEMO_HOT_PLATFORMS.length} 个`}
          hint="微博 / 抖音 / 小红书 / 知乎 / B站 / 百度"
          icon={<Layers className="size-4" aria-hidden="true" />}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <HotBoard items={DEMO_HOT_ITEMS} />

        <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6">
          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold tracking-tight">跨平台热议</h2>
              <DemoBadge />
            </div>
            <ul className="flex flex-col gap-3">
              {DEMO_HOT_CLUSTERS.map((cluster) => (
                <li
                  key={cluster.id}
                  className="flex flex-col gap-1.5 rounded-[16px] border border-border/60 bg-[var(--color-surface-muted)]/35 p-3"
                >
                  <p className="text-sm font-semibold leading-snug">{cluster.title}</p>
                  <div className="flex flex-wrap gap-1">
                    {cluster.platformIds.map((platformId) => (
                      <span
                        key={platformId}
                        className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-[10px] text-muted-foreground"
                      >
                        {platformNameById.get(platformId) ?? platformId}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {cluster.note}
                  </p>
                </li>
              ))}
            </ul>
          </article>

          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center gap-2">
              <Compass className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
              <h2 className="text-base font-bold tracking-tight">选题提示</h2>
              <DemoBadge label="演示建议" />
            </div>
            <ul className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
              {DEMO_HOT_INSIGHTS.map((insight) => (
                <li
                  key={insight}
                  className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5"
                >
                  {insight}
                </li>
              ))}
            </ul>
            <Link
              href="/research"
              className={buttonVariants({ size: "sm", className: "w-fit" })}
            >
              去选题研究沉淀灵感
            </Link>
          </article>
        </aside>
      </div>
    </>
  );
}
