import type { Metadata } from "next";
import Link from "next/link";
import { Hash } from "lucide-react";
import { DemoModeNotice } from "@/components/layout/demo-mode-notice";
import { PageHeader } from "@/components/layout/page-header";
import { PendingPanel } from "@/components/layout/pending-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { HOT_TABS } from "@/components/layout/nav";
import { NewsBoard } from "@/components/hot/news-board";
import {
  DEMO_HOT_SNAPSHOT_LABEL,
  DEMO_NEWS_ITEMS,
  DEMO_NEWS_KEYWORDS,
} from "@/components/hot/demo-hot-data";
import { buttonVariants } from "@/components/ui/button";
import { getSpaceMode } from "@/lib/shared/space-mode-server";

export const metadata: Metadata = {
  title: "行业新闻 · 创作工作台",
};

export default async function HotNewsPage() {
  const spaceMode = await getSpaceMode();
  const showDemo = spaceMode === "demo";

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          title="行业新闻"
          description={
            showDemo
              ? "关注平台规则、创作趋势、商业化与 AI 工具动态，把行业变化转成选题方向。"
              : "关注平台规则、创作趋势、商业化与 AI 工具动态。行业新闻待接入真实资讯源，可先使用选题研究。"
          }
        />

        <SectionTabs items={HOT_TABS} ariaLabel="热点导航" />

        {showDemo ? (
          <>
            <DemoModeNotice />
            <p className="text-xs text-muted-foreground">{DEMO_HOT_SNAPSHOT_LABEL}</p>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px] xl:items-start">
              <NewsBoard items={DEMO_NEWS_ITEMS} />
              <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6">
                <article className="flex min-w-0 flex-col gap-3 rounded-[4px] border border-border bg-card p-4 shadow-[var(--shadow-card)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Hash className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
                    <h2 className="text-base font-bold tracking-tight">本周关键词</h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DEMO_NEWS_KEYWORDS.map((keyword) => (
                      <span
                        key={keyword}
                        className="rounded-[3px] bg-[var(--color-brand-soft)]/60 px-2.5 py-1 text-xs text-[var(--color-brand-ink)]"
                      >
                        #{keyword}
                      </span>
                    ))}
                  </div>
                </article>
                <article className="flex min-w-0 flex-col gap-2 rounded-[4px] border border-border bg-card p-4 shadow-[var(--shadow-card)]">
                  <h2 className="text-base font-bold tracking-tight">沉淀选题</h2>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    把有价值的资讯方向保存进灵感池，关联赛道后再转为内容项目。
                  </p>
                  <Link
                    href="/research"
                    className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}
                  >
                    查看选题研究
                  </Link>
                </article>
              </aside>
            </div>
          </>
        ) : (
          <PendingPanel
            title="行业新闻待接入"
            description="行业新闻、分类筛选与本周关键词需要接入 RSS 或新闻数据源后展示；不展示模拟资讯。"
            items={["行业新闻列表", "分类筛选", "本周关键词", "资讯消化与选题联动"]}
            action={
              <Link href="/research" className={buttonVariants({ size: "sm" })}>
                查看选题研究
              </Link>
            }
          />
        )}
      </main>
    </div>
  );
}
