"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PlatformBadge, StatusDot } from "@/components/shared/platform-badge";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";
import {
  getMonthCalendar,
  getTodayDateKey,
  getWeekCalendar,
  shiftMonthAnchor,
  shiftWeekAnchor,
} from "@/lib/publish/calendar";
import type { AutomationSettings } from "@/lib/publish/automation";
import {
  formatDateKeyWithWeekday,
  formatMonthLabel,
  formatWeekRangeLabel,
} from "@/lib/shared/format";
import { AddScheduleForm, type ScheduleProjectOption } from "./add-schedule-form";
import { AutomationPanel } from "./automation-panel";
import { CalendarGrid, type CalendarEntryView } from "./calendar-grid";

type CalendarViewMode = "month" | "week";

export function CalendarWorkspace({
  view,
  anchorDateKey,
  entries,
  projects,
  automationSettings,
  initialDrawerOpen = false,
}: {
  view: CalendarViewMode;
  anchorDateKey: string;
  entries: CalendarEntryView[];
  projects: ScheduleProjectOption[];
  automationSettings: AutomationSettings;
  initialDrawerOpen?: boolean;
}) {
  const router = useRouter();
  const todayKey = getTodayDateKey();
  const [selectedDateKey, setSelectedDateKey] = useState(anchorDateKey);
  const [drawer, setDrawer] = useState<{ dateKey: string } | null>(
    initialDrawerOpen ? { dateKey: anchorDateKey } : null,
  );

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

  const selectDate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
  };

  const viewLinkClass = (isActive: boolean) =>
    `relative min-h-7 min-w-11 rounded-[3px] px-3 py-1 text-[12.5px] font-medium transition-colors duration-[var(--motion-duration-fast)] ${
      isActive
        ? "bg-[var(--color-ink)] font-semibold text-[var(--color-canvas)]"
        : "text-muted-foreground hover:text-foreground"
    }`;

  const selectedEntries = entriesByDate[selectedDateKey] ?? [];

  return (
    <>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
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
            <h2 className="text-center text-[18px] font-bold tracking-[-0.01em]">{rangeLabel}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="日历视图"
                className="flex items-center gap-0.5 rounded-[4px] border border-border bg-[var(--color-surface)] p-0.5"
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
                data-testid="calendar-new-button"
                onClick={() => openCreate(selectedDateKey)}
                className={buttonVariants({ size: "sm", className: "gap-1.5" })}
              >
                <Plus className="size-4" aria-hidden="true" />
                新建排期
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
            onSelectDate={selectDate}
          />

          <section
            aria-label="当天议程"
            data-testid="calendar-agenda"
            className="flex flex-col gap-3 border border-border bg-card p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold tracking-[-0.01em]">
                {formatDateKeyWithWeekday(selectedDateKey)} 议程
              </h3>
              <button
                type="button"
                onClick={() => openCreate(selectedDateKey)}
                className={buttonVariants({ variant: "outline", size: "xs" })}
              >
                <Plus className="size-3" aria-hidden="true" />
                添加排期
              </button>
            </div>
            {selectedEntries.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">当天没有排期。</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {selectedEntries.map((entry) => (
                  <li
                    key={entry.id}
                    data-testid={`calendar-agenda-entry-${entry.id}`}
                    className="flex flex-wrap items-center gap-2 border border-border bg-[var(--color-surface)] px-3 py-2"
                    style={{
                      borderLeftWidth: "3px",
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums">
                      <PlatformBadge platform={entry.platform} size="sm" showName={false} />
                      {entry.timeLabel}
                    </span>
                    <ProjectThumbnail
                      title={entry.projectTitle}
                      coverUrl={entry.coverUrl}
                      platform={entry.platform}
                      size="xs"
                    />
                    <Link
                      href={`/projects/${entry.projectId}?step=schedule`}
                      className="min-w-0 flex-1 truncate text-[13px] font-medium outline-none hover:underline"
                    >
                      {entry.projectTitle}
                    </Link>
                    {entry.autoPublish ? (
                      <span className="rounded-[2px] border border-border bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        自动
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <StatusDot status={entry.unifiedStatus} showLabel={false} />
                      {entry.receiptStatusLabel}
                    </span>
                    <Link
                      href={`/projects/${entry.projectId}?step=schedule`}
                      className="text-xs font-medium text-[var(--color-brand-ink)] hover:underline"
                    >
                      编辑排期
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-6">
          <AutomationPanel settings={automationSettings} />
        </aside>
      </div>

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
            aria-label="新建排期抽屉"
            data-testid="calendar-drawer"
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col border-l border-border bg-card shadow-[var(--shadow-float)]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-4">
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
                className="flex size-9 shrink-0 items-center justify-center rounded-[4px] text-muted-foreground transition-colors hover:bg-[var(--color-fill-2)] hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
              <section aria-label="新建排期" className="flex flex-col gap-3">
                {projects.length === 0 ? (
                  <div className="flex flex-col gap-2 rounded-none border border-dashed border-border p-4 text-sm text-muted-foreground">
                    <p>还没有作品，先新建一个再排期。</p>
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
                    onSaved={() => {
                      setDrawer(null);
                      router.refresh();
                    }}
                  />
                )}
              </section>
              {drawerEntriesHint(drawer.dateKey, entriesByDate)}
            </div>
          </aside>
        </>
      ) : null}
    </>
  );
}

function drawerEntriesHint(
  dateKey: string,
  entriesByDate: Record<string, CalendarEntryView[]>,
): ReactNode {
  const list = entriesByDate[dateKey] ?? [];
  if (list.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">当天已有排期（{list.length}）</h3>
      <ul className="flex flex-col gap-1.5">
        {list.map((entry) => (
          <li
            key={entry.id}
            data-testid={`calendar-drawer-entry-${entry.id}`}
            className="flex items-center gap-2 text-[12.5px] text-muted-foreground"
          >
            <span className="tabular-nums">{entry.timeLabel}</span>
            <PlatformBadge platform={entry.platform} size="sm" showName={false} />
            <span className="truncate text-foreground">{entry.projectTitle}</span>
            {entry.autoPublish ? (
              <span className="ml-auto shrink-0 rounded-[2px] border border-border px-1 py-0.5 text-[10px]">
                自动
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
