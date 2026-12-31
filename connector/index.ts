import readline from "node:readline/promises";
import { CONNECTOR_PLATFORM_IDS } from "./adapters/common/types.ts";
import { loadAdapterCatalog } from "./adapters/registry.ts";
import { createBrowserController, normalizeBrowserChannel } from "./browser.ts";
import { acquireInstanceLock } from "./lock.ts";
import { createPlatformSerializer } from "./platform-serializer.ts";
import { createConnectorRuntime, type ConnectorRuntime } from "./runtime.ts";
import {
  createSyncScheduler,
  isScheduledSyncEnabled,
} from "./scheduler.ts";
import {
  DEFAULT_SYNC_SCHEDULE,
  isSyncDue,
  type SyncScheduleSettings,
  type SyncScheduleState,
} from "./sync-schedule.ts";
import { startConnectorServer } from "./server.ts";
import {
  acceptRisk,
  getProfileDir,
  getStatePath,
  loadState,
  savePairedToken,
} from "./state.ts";
import {
  fetchSyncSchedule,
  ingestBatchToWorkbench,
  ingestCommentsToWorkbench,
  pairWithWorkbench,
  submitReceiptToWorkbench,
} from "./workbench-client.ts";

function printRiskNotice(): void {
  console.log(`
================ 连接器使用风险告知 ================
1. 本连接器通过本机系统浏览器（Microsoft Edge / Google Chrome）的持久化 profile 访问 4 个平台的创作后台，属于本地浏览器自动化；第三方自动化方式可能被平台判定为风险，可能导致账号受限，本工具不承诺不封号。
2. 连接器只做只读同步（读取你自己账号的作品与数据）以及后续版本中的发布页预填；连接器不会替你提交或发布内容，只打开只读页面与后续预填页面，最终由你在浏览器中亲手发布。
3. 登录态只保存在连接器本地浏览器 profile 中，配对令牌只保存在连接器本地状态文件；工作台不读取或导出 Cookie，也不保存平台密码。
4. 同一时间只运行一个连接器实例；遇到验证码、风控或页面改版时，连接器会停止该平台并提示原因，不会绕过验证，也不会循环重试。
5. 平台页面可能随时改版，连接器不承诺页面结构长期不变；如选择器失效需要更新对应平台的 adapter.config.json，并在真实页面核对后手工更新 verifiedAt。
==================================================
`);
}

function getArgValue(name: string): string | null {
  const args = process.argv.slice(2);
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === name) {
      return args[index + 1] ?? "";
    }
    if (arg.startsWith(`${name}=`)) {
      return arg.slice(name.length + 1);
    }
  }
  return null;
}

