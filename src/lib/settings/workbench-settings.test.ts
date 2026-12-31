import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import {
  computeNextSyncLabel,
  DEFAULT_WORKBENCH_SETTINGS,
  getWorkbenchSettings,
  nextDailySyncAt,
  SettingsValidationError,
  updateAssistantPreferences,
  updateExportScope,
  updateSyncSettings,
} from "./workbench-settings";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-settings-");
});

afterAll(async () => {
  await testDb.cleanup();
});

describe("工作台设置持久化", () => {
  it("默认值包含同步时间、助手偏好与导出范围", () => {
    const db = testDb.db;
    const settings = getWorkbenchSettings(db);
    expect(settings.sync).toEqual(DEFAULT_WORKBENCH_SETTINGS.sync);
    expect(settings.assistant).toEqual({ showPoints: true, attachProject: true, confirmPublish: true });
    expect(settings.exportScope).toEqual({ content: true, schedule: true, data: true, prefs: false });
    expect(settings.autoBackup).toBe(true);
  });

  it("同步时间去重排序、至少保留一个且间隔 1–24", () => {
    const db = testDb.db;
    const saved = updateSyncSettings(db, {
      mode: "daily",
      times: ["18:00", "09:00", "18:00"],
      intervalHours: 6,
      scope: { content: true, followers: false, comments: true },
    });
    expect(saved.sync).toEqual({
      mode: "daily",
      times: ["09:00", "18:00"],
      intervalHours: 6,
      scope: { content: true, followers: false, comments: true },
    });
    expect(getWorkbenchSettings(db).sync.times).toEqual(["09:00", "18:00"]);
    expect(() => updateSyncSettings(db, { times: [] })).toThrow(SettingsValidationError);
    expect(() => updateSyncSettings(db, { times: ["25:00"] })).toThrow(SettingsValidationError);
    expect(() => updateSyncSettings(db, { intervalHours: 0 })).toThrow(SettingsValidationError);
    expect(() => updateSyncSettings(db, { intervalHours: 25 })).toThrow(SettingsValidationError);
    expect(() =>
      updateSyncSettings(db, { scope: { content: false, followers: false, comments: false } }),
    ).toThrow(SettingsValidationError);
    expect(() => updateSyncSettings(db, { mode: "hourly" })).toThrow(SettingsValidationError);
  });

  it("助手偏好强制开启发布前确认，导出范围可独立保存", () => {
    const db = testDb.db;
    const assistant = updateAssistantPreferences(db, {
      showPoints: false,
      attachProject: false,
      confirmPublish: false,
    });
    expect(assistant.assistant).toEqual({
      showPoints: false,
      attachProject: false,
      confirmPublish: true,
    });
    const scope = updateExportScope(db, { content: true, schedule: false, data: true, prefs: true });
    expect(scope.exportScope).toEqual({ content: true, schedule: false, data: true, prefs: true });
    expect(getWorkbenchSettings(db).exportScope.prefs).toBe(true);
  });

  it("Asia/Shanghai 下一次同步文案与下一次每日时间点", () => {
    // 2026-12-31 10:30 Asia/Shanghai = 02:30 UTC
    const morning = new Date("2026-12-31T02:30:00Z");
    expect(computeNextSyncLabel(DEFAULT_WORKBENCH_SETTINGS.sync, morning)).toBe("今天 18:00");
    const evening = new Date("2026-12-31T11:00:00Z"); // 19:00 Shanghai
    expect(computeNextSyncLabel(DEFAULT_WORKBENCH_SETTINGS.sync, evening)).toBe("明天 09:00");
    expect(
      computeNextSyncLabel({ ...DEFAULT_WORKBENCH_SETTINGS.sync, mode: "interval", intervalHours: 4 }, morning),
    ).toBe("约 4 小时后");
    expect(
      computeNextSyncLabel({ ...DEFAULT_WORKBENCH_SETTINGS.sync, mode: "manual" }, morning),
    ).toBe("仅手动同步");
    const next = nextDailySyncAt(["09:00", "18:00"], morning);
    expect(next?.toISOString()).toBe("2026-12-31T10:00:00.000Z");
    const nextDay = nextDailySyncAt(["09:00", "18:00"], evening);
    expect(nextDay?.toISOString()).toBe("2027-01-01T01:00:00.000Z");
  });
});
