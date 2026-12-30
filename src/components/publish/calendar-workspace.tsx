"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";
import {
  getMonthCalendar,
  getTodayDateKey,
  getWeekCalendar,
  shiftMonthAnchor,
  shiftWeekAnchor,
} from "@/lib/publish/calendar";
import {
  formatDateKeyWithWeekday,
  formatMonthLabel,
  formatTime,
  formatWeekRangeLabel,
} from "@/lib/shared/format";
import { AddScheduleForm, type ScheduleProjectOption } from "./add-schedule-form";
import { CalendarGrid, type CalendarEntryView } from "./calendar-grid";

type CalendarViewMode = "month" | "week";

function statusChipClass(status: CalendarEntryView["receiptStatus"]): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "partial") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-card text-muted-foreground";
}

export function CalendarWorkspace({
  view,
  anchorDateKey,
  entries,
  projects,
  initialDrawerOpen = false,
}: {
  view: CalendarViewMode;
  anchorDateKey: string;
  entries: CalendarEntryView[];
  projects: ScheduleProjectOption[];
  initialDrawerOpen?: boolean;
}) {
  const todayKey = getTodayDateKey();
  const [selectedDateKey, setSelectedDateKey] = useState(anchorDateKey);
  const [drawer, setDrawer] = useState<{ dateKey: string } | null>(
    initialDrawerOpen ? { dateKey: anchorDateKey } : null,
  );

  useEffect(() => {
    setSelectedDateKey(anchorDateKey);
    setDrawer(null);
  }, [anchorDateKey]);

  useEffect(() => {
    if (!drawer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawer]);

  const calendar = useMemo(
    () => (view === "week" ? getWeekCalendar(anchorDateKey) : getMonthCalendar(anchorDateKey)),
    [view, anchorDateKey],
  );
  const entriesByDate = useMemo(() => {
    const grouped: Record<string, CalendarEntryView[]> = {};
    for (const entry of entries) {
      (grouped[entry.dateKey] ??= []).push(entry);
    }
    for (const list of Object.values(grouped)) {
      list.sort((a, b) => a.timeLabel.localeCompare(b.timeLabel));
    }
    return grouped;
  }, [entries]);

  const rangeLabel =
    view === "week"
      ? formatWeekRangeLabel(calendar.startKey, calendar.endKey)
      : formatMonthLabel(anchorDateKey);
  const navigationUnit = view === "week" ? "周" : "月";
  const previousDateKey =
    view === "week" ? shiftWeekAnchor(anchorDateKey, -1) : shiftMonthAnchor(anchorDateKey, -1);
  const nextDateKey =
    view === "week" ? shiftWeekAnchor(anchorDateKey, 1) : shiftMonthAnchor(anchorDateKey, 1);
  const calendarHref = (dateKey: string, nextView: CalendarViewMode = view) =>
    `/calendar?view=${nextView}&date=${dateKey}`;

  const openCreate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setDrawer({ dateKey });
  };

  const viewLinkClass = (isActive: boolean) =>
    `relative min-h-8 min-w-11 rounded-[7px] px-3 py-1.5 text-[13px] font-medium transition-colors duration-[var(--motion-duration-fast)] before:absolute before:-inset-x-1 before:-inset-y-[7px] before:content-[''] ${
      isActive
        ? "bg-[var(--segment-selected)] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12),0_3px_8px_rgba(0,0,0,0.06)]"
        : "text-muted-foreground hover:text-foreground"
    }`;

  const drawerEntries = drawer ? entriesByDate[drawer.dateKey] ?? [] : [];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-border/70 bg-card p-3 shadow-[var(--shadow-card)]">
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
        <h2 className="text-center text-lg font-bold tracking-tight">{rangeLabel}</h2>
        <div className="flex flex-wrap items-center gap-2">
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
          <button
            type="button"
            onClick={() => openCreate(selectedDateKey)}
            className={buttonVariants({ size: "sm", className: "gap-1.5" })}
          >
            <Plus className="size-4" aria-hidden="true" />排期
          </button>
        </div>
      </div>

      <CalendarGrid
        weeks={calendar.weeks}
        entriesByDate={entriesByDate}
        selectedDateKey={selectedDateKey}
        todayKey={todayKey}
        monthKey={view === "month" ? calendar.monthKey : undefined}
        view={view}
        onSelectDate={openCreate}
      />

      {drawer ? (
        <>
          <button
            type="button"
            aria-label="关闭排期抽屉"
            data-testid="calendar-drawer-backdrop"
            onClick={() => setDrawer(null)}
            className="fixed inset-0 z-40 bg-black/20"
          />
          <aside
            role="dialog"
            aria-label="日期排期抽屉"
            data-testid="calendar-drawer"
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[400px] flex-col border-l border-border/70 bg-card shadow-[var(--shadow-float)] sm:rounded-l-[22px]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-4 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">新建排期</p>
                <h2 className="mt-0.5 text-lg font-bold tracking-tight">
                  {formatDateKeyWithWeekday(drawer.dateKey)}
                </h2>
              </div>
              <button
                type="button"
                aria-label="关闭抽屉"
                onClick={() => setDrawer(null)}
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--color-fill-2)] hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
              <section aria-label="新建排期" className="flex flex-col gap-3">
                {projects.length === 0 ? (
                  <div className="flex flex-col gap-2 rounded-[14px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
                    <p>还没有内容项目，先新建一个再排期。</p>
                    <Link
                      href="/projects/new"
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                        className: "w-fit",
                      })}
                    >
                      新建内容
                    </Link>
                  </div>
                ) : (
                  <AddScheduleForm
                    projects={projects}
                    defaultDateKey={drawer.dateKey}
                    submitLabel="加入日历"
                  />
                )}
              </section>

              {drawerEntries.length > 0 ? (
                <section aria-label="当天排期" className="flex flex-col gap-2.5">
                  <h3 className="text-base font-semibold">当天排期</h3>
                  <ul className="flex flex-col gap-2.5">
                    {drawerEntries.map((entry) => (
                      <li
                        key={entry.id}
                        data-testid={`calendar-drawer-entry-${entry.id}`}
                        className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                            {entry.platformName}
                          </span>
                          <Link
                            href={`/projects/${entry.projectId}?step=schedule`}
                            className="min-w-0 flex-1 truncate text-sm font-medium outline-none hover:underline"
                          >
                            {entry.projectTitle}
                          </Link>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-xs font-medium",
                              statusChipClass(entry.receiptStatus),
                            )}
                          >
                            {entry.receiptStatusLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] text-muted-foreground">
                          计划时间：{entry.dateTimeLabel}
                        </p>
                        <Link
                          href={`/projects/${entry.projectId}?step=schedule`}
                          className="mt-1.5 inline-block text-[13px] font-medium text-[var(--color-brand-ink)] hover:underline"
                        >
                          去项目里编辑排期 →
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}
    </>
  );
}
