import type { ConnectorPlatformId } from "./adapters/common/types.ts";
import type { ConnectorSyncOutcome } from "./contract.ts";

export const DEFAULT_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type SchedulerTimer = ReturnType<typeof setInterval>;

export type SyncSchedulerOptions = {
  enabled: boolean;
  platforms: ConnectorPlatformId[];
  runPlatform: (
    platform: ConnectorPlatformId,
    trigger: "manual" | "scheduled",
  ) => Promise<ConnectorSyncOutcome>;
  isDisabled?: (platform: ConnectorPlatformId) => boolean;
  /** 可选：动态判断是否启用（例如数据库里切到「仅手动同步」）。 */
  isEnabled?: () => boolean;
  /** 可选：到点才执行（例如按每天定时/间隔同步设置）。 */
  shouldRun?: () => boolean;
  /** 可选：每次 tick 前刷新远程设置（例如从工作台拉取同步时间）。 */
  beforeTick?: () => Promise<void> | void;
  intervalMs?: number;
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
  onError?: (message: string) => void;
};

export type SyncScheduler = {
  start(): void;
  stop(): void;
  tick(): Promise<void>;
  recordOutcome(outcome: Pick<ConnectorSyncOutcome, "platform" | "status" | "errorKind">): void;
  resume(): void;
  isBlocked(platform: ConnectorPlatformId): boolean;
  getState(): { enabled: boolean; stoppedForLogin: boolean };
};

export function createSyncScheduler(options: SyncSchedulerOptions): SyncScheduler {
  const intervalMs = options.intervalMs ?? DEFAULT_SYNC_INTERVAL_MS;
  const setIntervalFn = options.setIntervalFn ?? setInterval;
  const clearIntervalFn = options.clearIntervalFn ?? clearInterval;
  const loginRequiredPlatforms = new Set<ConnectorPlatformId>();
  let timer: SchedulerTimer | null = null;
  let ticking = false;

  function clearTimer(): void {
    if (timer !== null) {
      clearIntervalFn(timer);
      timer = null;
    }
  }

  const scheduler: SyncScheduler = {
    start() {
      if (!options.enabled || timer !== null) {
        return;
      }
      timer = setIntervalFn(() => {
        void scheduler.tick();
      }, intervalMs);
      // 测试或 CLI 退出时不要因定时器阻止进程结束；HTTP 服务本身会保持进程存活。
      const maybeTimer = timer as unknown as { unref?: () => void };
      maybeTimer.unref?.();
    },
    stop() {
      clearTimer();
    },
    recordOutcome(outcome) {
      if (outcome.status === "login_required" || outcome.errorKind === "login_required") {
        loginRequiredPlatforms.add(outcome.platform);
        return;
      }
      if (outcome.status === "succeeded") {
        loginRequiredPlatforms.delete(outcome.platform);
      }
    },
    resume() {
      loginRequiredPlatforms.clear();
      if (options.enabled && timer === null) {
        scheduler.start();
      }
    },
    isBlocked(platform) {
      return loginRequiredPlatforms.has(platform);
    },
    getState() {
      return {
        enabled: options.isEnabled ? options.isEnabled() : options.enabled,
        stoppedForLogin: loginRequiredPlatforms.size > 0,
      };
    },
    async tick() {
      if (!options.enabled || ticking) {
        return;
      }
      if (options.beforeTick) {
        try {
          await options.beforeTick();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          options.onError?.(`刷新同步设置失败：${message}`);
        }
      }
      if (options.shouldRun && !options.shouldRun()) {
        return;
      }
      ticking = true;
      try {
        for (const platform of options.platforms) {
          if (loginRequiredPlatforms.has(platform)) {
            continue;
          }
          if (options.isDisabled?.(platform)) {
            continue;
          }
          try {
            const outcome = await options.runPlatform(platform, "scheduled");
            scheduler.recordOutcome(outcome);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            options.onError?.(`定时同步 ${platform} 失败：${message}`);
          }
        }
      } finally {
        ticking = false;
      }
    },
  };

  return scheduler;
}

export function isScheduledSyncEnabled(
  envValue: string | undefined = process.env.CONNECTOR_SCHEDULED_SYNC,
): boolean {
  if (!envValue) {
    return true;
  }
  const normalized = envValue.trim().toLowerCase();
  return !["off", "false", "0", "disabled", "no"].includes(normalized);
}