async function askQuestion(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const acceptRiskFlag = args.includes("--accept-risk");
  const statePath = getStatePath();
  let state: ReturnType<typeof loadState>;

  try {
    state = loadState(statePath);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
    return;
  }

  if (!state.riskAccepted) {
    printRiskNotice();
    if (!acceptRiskFlag) {
      if (!process.stdin.isTTY) {
        console.error(
          "未确认风险告知：非交互环境下连接器不会启动，也不会打开任何平台页面。请在终端确认风险或使用 --accept-risk 参数后重新运行。",
        );
        process.exitCode = 1;
        return;
      }
      const answer = await askQuestion(
        "请输入「确认」表示你已阅读并同意以上风险告知（其他输入将退出）：",
      );
      if (answer.trim() !== "确认") {
        console.error("未确认风险告知，连接器已退出，不会打开任何平台页面。");
        process.exitCode = 1;
        return;
      }
    }
    try {
      state = acceptRisk(statePath);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
      return;
    }
  }

  let lock;
  try {
    lock = acquireInstanceLock();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
    return;
  }
  let lockReleased = false;
  const releaseLock = () => {
    if (lockReleased) {
      return;
    }
    lockReleased = true;
    lock.release();
  };

  let browser: ReturnType<typeof createBrowserController> | null = null;
  let serverHandle: Awaited<ReturnType<typeof startConnectorServer>> | null = null;
  let scheduler: ReturnType<typeof createSyncScheduler> | null = null;

  try {
    let pairCode = getArgValue("--pair");
    if (pairCode !== null && !pairCode.trim()) {
      console.error("--pair 后需要提供设置页生成的配对码。");
      process.exitCode = 1;
      return;
    }
    if (!state.token && !pairCode && process.stdin.isTTY) {
      const answer = await askQuestion(
        "请输入设置页 /settings/connections 生成的配对码（直接回车可跳过，稍后重新运行 npm run connector -- --pair <配对码> 完成配对）：",
      );
      if (answer.trim()) {
        pairCode = answer.trim();
      } else {
        pairCode = null;
      }
    }

    if (pairCode) {
      try {
        const paired = await pairWithWorkbench(pairCode);
        savePairedToken(statePath, paired.token, paired.tokenId);
        state = loadState(statePath);
        console.log("配对成功：访问令牌已保存在连接器本地状态文件。");
      } catch (error) {
        console.error(
          `配对失败：${error instanceof Error ? error.message : String(error)}`,
        );
        process.exitCode = 1;
        return;
      }
    }

    const channel = normalizeBrowserChannel();

    const catalog = loadAdapterCatalog();
    for (const [platform, message] of catalog.errors) {
      console.error(`[适配器配置错误] ${platform}：${message}（该平台已停止同步，其他平台不受影响）`);
    }
    if (catalog.adapters.size === 0) {
      console.error("所有平台适配器配置均无效，连接器无法启动，请先修复 adapter.config.json。");
      process.exitCode = 1;
      return;
    }

    const allowedHosts = Array.from(
      new Set(
        Array.from(catalog.adapters.values()).flatMap(
          (adapter) => adapter.config.allowedHosts,
        ),
      ),
    );

    browser = createBrowserController({
      profileDir: getProfileDir(),
      allowedHosts,
      channel,
    });

    const serialize = createPlatformSerializer();
    const scheduledEnabled = isScheduledSyncEnabled();
    const runtimeHolder: { current: ConnectorRuntime | null } = { current: null };

    const scheduleState: SyncScheduleState = {
      lastRunAtMs: Date.now(),
      lastDailyKey: null,
    };
    let syncSchedule: SyncScheduleSettings = DEFAULT_SYNC_SCHEDULE;
    const refreshSyncSchedule = async () => {
      if (!state.token) return;
      try {
        syncSchedule = await fetchSyncSchedule(state.token);
      } catch (error) {
        console.error(
          `[同步设置] 读取工作台同步时间失败，暂时沿用上次设置：${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    };
    await refreshSyncSchedule();
    scheduler = createSyncScheduler({
      enabled: scheduledEnabled,
      intervalMs: 60_000,
      isEnabled: () => scheduledEnabled && syncSchedule.mode !== "manual",
      shouldRun: () => isSyncDue(syncSchedule, new Date(), scheduleState),
      beforeTick: refreshSyncSchedule,
      platforms: [...CONNECTOR_PLATFORM_IDS],
      runPlatform: (platform, trigger) => {
        if (!runtimeHolder.current) {
          throw new Error("连接器运行时尚未初始化。");
        }
        return runtimeHolder.current.sync(platform, trigger);
      },
      isDisabled: (platform) => loadState(statePath).disabledPlatforms.includes(platform),
      onError: (message) => console.error(`[定时同步] ${message}`),
    });

    const runtime = createConnectorRuntime({
      statePath,
      catalog,
      browser,
      scheduler,
      serialize,
      pairClient: pairWithWorkbench,
      ingestClient: ingestBatchToWorkbench,
      commentIngestClient: ingestCommentsToWorkbench,
      receiptClient: submitReceiptToWorkbench,
    });
    runtimeHolder.current = runtime;

    serverHandle = await startConnectorServer(runtime);
    console.log(`连接器已启动：${serverHandle.url}（仅监听 127.0.0.1）。`);
    console.log(
      `系统浏览器：${channel}（可见窗口，profile 目录：${getProfileDir()}）；定时同步：${
        !scheduledEnabled
          ? "已关闭"
          : syncSchedule.mode === "manual"
            ? "仅手动"
            : syncSchedule.mode === "interval"
              ? `每 ${syncSchedule.intervalHours} 小时`
              : `每天 ${syncSchedule.times.join("、")}`
      }。`,
    );
    if (!state.token) {
      console.log(
        "当前尚未配对：请在设置页生成配对码，然后停止本进程并重新运行 npm run connector -- --pair <配对码>。",
      );
    }
    scheduler.start();

    let shuttingDown = false;
    const shutdown = async () => {
      if (shuttingDown) {
        return;
      }
      shuttingDown = true;
      scheduler?.stop();
      if (serverHandle) {
        await serverHandle.close().catch(() => undefined);
      }
      if (browser) {
        await browser.close().catch(() => undefined);
      }
      releaseLock();
      process.exit(0);
    };
    process.on("SIGINT", () => {
      void shutdown();
    });
    process.on("SIGTERM", () => {
      void shutdown();
    });
  } catch (error) {
    scheduler?.stop();
    if (serverHandle) {
      await serverHandle.close().catch(() => undefined);
    }
    if (browser) {
      await browser.close().catch(() => undefined);
    }
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    releaseLock();
  }
}

void main();
