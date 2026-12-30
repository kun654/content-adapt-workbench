import type { Metadata } from "next";
import Link from "next/link";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";

export const metadata: Metadata = {
  title: "开发者选项 · 创作工作台",
};

export default function DeveloperSettingsPage() {
  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="开发者选项"
        description="供本机开发和排查问题使用；普通创作流程不需要打开这里。"
      />

      <SettingsSection
        title="本机服务"
        description="工作台通过本机连接器读取平台数据、通过本机 AI 助手执行模型任务；两者都在你的电脑上运行。"
      >
        <div className="flex flex-col gap-3 text-sm leading-relaxed">
          <p className="text-muted-foreground">
            平台连接器负责同步作品、评论并在浏览器中预填发布页；它只监听本机回环地址（127.0.0.1），不会上传 Cookie 或平台密码。在终端执行以下命令可启动（需要带图形界面的电脑）：
          </p>
          <code className="w-fit max-w-full overflow-x-auto rounded-[10px] bg-[var(--color-surface-muted)] px-2.5 py-1.5 font-mono text-xs">
            npm run connector
          </code>
          <p className="text-muted-foreground">
            使用 Docker 容器部署时，容器默认无法访问宿主机回环上的连接器（Docker bridge 网络），请改用 CSV 导入或复制引导。
          </p>
          <p className="text-muted-foreground">
            AI 助手后台进程负责执行模型任务；遇到「AI 助手暂不可用」时，可在终端执行：
          </p>
          <code className="w-fit max-w-full overflow-x-auto rounded-[10px] bg-[var(--color-surface-muted)] px-2.5 py-1.5 font-mono text-xs">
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
              数据导入导出与清空全部数据
            </Link>
          </li>
          <li>
            <Link href="/settings/memory" className="text-[var(--color-brand-ink)] hover:underline">
              查看记忆条目、版本历史（revision）与软删除记录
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
