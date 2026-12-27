import type { CalendarEntry } from "./types";
import { listCalendarEntries } from "./schedule";

export const REMINDER_WINDOW_HOURS = 24;
export const REMINDER_WINDOW_MS = REMINDER_WINDOW_HOURS * 60 * 60 * 1000;

export type ReminderKind = "overdue" | "upcoming";
export type ReminderItem = CalendarEntry & { reminderKind: ReminderKind };

export function buildReminders(
  entries: CalendarEntry[],
  now: Date,
  windowMs = REMINDER_WINDOW_MS,
): ReminderItem[] {
  const cutoff = now.getTime() + windowMs;
  return entries
    .filter((entry) => entry.receiptStatus !== "published")
    .filter((entry) => entry.scheduledAt.getTime() <= cutoff)
    .map((entry) => ({
      ...entry,
      reminderKind:
        entry.scheduledAt.getTime() < now.getTime()
          ? ("overdue" as const)
          : ("upcoming" as const),
    }))
    .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
}

export async function listDueReminders(
  now = new Date(),
  windowMs = REMINDER_WINDOW_MS,
): Promise<ReminderItem[]> {
  const entries = await listCalendarEntries();
  return buildReminders(entries, now, windowMs);
}
