import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DATA_TABS } from "@/components/layout/nav";
import { DemoModeNotice } from "@/components/layout/demo-mode-notice";
import { DemoOverview } from "@/components/dashboard/demo-overview";
import { RealDataOverview } from "@/components/dashboard/real-overview";
import { getDemoDashboardData } from "@/components/dashboard/demo-data";
import { getSpaceMode } from "@/lib/shared/space-mode-server";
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
  return `relative min-h-8 min-w-11 rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition-colors duration-[var(--motion-duration-fast)] before:absolute before:-inset-x-1 before:-inset-y-[7px] before:content-[''] ${
    isActive
      ? "bg-[var(--segment-selected)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12),0_3px_8px_rgba(0,0,0,0.06)]"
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
  const now = new Date();
  let traffic = null;
  if (spaceMode === "real") {
    const { startKey, endKey } = getRecentDateRange(days, now);
    const records = await listTrafficSummaryRecordsInRange(startKey, endKey);
    traffic = summarizeTraffic(
      records.filter((record) => record.source !== "demo"),
      { startKey, endKey },
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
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
          }
        />

        <SectionTabs items={DATA_TABS} ariaLabel="数据导航" />

        {spaceMode === "demo" && demo ? (
          <>
            <DemoModeNotice />
            <DemoOverview data={demo} />
          </>
        ) : traffic ? (
          <RealDataOverview summary={traffic} days={days} />
        ) : null}
      </main>
    </div>
  );
}
