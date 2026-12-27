import { DEFAULT_TIME_ZONE } from "./time";

const weekdayLabels = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

export function formatDateTime(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export function formatTime(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatExcerpt(text: string, maxLength = 120): string {
  const trimmed = text.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength)}…` : trimmed;
}

export function formatDateKeyLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

export function formatDateKeyWithWeekday(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const weekday = weekdayLabels[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${month}月${day}日 ${weekday}`;
}

export function formatDayNumber(dateKey: string): string {
  return String(Number(dateKey.slice(8, 10)));
}

export function formatMonthLabel(dateKey: string): string {
  const [year, month] = dateKey.split("-").map(Number);
  return `${year}年${month}月`;
}

export function formatWeekRangeLabel(startKey: string, endKey: string): string {
  const [startYear, startMonth, startDay] = startKey.split("-").map(Number);
  const [endYear, endMonth, endDay] = endKey.split("-").map(Number);
  if (startYear === endYear && startMonth === endMonth) {
    return `${startYear}年${startMonth}月${startDay}日 – ${endDay}日`;
  }
  return `${startYear}年${startMonth}月${startDay}日 – ${endYear}年${endMonth}月${endDay}日`;
}

export const WEEKDAY_LABELS = weekdayLabels;
export const CALENDAR_WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] as const;
