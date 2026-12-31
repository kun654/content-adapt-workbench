import type { Metadata } from "next";
import Link from "next/link";
import { DemoModeNotice } from "@/components/layout/demo-mode-notice";
import { PageHeader } from "@/components/layout/page-header";
import { PendingPanel } from "@/components/layout/pending-panel";
import { HotTabs } from "@/components/hot/hot-tabs";
import { NewsBoard } from "@/components/hot/news-board";
import {
  DEMO_HOT_SNAPSHOT_LABEL,
  DEMO_NEWS_ITEMS,
} from "@/components/hot/demo-hot-data";
import { buttonVariants } from "@/components/ui/button";
import { getSpaceMode } from "@/lib/shared/space-mode-server";

export const metadata: Metadata = {
  title: "平台新闻 · 创作工作台",
};

export default async function HotNewsPage() {
  const spaceMode = await getSpaceMode();
  const showDemo = spaceMode === "demo";

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          title="热点"
          description={
            showDemo
              ? "过去 24 小时赛道热榜，与影响创作的平台政策、行业新闻"
              : "关注平台规则、创作趋势、商业化与 AI 工具动态。行业新闻待接入真实资讯源，可先使用选题研究。"
          }
          actions={
            showDemo ? (
              <p className="text-xs text-muted-foreground">{DEMO_HOT_SNAPSHOT_LABEL}</p>
            ) : undefined
          }
        />

        <HotTabs showFavoritesCount={showDemo} />

        {showDemo ? (
          <>
            <DemoModeNotice />
            <NewsBoard items={DEMO_NEWS_ITEMS} />
          </>
        ) : (
          <PendingPanel
            title="平台新闻待接入"
            description="行业新闻、分类筛选与本周关键词需要接入 RSS 或新闻数据源后展示；不展示模拟资讯。"
            items={["平台新闻列表", "分类筛选", "本周关键词", "资讯消化与选题联动"]}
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
