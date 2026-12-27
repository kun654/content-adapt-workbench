import {
  addDaysToDateKey,
  DEFAULT_TIME_ZONE,
  formatDateKey,
  parseDateKey,
  toDateKey,
  zonedDateTimeToUtc,
} from "@/lib/shared/time";

export type CalendarBounds = {
  start: Date;
  end: Date;
  startKey: string;
  endKey: string;
  days: string[];
};

export type CalendarView = CalendarBounds & {
  weeks: string[][];
  monthKey: string;
};

function localMidnight(dateKey: string, timeZone: string): Date {
  const { year, month, day } = parseDateKey(dateKey);
  return zonedDateTimeToUtc({ year, month, day, hour: 0, minute: 0, second: 0 }, timeZone);
}

function listDays(startKey: string, endKey: string): string[] {
  const days: string[] = [];
  let current = startKey;
  while (current <= endKey) {
    days.push(current);
    current = addDaysToDateKey(current, 1);
  }
  return days;
}

function buildBounds(startKey: string, endKey: string, timeZone: string): CalendarBounds {
  return {
    start: localMidnight(startKey, timeZone),
    end: localMidnight(addDaysToDateKey(endKey, 1), timeZone),
    startKey,
    endKey,
    days: listDays(startKey, endKey),
  };
}

export function getWeekStartKey(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  return addDaysToDateKey(dateKey, -daysSinceMonday);
}

export function getWeekRange(
  anchorDateKey: string,
  timeZone = DEFAULT_TIME_ZONE,
): CalendarBounds {
  const startKey = getWeekStartKey(anchorDateKey);
  const endKey = addDaysToDateKey(startKey, 6);
  return buildBounds(startKey, endKey, timeZone);
}

export function getMonthRange(
  anchorDateKey: string,
  timeZone = DEFAULT_TIME_ZONE,
): CalendarBounds {
  const { year, month } = parseDateKey(anchorDateKey);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return buildBounds(
    formatDateKey(year, month, 1),
    formatDateKey(year, month, lastDay),
    timeZone,
  );
}

export function getWeekCalendar(
  anchorDateKey: string,
  timeZone = DEFAULT_TIME_ZONE,
): CalendarView {
  const range = getWeekRange(anchorDateKey, timeZone);
  return {
    ...range,
    weeks: [range.days],
    monthKey: range.startKey.slice(0, 7),
  };
}

export function getMonthCalendar(
  anchorDateKey: string,
  timeZone = DEFAULT_TIME_ZONE,
): CalendarView {
  const month = getMonthRange(anchorDateKey, timeZone);
  const gridStartKey = getWeekStartKey(month.startKey);
  const gridEndKey = addDaysToDateKey(getWeekStartKey(month.endKey), 6);
  const grid = buildBounds(gridStartKey, gridEndKey, timeZone);
  const weeks: string[][] = [];
  for (const day of grid.days) {
    const lastWeek = weeks[weeks.length - 1];
    if (!lastWeek || lastWeek.length === 7) {
      weeks.push([day]);
    } else {
      lastWeek.push(day);
    }
  }
  return { ...grid, weeks, monthKey: month.startKey.slice(0, 7) };
}

export function shiftMonthAnchor(anchorDateKey: string, delta: number): string {
  const { year, month, day } = parseDateKey(anchorDateKey);
  const totalMonths = year * 12 + (month - 1) + delta;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return formatDateKey(targetYear, targetMonth, Math.min(day, lastDay));
}

export function shiftWeekAnchor(anchorDateKey: string, delta: number): string {
  return addDaysToDateKey(anchorDateKey, delta * 7);
}

export function getTodayDateKey(
  now = new Date(),
  timeZone = DEFAULT_TIME_ZONE,
): string {
  return toDateKey(now, timeZone);
}

export function groupEntriesByDate<T extends { scheduledAt: Date }>(
  entries: T[],
  timeZone = DEFAULT_TIME_ZONE,
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const entry of entries) {
    const key = toDateKey(entry.scheduledAt, timeZone);
    const list = grouped.get(key);
    if (list) {
      list.push(entry);
    } else {
      grouped.set(key, [entry]);
    }
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
  }
  return grouped;
}
