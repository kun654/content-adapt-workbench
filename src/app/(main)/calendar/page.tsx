import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import {
  CalendarWorkspace,
} from "@/components/publish/calendar-workspace";
import type { CalendarEntryView } from "@/components/publish/calendar-grid";
import { assetFileUrl, listProjectCoverAssets } from "@/lib/assets/service";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listProjects } from "@/lib/projects/service";
import { getMonthCalendar, getTodayDateKey, getWeekCalendar } from "@/lib/publish/calendar";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { receiptStatusLabel } from "@/lib/publish/types";
import { getAutomationSettings, runDueAutomation } from "@/lib/publish/automation";
import { formatDateTime } from "@/lib/shared/format";
import { receiptStatusToUnified } from "@/lib/shared/platform-theme";
import { toDateKey } from "@/lib/shared/time";
import { isValidDateKey } from "@/lib/shared/time";

export const metadata: Metadata = {
  title: "日历 · 创作工作台",
};

function currentTimeMs(): number {
  return Date.now();
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    date?: string | string[];
    drawer?: string | string[];
  }>;
}) {
  const query = await searchParams;
  await runDueAutomation().catch(() => undefined);
  const view = query.view === "week" ? "week" : "month";
  const todayKey = getTodayDateKey();
  const requestedDate = typeof query.date === "string" ? query.date : "";
  const anchorDateKey = isValidDateKey(requestedDate) ? requestedDate : todayKey;
  const calendar =
    view === "week" ? getWeekCalendar(anchorDateKey) : getMonthCalendar(anchorDateKey);
  const [entries, projects, covers, automationSettings] = await Promise.all([
    listCalendarEntries({ start: calendar.start, end: calendar.end }),
    listProjects(),
    listProjectCoverAssets(),
    getAutomationSettings(),
  ]);
  const now = currentTimeMs();
  const entryViews: CalendarEntryView[] = entries.map((entry) => {
    const unifiedStatus = receiptStatusToUnified(
      entry.receiptStatus,
      entry.scheduledAt,
      now,
    );
    const cover = covers.get(entry.projectId);
    return {
      id: entry.id,
      projectId: entry.projectId,
      projectTitle: entry.projectTitle,
      platform: entry.platform,
      platformName: getPlatformConfig(entry.platform)?.name ?? entry.platform,
      timeLabel: new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Shanghai",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(entry.scheduledAt),
      dateTimeLabel: formatDateTime(entry.scheduledAt),
      dateKey: toDateKey(entry.scheduledAt),
      receiptStatus: entry.receiptStatus,
      receiptStatusLabel: receiptStatusLabel(entry.receiptStatus),
      unifiedStatus,
      autoPublish: entry.autoPublish,
      coverUrl: cover ? assetFileUrl(entry.projectId, cover.id) : undefined,
    };
  });

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          title="日历"
          description="查看排期与当天议程，右侧管理发布自动化。"
        />
        <CalendarWorkspace
          key={`${view}-${anchorDateKey}-${query.drawer === "1" ? "open" : "closed"}`}
          view={view}
          anchorDateKey={anchorDateKey}
          entries={entryViews}
          projects={projects.map((project) => ({ id: project.id, title: project.title }))}
          automationSettings={automationSettings}
          initialDrawerOpen={query.drawer === "1"}
        />
      </main>
    </div>
  );
}
