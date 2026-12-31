import { describe, expect, it } from "vitest";
import { buildReminders, REMINDER_WINDOW_MS, type ReminderItem } from "./reminders";
import type { CalendarEntry } from "./types";

function entry(
  id: string,
  scheduledAt: string,
  overrides: Partial<CalendarEntry> = {},
): CalendarEntry {
  return {
    id,
    projectId: "project-1",
    projectTitle: `项目 ${id}`,
    platform: "xiaohongshu",
    scheduledAt: new Date(scheduledAt),
    receiptStatus: "pending",
    receiptPublishedAt: null,
    receiptLink: null,
    receiptSource: "manual",
    autoPublish: false,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

function ids(items: ReminderItem[]) {
  return items.map((item) => `${item.id}:${item.reminderKind}`);
}

describe("站内发布提醒", () => {
  const now = new Date("2026-12-27T04:00:00.000Z");

  it("包含已逾期与 24 小时内未发布条目，并排除已发布和超过窗口的条目", () => {
    const result = buildReminders(
      [
        entry("overdue", "2026-12-27T02:00:00.000Z"),
        entry("now", "2026-12-27T04:00:00.000Z"),
        entry("upcoming", "2026-12-27T12:00:00.000Z"),
        entry("boundary", "2026-12-28T04:00:00.000Z"),
        entry("too-far", "2026-12-28T04:00:00.001Z"),
        entry("done", "2026-12-27T02:00:00.000Z", { receiptStatus: "published" }),
        entry("partial", "2026-12-27T06:00:00.000Z", { receiptStatus: "partial" }),
      ],
      now,
    );

    expect(ids(result)).toEqual([
      "overdue:overdue",
      "now:upcoming",
      "partial:upcoming",
      "upcoming:upcoming",
      "boundary:upcoming",
    ]);
  });

  it("按计划时间升序排列，且不修改原数组", () => {
    const source = [
      entry("later", "2026-12-27T10:00:00.000Z"),
      entry("earlier", "2026-12-27T01:00:00.000Z"),
    ];
    const result = buildReminders(source, now);
    expect(result.map((item) => item.id)).toEqual(["earlier", "later"]);
    expect(source.map((item) => item.id)).toEqual(["later", "earlier"]);
    expect(REMINDER_WINDOW_MS).toBe(24 * 60 * 60 * 1000);
  });

  it("窗口可配置，空列表返回空数组", () => {
    const result = buildReminders(
      [entry("one-hour", "2026-12-27T05:00:00.000Z")],
      now,
      60 * 60 * 1000,
    );
    expect(result.map((item) => item.id)).toEqual(["one-hour"]);
    expect(buildReminders([], now)).toEqual([]);
  });
});
