import Link from "next/link";
import { getPlatformConfig } from "@/lib/content/platforms";
import type { CalendarEntry } from "@/lib/publish/types";
import { receiptStatusLabel } from "@/lib/publish/types";
import {
  CALENDAR_WEEKDAYS,
  formatDayNumber,
  formatTime,
} from "@/lib/shared/format";

function chipClass(status: CalendarEntry["receiptStatus"]): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "partial") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-card text-foreground";
}

export function CalendarGrid({
  weeks,
  byDate,
  selectedDateKey,
  todayKey,
  monthKey,
  view,
}: {
  weeks: string[][];
  byDate: Map<string, CalendarEntry[]>;
  selectedDateKey: string;
  todayKey: string;
  monthKey?: string;
  view: "month" | "week";
}) {
  return (
    <div className="rounded-[24px] border border-border/70 bg-card/95 p-2 shadow-[var(--shadow-card)]">
      <div className="grid grid-cols-7 gap-1 border-b border-border/60 pb-2">
        {CALENDAR_WEEKDAYS.map((label) => (
          <div
            key={label}
            className="px-1 py-1 text-center text-[11px] font-medium text-muted-foreground"
          >
            {label}
          </div>
        ))}
      </div>
      <div className="mt-1 flex flex-col gap-1">
        {weeks.map((week) => (
          <div key={week[0]} className="grid grid-cols-7 gap-1">
            {week.map((dateKey) => {
              const dayEntries = byDate.get(dateKey) ?? [];
              const isSelected = dateKey === selectedDateKey;
              const isToday = dateKey === todayKey;
              const inMonth = !monthKey || dateKey.startsWith(monthKey);
              return (
                <div
                  key={dateKey}
                  className={`min-w-0 rounded-[16px] border p-1.5 ${
                    view === "week" ? "min-h-[170px]" : "min-h-[96px]"
                  } ${
                    isSelected
                      ? "border-[color-mix(in_oklab,var(--color-brand)_45%,transparent)] bg-[var(--color-brand-soft)]/40"
                      : "border-border/60 bg-[var(--color-surface-muted)]/35"
                  } ${inMonth ? "" : "opacity-60"}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <Link
                      href={`/calendar?view=${view}&date=${dateKey}`}
                      aria-label={`选择日期 ${dateKey}`}
                      aria-current={isSelected ? "date" : undefined}
                      className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-medium outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring/25 ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-card"
                      }`}
                    >
                      {formatDayNumber(dateKey)}
                    </Link>
                    {isToday ? (
                      <span className="text-[10px] font-medium text-[var(--color-brand-ink)]">
                        今天
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex min-w-0 flex-col gap-1">
                    {dayEntries.map((entry) => {
                      const platformName =
                        getPlatformConfig(entry.platform)?.name ?? entry.platform;
                      return (
                        <Link
                          key={entry.id}
                          href={`/calendar?view=${view}&date=${dateKey}`}
                          className={`block min-w-0 rounded-[10px] border px-1.5 py-1 text-[11px] leading-tight outline-none transition-shadow hover:shadow-xs focus-visible:ring-2 focus-visible:ring-ring/30 ${chipClass(entry.receiptStatus)}`}
                        >
                          <span className="block truncate font-medium">
                            {formatTime(entry.scheduledAt)} {entry.projectTitle}
                          </span>
                          <span className="block truncate text-[10px] opacity-80">
                            {platformName} · {receiptStatusLabel(entry.receiptStatus)}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
