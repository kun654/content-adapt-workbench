import { describe, expect, it } from "vitest";
import {
  getMonthCalendar,
  getMonthRange,
  getWeekCalendar,
  getWeekRange,
  groupEntriesByDate,
  shiftMonthAnchor,
  shiftWeekAnchor,
} from "./calendar";
import { parseDateTimeInput, toDateKey, toDateTimeLocalValue } from "@/lib/shared/time";

describe("时间输入解析与本地时区转换", () => {
  it("无时区 datetime-local 按 Asia/Shanghai 解释为 UTC", () => {
    expect(parseDateTimeInput("2026-12-27T09:30")?.toISOString()).toBe(
      "2026-12-27T01:30:00.000Z",
    );
    expect(parseDateTimeInput("2026-12-27 09:30:15")?.toISOString()).toBe(
      "2026-12-27T01:30:15.000Z",
    );
  });

  it("带 Z 或偏移量的输入按自身时区解析", () => {
    expect(parseDateTimeInput("2026-12-27T09:30:00Z")?.toISOString()).toBe(
      "2026-12-27T09:30:00.000Z",
    );
    expect(parseDateTimeInput("2026-12-27T09:30:00+08:00")?.toISOString()).toBe(
      "2026-12-27T01:30:00.000Z",
    );
  });

  it("拒绝空值、只有日期、非法日历日期和非法时间", () => {
    for (const value of [
      "",
      "   ",
      "2026-12-27",
      "2026-02-30T10:00",
      "2026-13-01T10:00",
      "2026-12-27T24:00",
      "2026-12-27T10:60",
      "not-a-date",
      null,
      undefined,
    ]) {
      expect(parseDateTimeInput(value)).toBeNull();
    }
  });

  it("按 Asia/Shanghai 生成日期 key 与 datetime-local 值", () => {
    const date = new Date("2026-12-26T16:30:00.000Z");
    expect(toDateKey(date)).toBe("2026-12-27");
    expect(toDateTimeLocalValue(date)).toBe("2026-12-27T00:30");
    expect(toDateTimeLocalValue(new Date("2026-12-27T15:59:00.000Z"))).toBe(
      "2026-12-27T23:59",
    );
  });
});

describe("Asia/Shanghai 周与月边界", () => {
  it("周从周一开始，周日结束，并换算为 UTC 区间", () => {
    const sunday = getWeekRange("2026-12-27");
    expect(sunday.startKey).toBe("2026-12-21");
    expect(sunday.endKey).toBe("2026-12-27");
    expect(sunday.days).toHaveLength(7);
    expect(sunday.start.toISOString()).toBe("2026-12-20T16:00:00.000Z");
    expect(sunday.end.toISOString()).toBe("2026-12-27T16:00:00.000Z");

    const monday = getWeekRange("2026-12-28");
    expect(monday.startKey).toBe("2026-12-28");
    expect(monday.endKey).toBe("2027-01-03");
    expect(monday.start.toISOString()).toBe("2026-12-27T16:00:00.000Z");
    expect(monday.end.toISOString()).toBe("2027-01-03T16:00:00.000Z");
  });

  it("周历包含一整周，跨周平移按 7 天计算", () => {
    const week = getWeekCalendar("2026-12-27");
    expect(week.weeks).toEqual([
      [
        "2026-12-21",
        "2026-12-22",
        "2026-12-23",
        "2026-12-24",
        "2026-12-25",
        "2026-12-26",
        "2026-12-27",
      ],
    ]);
    expect(shiftWeekAnchor("2026-12-28", -1)).toBe("2026-12-21");
    expect(shiftWeekAnchor("2026-12-28", 1)).toBe("2027-01-04");
  });

  it("月边界按本地日历月计算，闰年二月为 29 天", () => {
    const february = getMonthRange("2026-02-15");
    expect(february.startKey).toBe("2026-02-01");
    expect(february.endKey).toBe("2026-02-28");
    expect(february.days).toHaveLength(28);
    expect(february.start.toISOString()).toBe("2026-01-31T16:00:00.000Z");
    expect(february.end.toISOString()).toBe("2026-02-28T16:00:00.000Z");

    const leap = getMonthRange("2028-02-10");
    expect(leap.endKey).toBe("2028-02-29");
    expect(leap.days).toHaveLength(29);

    const december = getMonthRange("2026-12-27");
    expect(december.endKey).toBe("2026-12-31");
    expect(december.end.toISOString()).toBe("2026-12-31T16:00:00.000Z");
  });

  it("月历网格补齐整周，且始终为 7 列", () => {
    const month = getMonthCalendar("2026-12-15");
    expect(month.monthKey).toBe("2026-12");
    expect(month.weeks.length).toBeGreaterThanOrEqual(4);
    expect(month.weeks.every((week) => week.length === 7)).toBe(true);
    expect(month.weeks[0][0]).toBe("2026-11-30");
    expect(month.weeks.at(-1)?.at(-1)).toBe("2027-01-03");
    expect(month.start.toISOString()).toBe("2026-11-29T16:00:00.000Z");
    expect(month.end.toISOString()).toBe("2027-01-03T16:00:00.000Z");
  });

  it("按月平移时对月末日期做 clamp", () => {
    expect(shiftMonthAnchor("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftMonthAnchor("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftMonthAnchor("2026-12-15", 1)).toBe("2027-01-15");
    expect(shiftMonthAnchor("2026-01-15", -1)).toBe("2025-12-15");
  });
});

describe("按本地日期分组排期", () => {
  it("跨 UTC 日边界的条目按 Asia/Shanghai 归入同一天并排序", () => {
    const lateNight = { scheduledAt: new Date("2026-12-26T16:30:00.000Z") };
    const evening = { scheduledAt: new Date("2026-12-27T15:59:00.000Z") };
    const nextDay = { scheduledAt: new Date("2026-12-27T16:00:00.000Z") };
    const grouped = groupEntriesByDate([evening, nextDay, lateNight]);

    expect([...grouped.keys()]).toEqual(["2026-12-27", "2026-12-28"]);
    expect(grouped.get("2026-12-27")).toEqual([lateNight, evening]);
    expect(grouped.get("2026-12-28")).toEqual([nextDay]);
  });
});
