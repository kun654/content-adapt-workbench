import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DATA_TABS } from "@/components/layout/nav";
import { DemoModeNotice } from "@/components/layout/demo-mode-notice";
import { DemoOverview } from "@/components/dashboard/demo-overview";
import { RealDataOverview } from "@/components/dashboard/real-overview";
import { getDemoDashboardData } from "@/components/dashboard/demo-data";
import { buildDemoDashboardModel } from "@/components/dashboard/demo-model";
import { buildRealDashboardModel } from "@/lib/dashboard/real-model";
import { getSpaceMode } from "@/lib/shared/space-mode-server";
import { addDaysToDateKey, toDateKey } from "@/lib/shared/time";
import {
  getRecentDateRange,
  listTrafficSummaryRecordsInRange,
  parseTrafficRangeDays,
} from "@/lib/traffic/service";
import { summarizeTraffic } from "@/lib/traffic/summary";

export const metadata: Metadata = {
  title: "数据 · 创作工作台",
};

function rangeLinkClass(isActive: boolean): string {
  return `relative inline-flex min-h-8 items-center px-3 text-[13px] font-medium transition-colors duration-[var(--motion-duration-fast)] ${
    isActive
      ? "font-semibold text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:bg-[var(--color-brand)] after:content-['']"
      : "text-muted-foreground hover:text-foreground"
  }`;
}

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const query = await searchParams;
  const days = parseTrafficRangeDays(query.range);
  const spaceMode = await getSpaceMode();
  const demo = spaceMode === "demo" ? getDemoDashboardData(days) : null;
  const demoConclusions =
    spaceMode === "demo" ? buildDemoDashboardModel(days).conclusions : null;
  const now = new Date();
  let real = null;
  if (spaceMode === "real") {
    const { startKey, endKey } = getRecentDateRange(days, now);
    const sixtyStartKey = addDaysToDateKey(toDateKey(now), -59);
    const records = (
      await listTrafficSummaryRecordsInRange(sixtyStartKey, toDateKey(now))
    ).filter((record) => record.source !== "demo");
    real = {
      summary: summarizeTraffic(records, { startKey, endKey }),
      model: buildRealDashboardModel(records, days, now),
    };
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          title="数据"
          description={
            spaceMode === "demo"
              ? "查看演示空间的数据概览与内容表现。"
              : "查看我的账号真实流量、平台表现与内容数据。"
          }
          actions={
            <div
              role="group"
              aria-label="数据统计区间"
              className="flex items-center gap-1 border-b border-border"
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
          }
        />

        <SectionTabs items={DATA_TABS} ariaLabel="数据导航" />

        {spaceMode === "demo" && demo ? (
          <>
            <DemoModeNotice />
            <DemoOverview data={demo} conclusions={demoConclusions ?? []} />
          </>
        ) : real ? (
          <RealDataOverview summary={real.summary} model={real.model} days={days} />
        ) : null}
      </main>
    </div>
  );
}
