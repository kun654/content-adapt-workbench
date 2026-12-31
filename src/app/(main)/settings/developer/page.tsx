import type { Metadata } from "next";
import Link from "next/link";
import packageJson from "../../../../../package.json";
import { DeveloperTools } from "@/components/settings/developer-tools";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { getWorkerAvailability } from "@/lib/agent/worker-heartbeat";
import { fetchConnectorStatus } from "@/lib/connector/client";
import { getDb } from "@/lib/db";
import { getWorkbenchSettings } from "@/lib/settings/workbench-settings";
import { SYNC_MODE_LABELS } from "@/lib/settings/types";
import { getSpaceMode } from "@/lib/shared/space-mode-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "开发者选项 · 创作工作台",
};

export default async function DeveloperSettingsPage() {
  const [statusResult, db, spaceMode] = await Promise.all([
    fetchConnectorStatus(),
    getDb(),
    getSpaceMode(),
  ]);
  const settings = getWorkbenchSettings(db);
  const worker = getWorkerAvailability(db);
  const connectorStatus = statusResult.reachable ? "运行中" : "未运行";
  const assistantStatus = worker.available ? "已运行" : "未运行";

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="开发者选项"
        description="排查连接或数据问题时使用，普通创作不需要打开。"
      />

      <SettingsSection
        title="本机服务状态"
        description="连接器、AI 助手后台与本地数据都运行在你的电脑上；以下状态为当前实时探测结果。"
      >
        <dl className="flex flex-col divide-y divide-border text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0">
            <dt className="text-muted-foreground">本机数据目录</dt>
            <dd className="font-mono text-[12px]">data/workbench.db（相对项目根目录）</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-muted-foreground">连接器状态</dt>
            <dd
              data-testid="developer-connector-status"
              className={
                statusResult.reachable
                  ? "font-semibold text-[var(--color-success)]"
                  : "font-semibold text-muted-foreground"
              }
            >
              {connectorStatus}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <dt className="text-muted-foreground">助手后台</dt>
            <dd
              data-testid="developer-assistant-status"
              className={
                worker.available
                  ? "font-semibold text-[var(--color-success)]"
                  : "font-semibold text-muted-foreground"
              }
            >
              {assistantStatus}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 last:pb-0">
            <dt className="text-muted-foreground">应用版本</dt>
            <dd data-testid="developer-app-version" className="font-semibold">
              {packageJson.version}
            </dd>
          </div>
        </dl>
        <div className="mt-4">
          <DeveloperTools
            demoSpaceAvailable={spaceMode === "demo"}
            diagnostics={{
              appVersion: packageJson.version,
              connectorStatus,
              assistantStatus,
              syncMode: SYNC_MODE_LABELS[settings.sync.mode],
              spaceMode,
              dataPath: "data/workbench.db",
            }}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title="本机服务启动方式"
        description="连接器负责同步作品、评论并在浏览器中预填发布页；AI 助手后台负责执行模型任务。"
      >
        <div className="flex flex-col gap-3 text-sm leading-relaxed">
          <p className="text-muted-foreground">
            平台连接器只监听本机回环地址（127.0.0.1），不会上传 Cookie 或平台密码。在终端执行：
          </p>
          <code className="w-fit max-w-full overflow-x-auto rounded-[4px] bg-[var(--color-surface-muted)] px-2.5 py-1.5 font-mono text-xs">
            npm run connector
          </code>
          <p className="text-muted-foreground">
            使用 Docker 容器部署时，容器默认无法访问宿主机回环上的连接器（Docker bridge 网络），请改用 CSV 导入或复制引导。
          </p>
          <p className="text-muted-foreground">
            遇到「AI 助手暂不可用」时，在终端执行：
          </p>
          <code className="w-fit max-w-full overflow-x-auto rounded-[4px] bg-[var(--color-surface-muted)] px-2.5 py-1.5 font-mono text-xs">
            npm run worker
          </code>
        </div>
      </SettingsSection>

      <SettingsSection
        title="数据与诊断"
        description="以下入口面向排查问题，修改数据前请先备份。"
      >
        <ul className="flex flex-col gap-2 text-sm">
          <li>
            <a
              href="/api/data/export"
              download="workbench-data-export.json"
              className="text-[var(--color-brand-ink)] hover:underline"
            >
              下载本地数据 JSON 导出
            </a>
          </li>
          <li>
            <Link href="/settings/data" className="text-[var(--color-brand-ink)] hover:underline">
              数据与导入 / 清空全部数据
            </Link>
          </li>
          <li>
            <Link href="/settings/memory" className="text-[var(--color-brand-ink)] hover:underline">
              记忆管理：查看记忆条目、版本历史与软删除记录
            </Link>
          </li>
        </ul>
        <p className="text-xs leading-relaxed text-muted-foreground">
          清空全部数据前，如需保留数据库备份，可复制本机工作台的数据文件；清空操作不可恢复。
        </p>
      </SettingsSection>
    </div>
  );
}
