import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, FileText, RefreshCw } from "lucide-react";
import { DashboardPlatforms } from "@/components/dashboard/dashboard-platforms";
import { DashboardQueue } from "@/components/dashboard/dashboard-queue";
import { DashboardTraffic } from "@/components/dashboard/dashboard-traffic";
import { getDemoDashboardData } from "@/components/dashboard/demo-data";
import { DemoOverview } from "@/components/dashboard/demo-overview";
import { DemoBadge } from "@/components/layout/demo-badge";
import { PageHeader } from "@/components/layout/page-header";
import { PendingBadge, PendingPanel } from "@/components/layout/pending-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DATA_TABS } from "@/components/layout/nav";
import { buttonVariants } from "@/components/ui/button";
import { PLATFORMS } from "@/lib/content/platforms";
import { listPlatformVariantCounts } from "@/lib/content/service";
import { listDueReminders } from "@/lib/publish/reminders";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { isDemoSectionsEnabled } from "@/lib/shared/demo-mode";
import { addDaysToDateKey, toDateKey } from "@/lib/shared/time";
import { getDashboardTraffic, parseTrafficRangeDays } from "@/lib/traffic/service";
import { getDateKeyRangeBounds } from "@/lib/traffic/summary";

export const metadata: Metadata = {
  title: "数据大屏 · 创作工作台",
};

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const query = await searchParams;
  const days = parseTrafficRangeDays(query.range);
  const now = new Date();
  const todayKey = toDateKey(now);
  const queueEndKey = addDaysToDateKey(todayKey, days - 1);
  const queueBounds = getDateKeyRangeBounds(todayKey, queueEndKey);

  const [variantCounts, reminders, queueEntries, traffic] = await Promise.all([
    listPlatformVariantCounts(),
    listDueReminders(now),
    listCalendarEntries({ start: queueBounds.start, end: queueBounds.end }),
    getDashboardTraffic(days, now),
  ]);
  const showDemo = isDemoSectionsEnabled();
  const demo = showDemo ? getDemoDashboardData(days) : null;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="数据"
          title="数据大屏"
          badge={showDemo ? <DemoBadge label="含演示数据" /> : <PendingBadge label="分析区待接入" />}
          description={
            showDemo
              ? "集中查看粉丝增长、平台分布、内容表现与本地流量记录。粉丝、互动与画像为界面演示数据；下方「流量汇总」来自本地数据库真实记录。"
              : "集中查看本地数据库真实流量记录、平台排期与发布队列。粉丝增长、播放 / 阅读趋势、平台卡片与粉丝画像、Top 内容等分析区待接入真实数据源，不展示模拟数据。"
          }
          actions={
            <>
              <Link
                href="/reports"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <FileText className="size-4" aria-hidden="true" />
                生成本周周报
              </Link>
              <Link
                href="/settings/data"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                数据源与导入
              </Link>
            </>
          }
        />

        <SectionTabs items={DATA_TABS} ariaLabel="数据导航" />

        {demo ? (
          <DemoOverview data={demo} />
        ) : (
          <PendingPanel
            title="粉丝与内容分析待接入"
            description="粉丝增长、播放 / 阅读趋势、平台卡片与粉丝画像、Top 内容与运营提示需要接入真实账号数据后展示；当前不展示模拟数据，下方「流量汇总」为真实记录。"
            items={["粉丝增长趋势", "播放 / 阅读趋势", "平台卡片与粉丝画像", "Top 5 内容", "运营提示"]}
          />
        )}

        <div className="flex flex-col gap-2 border-t border-border/60 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <BarChart3 className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
            <h2 className="text-xl font-bold tracking-tight">本地流量与发布</h2>
            <span className="inline-flex w-fit items-center gap-1 rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              真实记录
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            来自本机数据库的项目排期、发布队列与流量记录，可按 7 天或 30 天切换。
          </p>
        </div>

        <DashboardTraffic summary={traffic} days={days} />

        <DashboardPlatforms
          platforms={PLATFORMS}
          variantCounts={variantCounts}
          queueEntries={queueEntries}
          days={days}
        />

        <DashboardQueue reminders={reminders} queueEntries={queueEntries} days={days} />
      </main>
    </div>
  );
}
