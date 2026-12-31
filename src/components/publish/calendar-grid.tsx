"use client";

import { PlatformDot, StatusDot } from "@/components/shared/platform-badge";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";
import {
  CALENDAR_WEEKDAYS,
  formatDayNumber,
} from "@/lib/shared/format";
import type { UnifiedStatus } from "@/lib/shared/platform-theme";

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
    <div className="rounded-[22px] border border-border/70 bg-card p-2 shadow-[var(--shadow-card)]">
      <div className="grid grid-cols-7 gap-1 border-b border-border/60 pb-2">
        {CALENDAR_WEEKDAYS.map((label) => (
          <div
            key={label}
            className="px-1 py-1 text-center text-xs font-medium text-muted-foreground"
          >
            {label}
          </div>
        ))}
      </div>
      <div className="mt-1 flex flex-col gap-1">
        {weeks.map((week) => (
          <div key={week[0]} className="grid grid-cols-7 gap-1">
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
                  className={`flex min-w-0 flex-col rounded-[14px] border p-1.5 text-left outline-none transition-colors ${
                    view === "week" ? "min-h-[160px]" : "min-h-[82px] sm:min-h-[100px]"
                  } ${
                    isSelected
                      ? "border-[color-mix(in_oklab,var(--color-brand)_45%,transparent)] bg-[var(--color-brand-soft)]/40"
                      : inMonth
                        ? "border-border/60 bg-[var(--color-surface-muted)]/35 hover:bg-[var(--color-surface-muted)]/60"
                        : "border-border/50 bg-card/50 hover:bg-[var(--color-surface-muted)]/40"
                  }`}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-medium ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground"
                      }`}
                    >
                      {formatDayNumber(dateKey)}
                    </span>
                    {isToday ? (
                      <span className="text-xs font-medium text-[var(--color-brand-ink)]">
                        今天
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 flex min-w-0 flex-col gap-1">
                    {dayEntries.map((entry) => (
                      <span
                        key={entry.id}
                        data-testid={`calendar-entry-${entry.id}`}
                        className="block min-w-0 rounded-[10px] border border-border/60 bg-card px-1 py-1 text-[12px] leading-tight"
                      >
                        <span className="flex min-w-0 items-center gap-1">
                          <ProjectThumbnail
                            title={entry.projectTitle}
                            coverUrl={entry.coverUrl}
                            platform={entry.platform}
                            size="xs"
                            className="shrink-0"
                          />
                          <PlatformDot platform={entry.platform} size="sm" />
                          <span className="truncate font-medium">{entry.projectTitle}</span>
                        </span>
                        <span className="mt-0.5 flex min-w-0 items-center justify-between gap-1 text-[12px] text-muted-foreground">
                          <span className="truncate">{entry.platformName}</span>
                          <span className="inline-flex shrink-0 items-center gap-1">
                            <StatusDot
                              status={entry.unifiedStatus}
                              showLabel={false}
                              className="text-[12px]"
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
  );
}
