import { describe, expect, it, vi } from "vitest";
import type { ConnectorPlatformId } from "./adapters/common/types.ts";
import type { ConnectorSyncOutcome } from "./contract.ts";
import { createPlatformSerializer } from "./platform-serializer.ts";
import {
  createSyncScheduler,
  DEFAULT_SYNC_INTERVAL_MS,
  isScheduledSyncEnabled,
} from "./scheduler.ts";

function outcome(
  platform: ConnectorPlatformId,
  status: ConnectorSyncOutcome["status"],
  errorKind: ConnectorSyncOutcome["errorKind"] = null,
): ConnectorSyncOutcome {
  return {
    ok: status === "succeeded",
    platform,
    batchId: `${platform}-${status}`,
    adapterVersion: "1.0.0",
    status,
    recordCount: 0,
    errorKind,
    errorMessage: errorKind ? "错误" : null,
    message: status,
  };
}

describe("低频定时同步调度器", () => {
  it("默认每日一次，可通过环境变量关闭", () => {
    const timers: Array<{ cb: () => void; ms: number }> = [];
    const intervalMock = ((cb: () => void, ms: number) => {
      timers.push({ cb, ms });
      return 1 as unknown as ReturnType<typeof setInterval>;
    }) as unknown as typeof setInterval;
    const clearMock = vi.fn() as unknown as typeof clearInterval;
    const scheduler = createSyncScheduler({
      enabled: true,
      platforms: ["xiaohongshu", "douyin"],
      runPlatform: vi.fn(async (platform) => outcome(platform, "succeeded")),
      setIntervalFn: intervalMock,
      clearIntervalFn: clearMock,
    });
    scheduler.start();
    expect(timers).toHaveLength(1);
    expect(timers[0].ms).toBe(DEFAULT_SYNC_INTERVAL_MS);
    scheduler.start();
    expect(timers).toHaveLength(1);
    scheduler.stop();
    expect(clearMock).toHaveBeenCalledTimes(1);

    expect(isScheduledSyncEnabled(undefined)).toBe(true);
    expect(isScheduledSyncEnabled("on")).toBe(true);
    expect(isScheduledSyncEnabled("off")).toBe(false);
    expect(isScheduledSyncEnabled("false")).toBe(false);
    expect(isScheduledSyncEnabled("0")).toBe(false);
  });

  it("关闭时不注册定时器也不执行同步", async () => {
    const runPlatform = vi.fn(async (platform: ConnectorPlatformId) =>
      outcome(platform, "succeeded"),
    );
    const scheduler = createSyncScheduler({
      enabled: false,
      platforms: ["xiaohongshu"],
      runPlatform,
    });
    scheduler.start();
    await scheduler.tick();
    expect(runPlatform).not.toHaveBeenCalled();
    expect(scheduler.getState()).toEqual({ enabled: false, stoppedForLogin: false });
  });

  it("同一次 tick 各平台串行，失败不做循环重试；登录过期只暂停对应平台", async () => {
    const calls: string[] = [];
    const runPlatform = vi.fn(
      async (platform: ConnectorPlatformId, trigger: "manual" | "scheduled") => {
        calls.push(`${platform}:${trigger}`);
        if (platform === "xiaohongshu") {
          return outcome(platform, "login_required", "login_required");
        }
        if (platform === "douyin") {
          return outcome(platform, "failed", "network");
        }
        return outcome(platform, "succeeded");
      },
    );
    const scheduler = createSyncScheduler({
      enabled: true,
      platforms: ["xiaohongshu", "wechat", "douyin", "shipinhao"],
      runPlatform,
    });

    await scheduler.tick();
    expect(calls).toEqual([
      "xiaohongshu:scheduled",
      "wechat:scheduled",
      "douyin:scheduled",
      "shipinhao:scheduled",
    ]);
    expect(scheduler.isBlocked("xiaohongshu")).toBe(true);
    expect(scheduler.isBlocked("wechat")).toBe(false);
    expect(scheduler.getState().stoppedForLogin).toBe(true);

    calls.length = 0;
    await scheduler.tick();
    expect(calls).toEqual(["wechat:scheduled", "douyin:scheduled", "shipinhao:scheduled"]);

    scheduler.recordOutcome(outcome("xiaohongshu", "succeeded"));
    expect(scheduler.isBlocked("xiaohongshu")).toBe(false);
    expect(scheduler.getState().stoppedForLogin).toBe(false);

    scheduler.recordOutcome(outcome("douyin", "login_required", "login_required"));
    expect(scheduler.isBlocked("douyin")).toBe(true);
    scheduler.resume();
    expect(scheduler.isBlocked("douyin")).toBe(false);
    expect(scheduler.getState().stoppedForLogin).toBe(false);
  });

  it("禁用平台在定时 tick 中被跳过", async () => {
    const runPlatform = vi.fn(async (platform: ConnectorPlatformId) =>
      outcome(platform, "succeeded"),
    );
    const scheduler = createSyncScheduler({
      enabled: true,
      platforms: ["xiaohongshu", "douyin"],
      runPlatform,
      isDisabled: (platform) => platform === "xiaohongshu",
    });
    await scheduler.tick();
    expect(runPlatform).toHaveBeenCalledTimes(1);
    expect(runPlatform).toHaveBeenCalledWith("douyin", "scheduled");
  });

  it("同一平台任务串行执行，不同平台不互相阻塞", async () => {
    const serialize = createPlatformSerializer();
    const events: string[] = [];
    let releaseFirst: () => void = () => undefined;
    const first = serialize("xiaohongshu", async () => {
      events.push("first-start");
      await new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      events.push("first-end");
    });
    const second = serialize("xiaohongshu", async () => {
      events.push("second-start");
    });
    const other = serialize("douyin", async () => {
      events.push("other-start");
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(events).toEqual(["first-start", "other-start"]);
    releaseFirst();
    await Promise.all([first, second, other]);
    expect(events).toEqual([
      "first-start",
      "other-start",
      "first-end",
      "second-start",
    ]);

    const failed = serialize("wechat", async () => {
      throw new Error("失败");
    });
    await expect(failed).rejects.toThrow("失败");
    await expect(serialize("wechat", async () => "继续")).resolves.toBe("继续");
  });
});
