export const DEFAULT_TIME_ZONE = "Asia/Shanghai";

export type ZonedDateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second?: number;
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

export function getZonedParts(date: Date, timeZone = DEFAULT_TIME_ZONE) {
  const parts = getPartsFormatter(timeZone).formatToParts(date);
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = Number(part.value);
    }
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - date.getTime();
}

export function zonedDateTimeToUtc(
  parts: ZonedDateTimeParts,
  timeZone = DEFAULT_TIME_ZONE,
): Date {
  const targetUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second ?? 0,
  );
  let timestamp = targetUtc - getTimeZoneOffsetMs(new Date(targetUtc), timeZone);
  timestamp = targetUtc - getTimeZoneOffsetMs(new Date(timestamp), timeZone);
  return new Date(timestamp);
}

const localDateTimePattern = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const explicitTimeZonePattern = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function validCalendarDate(year: number, month: number, day: number): boolean {
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

// 不带时区的输入按指定时区（默认 Asia/Shanghai）解释；带 Z 或偏移量的输入按其自身时区解析。
export function parseDateTimeInput(
  value: string | null | undefined,
  timeZone = DEFAULT_TIME_ZONE,
): Date | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    return null;
  }

  const localMatch = localDateTimePattern.exec(trimmed);
  if (localMatch) {
    const year = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const day = Number(localMatch[3]);
    const hour = Number(localMatch[4]);
    const minute = Number(localMatch[5]);
    const second = localMatch[6] ? Number(localMatch[6]) : 0;
    if (
      !validCalendarDate(year, month, day) ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }
    return zonedDateTimeToUtc({ year, month, day, hour, minute, second }, timeZone);
  }

  if (!explicitTimeZonePattern.test(trimmed)) {
    return null;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isValidDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  return validCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function parseDateKey(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match || !validCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
    throw new Error(`Invalid date key: ${value}`);
  }
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function formatDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return formatDateKey(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

export function toDateKey(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const { year, month, day } = getZonedParts(date, timeZone);
  return formatDateKey(year, month, day);
}

export function toDateTimeLocalValue(date: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const { year, month, day, hour, minute } = getZonedParts(date, timeZone);
  return `${formatDateKey(year, month, day)}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
