import type { SyncSettings } from "./types";

export const SYNC_TIMEZONE = "Asia/Shanghai";

export function shanghaiParts(now: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SYNC_TIMEZONE,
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

export function formatShanghaiTime(now: Date): string {
  const { hour, minute } = shanghaiParts(now);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** 下一次同步说明（原型格式：今天 18:00 / 明天 09:00 / 约 4 小时后 / 仅手动同步）。 */
export function computeNextSyncLabel(sync: SyncSettings, now: Date = new Date()): string {
  if (sync.mode === "manual") return "仅手动同步";
  if (sync.mode === "interval") return `约 ${sync.intervalHours} 小时后`;
  const parts = shanghaiParts(now);
  const nowMinutes = parts.hour * 60 + parts.minute;
  const sorted = [...sync.times].sort();
  const next = sorted.find((time) => {
    const [hour, minute] = time.split(":").map(Number);
    return hour * 60 + minute > nowMinutes;
  });
  return next ? `今天 ${next}` : `明天 ${sorted[0] ?? "09:00"}`;
}

/** 下一次应执行每日同步的时间点；manual/interval 返回 null。 */
export function nextDailySyncAt(times: string[], now: Date = new Date()): Date | null {
  if (!Array.isArray(times) || times.length === 0) return null;
  const sorted = [...new Set(times)].sort();
  const parts = shanghaiParts(now);
  for (const time of sorted) {
    const [hour, minute] = time.split(":").map(Number);
    if (!Number.isInteger(hour) || !Number.isInteger(minute)) continue;
    const candidate = new Date(
      Date.UTC(parts.year, parts.month - 1, parts.day, hour - 8, minute, 0, 0),
    );
    if (candidate.getTime() > now.getTime()) return candidate;
  }
  const [hour, minute] = sorted[0]!.split(":").map(Number);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, hour - 8, minute, 0, 0));
}
