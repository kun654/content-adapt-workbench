import type { Metadata } from "next";
import Link from "next/link";
import { DashboardPlatforms } from "@/components/dashboard/dashboard-platforms";
import { DashboardQueue } from "@/components/dashboard/dashboard-queue";
import { DashboardRecent } from "@/components/dashboard/dashboard-recent";
import { DashboardTraffic } from "@/components/dashboard/dashboard-traffic";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SiteHeader } from "@/components/ui/site-header";
import { PLATFORMS } from "@/lib/content/platforms";
import { listPlatformVariantCounts } from "@/lib/content/service";
import { listProjects } from "@/lib/projects/service";
import { listDueReminders } from "@/lib/publish/reminders";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { formatDateKeyLabel } from "@/lib/shared/format";
import { addDaysToDateKey, toDateKey } from "@/lib/shared/time";
import { getDashboardTraffic, parseTrafficRangeDays } from "@/lib/traffic/service";
import { getDateKeyRangeBounds } from "@/lib/traffic/summary";

export const metadata: Metadata = {
  title: "首页 · 创作工作台",
};

export default async function HomePage({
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

  const [projects, variantCounts, reminders, queueEntries, traffic] = await Promise.all([
    listProjects(),
    listPlatformVariantCounts(),
    listDueReminders(now),
    listCalendarEntries({ start: queueBounds.start, end: queueBounds.end }),
    getDashboardTraffic(days, now),
  ]);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader active="dashboard" />

      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <Card className="glass-surface-strong border-0 bg-transparent p-0 shadow-none">
          <div className="flex flex-col gap-4 px-5 py-5 sm:px-6 sm:py-6">
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                今天 {formatDateKeyLabel(todayKey)} · 本地单用户工作台
              </p>
              <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[32px] sm:leading-[38px]">
                首页仪表盘
              </h1>
              <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
                快速查看最近内容、各平台排期与混合来源流量汇总。连接器不可用时，可继续通过 CSV
                兜底导入或演示数据体验全部页面；所有数字都来自本地流量记录，不调用模型。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/projects/new" className={buttonVariants({ size: "sm" })}>
                新建内容项目
              </Link>
              <Link
                href="/calendar"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                发布日历
              </Link>
              <Link
                href="/reports"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                周报
              </Link>
              <Link
                href="/settings/data"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                数据源与导入
              </Link>
              <Link
                href="/settings/connections"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                连接设置
              </Link>
            </div>
          </div>
        </Card>

        <DashboardTraffic summary={traffic} days={days} />

        <DashboardPlatforms
          platforms={PLATFORMS}
          variantCounts={variantCounts}
          queueEntries={queueEntries}
          days={days}
        />

        <DashboardQueue reminders={reminders} queueEntries={queueEntries} days={days} />

        <DashboardRecent projects={projects.slice(0, 5)} />
      </main>
    </div>
  );
}
