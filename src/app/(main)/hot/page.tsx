import type { Metadata } from "next";
import Link from "next/link";
import { DemoModeNotice } from "@/components/layout/demo-mode-notice";
import { PageHeader } from "@/components/layout/page-header";
import { PendingPanel } from "@/components/layout/pending-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { HOT_TABS } from "@/components/layout/nav";
import { HotBoard } from "@/components/hot/hot-board";
import {
  DEMO_HOT_ITEMS,
  DEMO_HOT_PLATFORMS,
  DEMO_HOT_SNAPSHOT_LABEL,
} from "@/components/hot/demo-hot-data";
import { buttonVariants } from "@/components/ui/button";
import { getSpaceMode } from "@/lib/shared/space-mode-server";

export const metadata: Metadata = {
  title: "热点 · 创作工作台",
};

export default async function HotPage() {
  const spaceMode = await getSpaceMode();
  const showDemo = spaceMode === "demo";
  const newCount = DEMO_HOT_ITEMS.filter((item) => item.trend === "new").length;
  const risingCount = DEMO_HOT_ITEMS.filter((item) => item.trend === "rising").length;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          title="热点"
          description={
            showDemo
              ? `${DEMO_HOT_ITEMS.length} 条热榜 · ${risingCount} 个上升 · ${newCount} 个新上榜 · 覆盖 ${DEMO_HOT_PLATFORMS.length} 个平台`
              : "聚合多平台热榜与行业新闻，快速找到适合你赛道的选题方向。"
          }
        />

        <SectionTabs items={HOT_TABS} ariaLabel="热点导航" />

        {showDemo ? (
          <>
            <DemoModeNotice />
            <p className="text-xs text-muted-foreground">{DEMO_HOT_SNAPSHOT_LABEL}</p>
            <HotBoard items={DEMO_HOT_ITEMS} />
          </>
        ) : (
          <PendingPanel
            title="聚合热榜待接入"
            description="多平台热榜需要接入公开数据源后展示；不抓取平台原生热榜，也不展示模拟数据。可先使用选题研究。"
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
