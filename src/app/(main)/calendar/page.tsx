import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { PUBLISH_TABS } from "@/components/layout/nav";
import { AddScheduleForm } from "@/components/publish/add-schedule-form";
import { CalendarGrid } from "@/components/publish/calendar-grid";
import { ScheduleEntryList } from "@/components/publish/schedule-entry-list";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getPlatformConfig } from "@/lib/content/platforms";
import {
  getMonthCalendar,
  getTodayDateKey,
  getWeekCalendar,
  groupEntriesByDate,
  shiftMonthAnchor,
  shiftWeekAnchor,
} from "@/lib/publish/calendar";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { receiptStatusLabel, type CalendarEntry } from "@/lib/publish/types";
import { listProjects } from "@/lib/projects/service";
import {
  formatDateTime,
  formatDateKeyWithWeekday,
  formatMonthLabel,
  formatTime,
  formatWeekRangeLabel,
} from "@/lib/shared/format";
import { isValidDateKey } from "@/lib/shared/time";

export const metadata: Metadata = {
  title: "发布日历 · 创作工作台",
};

type CalendarViewMode = "month" | "week";

function receiptChipClass(status: CalendarEntry["receiptStatus"]): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "partial") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-card text-muted-foreground";
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; date?: string | string[] }>;
}) {
  const query = await searchParams;
  const requestedView = typeof query.view === "string" ? query.view : "";
  const view: CalendarViewMode = requestedView === "week" ? "week" : "month";
  const todayKey = getTodayDateKey();
  const requestedDate = typeof query.date === "string" ? query.date : "";
  const anchorDateKey = isValidDateKey(requestedDate) ? requestedDate : todayKey;

  const calendar =
    view === "week"
      ? getWeekCalendar(anchorDateKey)
      : getMonthCalendar(anchorDateKey);
  const [entries, projects] = await Promise.all([
    listCalendarEntries({ start: calendar.start, end: calendar.end }),
    listProjects(),
  ]);
  const byDate = groupEntriesByDate(entries);
  const selectedEntries = byDate.get(anchorDateKey) ?? [];

  const rangeLabel =
    view === "week"
      ? formatWeekRangeLabel(calendar.startKey, calendar.endKey)
      : formatMonthLabel(anchorDateKey);
  const navigationUnit = view === "week" ? "周" : "月";
  const previousDateKey =
    view === "week"
      ? shiftWeekAnchor(anchorDateKey, -1)
      : shiftMonthAnchor(anchorDateKey, -1);
  const nextDateKey =
    view === "week"
      ? shiftWeekAnchor(anchorDateKey, 1)
      : shiftMonthAnchor(anchorDateKey, 1);

  const calendarHref = (dateKey: string, nextView: CalendarViewMode = view) =>
    `/calendar?view=${nextView}&date=${dateKey}`;

  const agendaDays = (
    view === "month"
      ? calendar.days.filter((dateKey) => dateKey.startsWith(calendar.monthKey))
      : calendar.days
  ).filter((dateKey) => (byDate.get(dateKey)?.length ?? 0) > 0);

  const viewLinkClass = (isActive: boolean) =>
    `relative min-h-8 min-w-11 rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition-colors duration-[var(--motion-duration-fast)] before:absolute before:-inset-x-1 before:-inset-y-[7px] before:content-[''] ${
      isActive
        ? "bg-[var(--segment-selected)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12),0_3px_8px_rgba(0,0,0,0.06)]"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="发布"
          title="发布日历"
          description="按平台安排内容排期、查看回执状态；时间按本地时区（Asia/Shanghai）展示。"
        />
        <SectionTabs items={PUBLISH_TABS} ariaLabel="发布导航" />

        <Card className="border-border/70 bg-card/95">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={calendarHref(previousDateKey)}
                aria-label={`上一${navigationUnit}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                ← 上一{navigationUnit}
              </Link>
              <Link
                href={calendarHref(todayKey)}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                今天
              </Link>
              <Link
                href={calendarHref(nextDateKey)}
                aria-label={`下一${navigationUnit}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                下一{navigationUnit} →
              </Link>
            </div>
            <h2 className="text-center text-lg font-semibold tracking-tight">
              {rangeLabel}
            </h2>
            <div
              role="group"
              aria-label="日历视图"
              className="flex items-center gap-[2px] rounded-[9px] bg-[var(--segment-track)] p-[2px]"
            >
              <Link
                href={calendarHref(anchorDateKey, "month")}
                aria-current={view === "month" ? "page" : undefined}
                className={viewLinkClass(view === "month")}
              >
                月视图
              </Link>
              <Link
                href={calendarHref(anchorDateKey, "week")}
                aria-current={view === "week" ? "page" : undefined}
                className={viewLinkClass(view === "week")}
              >
                周视图
              </Link>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <Card className="border-border/70 bg-card/95">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>新建排期</h2>
                </CardTitle>
                <CardDescription>
                  为已有内容项目选择平台和计划发布时间，加入发布日历。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {projects.length === 0 ? (
                  <div className="flex flex-col gap-3 rounded-[14px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
                    <p>还没有内容项目，先新建一个再排期。</p>
                    <Link
                      href="/projects/new"
                      className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}
                    >
                      新建内容项目
                    </Link>
                  </div>
                ) : (
                  <AddScheduleForm
                    projects={projects.map((project) => ({
                      id: project.id,
                      title: project.title,
                    }))}
                    submitLabel="新建排期"
                  />
                )}
              </CardContent>
            </Card>

            <div className="hidden md:block">
              <CalendarGrid
                weeks={calendar.weeks}
                byDate={byDate}
                selectedDateKey={anchorDateKey}
                todayKey={todayKey}
                monthKey={view === "month" ? calendar.monthKey : undefined}
                view={view}
              />
            </div>

            <section
              aria-label="发布议程"
              className="flex flex-col gap-3 md:hidden"
            >
              <h2 className="text-sm font-semibold tracking-tight">发布议程</h2>
              {agendaDays.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
                  {view === "month" ? "本月还没有排期。" : "本周还没有排期。"}
                </p>
              ) : (
                agendaDays.map((dateKey) => {
                  const dayEntries = byDate.get(dateKey) ?? [];
                  return (
                    <section
                      key={dateKey}
                      aria-label={`${formatDateKeyWithWeekday(dateKey)} 排期`}
                      className="rounded-[22px] border border-border/70 bg-card/95 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">
                          {formatDateKeyWithWeekday(dateKey)}
                        </h3>
                        {dateKey === anchorDateKey ? (
                          <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-brand-ink)]">
                            已选中
                          </span>
                        ) : null}
                      </div>
                      <ul className="mt-3 flex flex-col gap-2">
                        {dayEntries.map((entry) => {
                          const platformName =
                            getPlatformConfig(entry.platform)?.name ?? entry.platform;
                          return (
                            <li key={entry.id}>
                              <Link
                                href={calendarHref(dateKey)}
                                className="block min-w-0 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-3 outline-none"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                    {platformName}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${receiptChipClass(entry.receiptStatus)}`}
                                  >
                                    {receiptStatusLabel(entry.receiptStatus)}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {formatTime(entry.scheduledAt)}
                                  </span>
                                </div>
                                <p className="mt-1.5 break-words text-sm font-medium">
                                  {entry.projectTitle}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {formatDateTime(entry.scheduledAt)}
                                </p>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })
              )}
            </section>
          </div>

          <aside
            aria-label="选中日期详情"
            className="motion-rise-in min-w-0 lg:sticky lg:top-6"
          >
            <Card className="border-border/70 bg-card/95">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>选中日期</h2>
                </CardTitle>
                <CardDescription>
                  {formatDateKeyWithWeekday(anchorDateKey)} · {selectedEntries.length} 个排期
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScheduleEntryList
                  entries={selectedEntries}
                  showCalendarLink={false}
                  emptyText="这一天还没有排期。"
                />
              </CardContent>
            </Card>
          </aside>
        </div>
      </main>
    </div>
  );
}
