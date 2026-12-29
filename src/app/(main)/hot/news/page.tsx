import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Hash, Newspaper } from "lucide-react";
import { DemoBadge } from "@/components/layout/demo-badge";
import { PageHeader } from "@/components/layout/page-header";
import { PendingBadge, PendingPanel } from "@/components/layout/pending-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { HOT_TABS } from "@/components/layout/nav";
import { NewsBoard } from "@/components/hot/news-board";
import {
  DEMO_NEWS_ITEMS,
  DEMO_NEWS_KEYWORDS,
  DEMO_NEWS_NOTE,
  DEMO_NEWS_STEPS,
  DEMO_HOT_SNAPSHOT_LABEL,
} from "@/components/hot/demo-hot-data";
import { buttonVariants } from "@/components/ui/button";
import { isDemoSectionsEnabled } from "@/lib/shared/demo-mode";

export const metadata: Metadata = {
  title: "行业新闻 · 创作工作台",
};

export default function HotNewsPage() {
  const showDemo = isDemoSectionsEnabled();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="热点"
          title="行业新闻"
          badge={showDemo ? <DemoBadge label="演示新闻" /> : <PendingBadge />}
          description={
            showDemo
              ? "关注平台规则、创作趋势、商业化与 AI 工具动态，把行业变化转成可执行的选题方向。当前资讯为界面演示用模拟内容，不代表真实新闻或平台公告。"
              : "关注平台规则、创作趋势、商业化与 AI 工具动态，把行业变化转成可执行的选题方向。行业新闻待接入真实资讯源，可先使用选题研究的搜索与灵感池能力。"
          }
          actions={
            <Link
              href="/hot"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              返回热榜聚合
            </Link>
          }
        />

        <SectionTabs items={HOT_TABS} ariaLabel="热点导航" />

        {showDemo ? (
          <NewsDemoContent />
        ) : (
          <PendingPanel
            title="行业新闻待接入"
            description="行业新闻、分类筛选与本周关键词需要接入 RSS 或新闻数据源后展示；不展示模拟资讯。"
            items={["行业新闻列表", "分类筛选", "本周关键词", "资讯消化与选题联动"]}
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

function NewsDemoContent() {
  return (
    <>
      <div className="flex flex-col gap-2 rounded-[14px] border border-[color-mix(in_oklab,var(--color-warning)_24%,transparent)] bg-[var(--color-warning-soft)]/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <DemoBadge className="shrink-0" />
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
            {DEMO_NEWS_NOTE}
          </p>
        </div>
        <p className="shrink-0 pl-1 text-[11px] text-muted-foreground sm:pl-3">
          {DEMO_HOT_SNAPSHOT_LABEL}
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <NewsBoard items={DEMO_NEWS_ITEMS} />

        <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6">
          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center gap-2">
              <Hash className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
              <h2 className="text-base font-bold tracking-tight">本周关键词</h2>
              <DemoBadge />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_NEWS_KEYWORDS.map((keyword) => (
                <span
                  key={keyword}
                  className="rounded-full bg-[var(--color-brand-soft)]/60 px-2.5 py-1 text-xs text-[var(--color-brand-ink)]"
                >
                  #{keyword}
                </span>
              ))}
            </div>
          </article>

          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center gap-2">
              <Newspaper className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
              <h2 className="text-base font-bold tracking-tight">如何消化一条资讯</h2>
            </div>
            <ol className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
              {DEMO_NEWS_STEPS.map((step, index) => (
                <li key={step} className="flex gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-muted)] text-[11px] font-semibold text-foreground">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </article>

          <article className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
            <div className="flex flex-wrap items-center gap-2">
              <Compass className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
              <h2 className="text-base font-bold tracking-tight">下一步</h2>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              把有价值的资讯方向保存进灵感池，关联赛道后再转为内容项目。
            </p>
            <Link
              href="/research"
              className={buttonVariants({ size: "sm", className: "w-fit" })}
            >
              去选题研究
            </Link>
          </article>
        </aside>
      </div>
    </>
  );
}
