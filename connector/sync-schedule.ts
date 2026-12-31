export type SyncScheduleMode = "daily" | "interval" | "manual";

export type SyncScheduleSettings = {
  mode: SyncScheduleMode;
  times: string[];
  intervalHours: number;
};

export const DEFAULT_SYNC_SCHEDULE: SyncScheduleSettings = {
  mode: "daily",
  times: ["09:00", "18:00"],
  intervalHours: 4,
};

export type SyncScheduleState = {
  lastRunAtMs: number | null;
  lastDailyKey: string | null;
};

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseScheduleTimes(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const times: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !HH_MM.test(item.trim())) return null;
    if (!times.includes(item.trim())) times.push(item.trim());
  }
  if (times.length === 0) return null;
  times.sort();
  return times;
}

export function shanghaiParts(now: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour") % 24,
    minute: pick("minute"),
  };
}

/** 校验并规范化工作台返回的同步设置；非法字段回退默认。 */
export function normalizeSyncSchedule(raw: unknown): SyncScheduleSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_SYNC_SCHEDULE;
  const record = raw as Record<string, unknown>;
  const mode =
    record.mode === "interval" || record.mode === "manual" || record.mode === "daily"
      ? record.mode
      : DEFAULT_SYNC_SCHEDULE.mode;
  const times = parseScheduleTimes(record.times);
  const intervalHours =
    typeof record.intervalHours === "number" &&
    Number.isInteger(record.intervalHours) &&
    record.intervalHours >= 1 &&
    record.intervalHours <= 24
      ? record.intervalHours
      : DEFAULT_SYNC_SCHEDULE.intervalHours;
  return { mode, times: times ?? DEFAULT_SYNC_SCHEDULE.times, intervalHours };
}

/** 判断当前时刻是否到期应执行自动同步，并更新调度状态。 */
export function isSyncDue(
  settings: SyncScheduleSettings,
  now: Date,
  state: SyncScheduleState,
): boolean {
  if (settings.mode === "manual") return false;
  if (settings.mode === "interval") {
    const intervalMs = settings.intervalHours * 60 * 60 * 1000;
    if (state.lastRunAtMs !== null && now.getTime() - state.lastRunAtMs < intervalMs) {
      return false;
    }
    state.lastRunAtMs = now.getTime();
    return true;
  }
  const parts = shanghaiParts(now);
  const time = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
  if (!settings.times.includes(time)) return false;
  const key = `${parts.year}-${parts.month}-${parts.day} ${time}`;
  if (state.lastDailyKey === key) return false;
  state.lastDailyKey = key;
  state.lastRunAtMs = now.getTime();
  return true;
}
