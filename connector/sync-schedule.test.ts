import { describe, expect, it } from "vitest";
import { isSyncDue, parseScheduleTimes, type SyncScheduleState } from "./sync-schedule.ts";

describe("同步时间调度判断", () => {
  it("解析并排序同步时间，非法返回 null", () => {
    expect(parseScheduleTimes(["18:00", "09:00", "18:00"])).toEqual(["09:00", "18:00"]);
    expect(parseScheduleTimes([])).toBeNull();
    expect(parseScheduleTimes(["25:00"])).toBeNull();
    expect(parseScheduleTimes("09:00")).toBeNull();
  });

  it("每天定时仅在匹配的上海时间点触发一次", () => {
    const state: SyncScheduleState = { lastRunAtMs: null, lastDailyKey: null };
    const settings = { mode: "daily" as const, times: ["09:00", "18:00"], intervalHours: 4 };
    expect(isSyncDue(settings, new Date("2026-12-31T00:59:00Z"), state)).toBe(false);
    expect(isSyncDue(settings, new Date("2026-12-31T01:00:00Z"), state)).toBe(true);
    expect(isSyncDue(settings, new Date("2026-12-31T01:00:30Z"), state)).toBe(false);
    expect(isSyncDue(settings, new Date("2026-12-31T10:00:00Z"), state)).toBe(true);
    expect(isSyncDue(settings, new Date("2027-01-01T01:00:00Z"), state)).toBe(true);
  });

  it("间隔同步按小时触发，仅手动永不自动触发", () => {
    const state: SyncScheduleState = { lastRunAtMs: Date.parse("2026-12-31T00:00:00Z"), lastDailyKey: null };
    const settings = { mode: "interval" as const, times: ["09:00"], intervalHours: 4 };
    expect(isSyncDue(settings, new Date("2026-12-31T03:59:00Z"), state)).toBe(false);
    expect(isSyncDue(settings, new Date("2026-12-31T04:00:00Z"), state)).toBe(true);
    expect(isSyncDue(settings, new Date("2026-12-31T05:00:00Z"), state)).toBe(false);
    expect(
      isSyncDue({ mode: "manual", times: ["09:00"], intervalHours: 4 }, new Date("2026-12-31T04:00:00Z"), state),
    ).toBe(false);
  });
});
