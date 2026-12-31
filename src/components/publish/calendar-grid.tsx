"use client";

import { PlatformBadge, StatusDot } from "@/components/shared/platform-badge";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";
import {
  CALENDAR_WEEKDAYS,
  formatDayNumber,
} from "@/lib/shared/format";
import { STATUS_THEME, type UnifiedStatus } from "@/lib/shared/platform-theme";

export type CalendarEntryView = {
  id: string;
  projectId: string;
  projectTitle: string;
  platform: string;
  platformName: string;
  timeLabel: string;
  dateTimeLabel: string;
  dateKey: string;
  receiptStatus: "pending" | "published" | "partial";
  receiptStatusLabel: string;
  unifiedStatus: UnifiedStatus;
  autoPublish: boolean;
  coverUrl?: string | null;
};

export function CalendarGrid({
  weeks,
  entriesByDate,
  selectedDateKey,
  todayKey,
  monthKey,
  view,
  onSelectDate,
}: {
  weeks: string[][];
  entriesByDate: Record<string, CalendarEntryView[]>;
  selectedDateKey: string;
  todayKey: string;
  monthKey?: string;
  view: "month" | "week";
  onSelectDate: (dateKey: string) => void;
}) {
  return (
    <div className="w-full min-w-0 overflow-x-auto rounded-none border border-border bg-card">
      <div className="min-w-[620px]">
      <div className="grid grid-cols-7 border-b border-border bg-[var(--color-canvas)]/70">
        {CALENDAR_WEEKDAYS.map((label) => (
          <div
            key={label}
            className="border-r border-border px-1 py-2 text-center text-[11px] font-semibold tracking-wide text-muted-foreground last:border-r-0"
          >
            {label}
          </div>
        ))}
      </div>
      <div className="flex flex-col">
        {weeks.map((week) => (
          <div
            key={week[0]}
            className="grid grid-cols-7 [&:last-child>button]:border-b-0"
          >
            {week.map((dateKey) => {
              const dayEntries = entriesByDate[dateKey] ?? [];
              const isSelected = dateKey === selectedDateKey;
              const isToday = dateKey === todayKey;
              const inMonth = !monthKey || dateKey.startsWith(monthKey);
              return (
                <button
                  key={dateKey}
                  type="button"
                  aria-label={`选择日期 ${dateKey}`}
                  aria-current={isSelected ? "date" : undefined}
                  onClick={() => onSelectDate(dateKey)}
                  className={`flex min-w-0 flex-col border-r border-b border-border p-1.5 text-left outline-none transition-colors last:border-r-0 ${
                    view === "week" ? "min-h-[160px]" : "min-h-[92px] sm:min-h-[112px]"
                  } ${
                    isSelected
                      ? "relative z-[1] bg-[var(--color-brand-soft)] shadow-[inset_0_0_0_2px_var(--color-ink)]"
                      : inMonth
                        ? "bg-card hover:bg-[var(--color-surface-muted)]/35"
                        : "bg-[var(--color-canvas)]/50 hover:bg-[var(--color-surface-muted)]/30"
                  }`}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex size-6 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums ${
                        isToday
                          ? "bg-[var(--color-brand)] text-white"
                          : isSelected
                            ? "text-foreground"
                            : inMonth
                              ? "text-foreground"
                              : "text-muted-foreground"
                      }`}
                    >
                      {formatDayNumber(dateKey)}
                    </span>
                    {isToday ? <span className="size-1.5 rounded-full bg-[var(--color-brand)]" aria-hidden="true" /> : null}
                  </span>
                  <span className="mt-1 flex min-w-0 flex-col gap-1">
                    {dayEntries.map((entry) => (
                      <span
                        key={entry.id}
                        data-testid={`calendar-entry-${entry.id}`}
                        className="relative block min-w-0 border border-border bg-[var(--color-surface)] px-1.5 py-1 text-[11.5px] leading-tight transition-colors hover:border-[var(--color-separator-strong)]"
                        style={{ borderLeft: `3px solid ${STATUS_THEME[entry.unifiedStatus].color}` }}
                      >
                        <span className="flex min-w-0 items-center gap-1">
                          <ProjectThumbnail
                            title={entry.projectTitle}
                            coverUrl={entry.coverUrl}
                            platform={entry.platform}
                            size="xs"
                            className="shrink-0"
                          />
                          <span className="truncate font-semibold">{entry.projectTitle}</span>
                          {entry.autoPublish ? (
                            <span
                              data-testid="calendar-auto-badge"
                              className="ml-auto shrink-0 rounded-[2px] bg-[var(--color-ink)] px-1 py-0.5 text-[9px] leading-none font-semibold text-[var(--color-canvas)]"
                            >
                              自动
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 flex min-w-0 items-center justify-between gap-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <PlatformBadge platform={entry.platform} size="sm" showName={false} />
                            <span className="truncate">{entry.platformName}</span>
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1">
                            <StatusDot
                              status={entry.unifiedStatus}
                              showLabel={false}
                              className="text-[11px]"
                            />
                            <span className="tabular-nums">{entry.timeLabel}</span>
                          </span>
                        </span>
                      </span>
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}
