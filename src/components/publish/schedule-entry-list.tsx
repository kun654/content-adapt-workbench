import Link from "next/link";
import { ScheduleEntryControls } from "@/components/publish/schedule-entry-controls";
import { getPlatformConfig } from "@/lib/content/platforms";
import type { CalendarEntry } from "@/lib/publish/types";
import { receiptStatusLabel } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";
import { toDateKey, toDateTimeLocalValue } from "@/lib/shared/time";

function receiptBadgeClass(status: CalendarEntry["receiptStatus"]): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "partial") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-card text-muted-foreground";
}

export function ScheduleEntryList({
  entries,
  showCalendarLink = true,
  showControls = true,
  emptyText = "暂无排期。",
}: {
  entries: CalendarEntry[];
  showCalendarLink?: boolean;
  showControls?: boolean;
  emptyText?: string;
}) {
  if (entries.length === 0) {
    return (
      <p className="rounded-[14px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
        {emptyText}
      </p>
    );
  }

  return (
    <ul aria-label="排期列表" className="flex flex-col gap-3">
      {entries.map((entry) => {
        const platformName = getPlatformConfig(entry.platform)?.name ?? entry.platform;
        const dateKey = toDateKey(entry.scheduledAt);
        return (
          <li
            key={entry.id}
            className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {platformName}
              </span>
              <Link
                href={`/projects/${entry.projectId}`}
                className="min-w-0 truncate text-sm font-medium outline-none hover:underline"
              >
                {entry.projectTitle}
              </Link>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${receiptBadgeClass(entry.receiptStatus)}`}
              >
                {receiptStatusLabel(entry.receiptStatus)}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              计划时间：{formatDateTime(entry.scheduledAt)}
            </p>
            {showCalendarLink ? (
              <Link
                href={`/calendar?date=${dateKey}`}
                className="mt-1 inline-block text-xs text-[var(--color-brand-ink)] hover:underline"
              >
                在日历查看
              </Link>
            ) : null}
            {showControls ? (
              <div className="mt-3">
                <ScheduleEntryControls
                  entryId={entry.id}
                  scheduledAtValue={toDateTimeLocalValue(entry.scheduledAt)}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
