import Link from "next/link";
import { ScheduleEntryControls } from "@/components/publish/schedule-entry-controls";
import { PlatformBadge, StatusDot } from "@/components/shared/platform-badge";
import { receiptStatusToUnified } from "@/lib/shared/platform-theme";
import type { CalendarEntry } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";
import { toDateKey, toDateTimeLocalValue } from "@/lib/shared/time";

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
        const dateKey = toDateKey(entry.scheduledAt);
        return (
          <li
            key={entry.id}
            className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <PlatformBadge platform={entry.platform} size="sm" />
              <Link
                href={`/projects/${entry.projectId}`}
                className="min-w-0 truncate text-sm font-medium outline-none hover:underline"
              >
                {entry.projectTitle}
              </Link>
              <StatusDot
                status={receiptStatusToUnified(entry.receiptStatus, entry.scheduledAt)}
              />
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
