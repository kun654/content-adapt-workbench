"use client";

import { useState, useTransition } from "react";
import { loadDemoDataAction } from "@/app/actions/traffic";
import { Button } from "@/components/ui/button";

export type DeveloperDiagnostics = {
  appVersion: string;
  connectorStatus: string;
  assistantStatus: string;
  syncMode: string;
  spaceMode: string;
  dataPath: string;
};

export function DeveloperTools({
  diagnostics,
  demoSpaceAvailable,
}: {
  diagnostics: DeveloperDiagnostics;
  demoSpaceAvailable: boolean;
}) {
  const [logsOpen, setLogsOpen] = useState(false);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [demoMessage, setDemoMessage] = useState<string | null>(null);
  const [demoPending, startDemo] = useTransition();
  const diagnosticJson = JSON.stringify(diagnostics, null, 2);

  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(diagnosticJson);
      setCopyMessage("诊断信息已复制（不含密钥与绝对路径）。");
    } catch {
      setCopyMessage("复制失败，请手动复制下方诊断信息。");
    }
  }

  function resetDemo() {
    startDemo(async () => {
      try {
        window.localStorage.removeItem("workbench:hot-favorites");
        window.localStorage.removeItem("workbench:hot-news-favorites");
      } catch {
        // 本地收藏清理失败不影响服务端演示数据重置。
      }
      const result = await loadDemoDataAction();
      setDemoMessage(result.message ?? (result.ok ? "演示数据已重置。" : "重置演示数据失败。"));
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setLogsOpen((value) => !value)}
          aria-expanded={logsOpen}
        >
          打开日志
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void copyDiagnostics()}>
          复制诊断信息
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!demoSpaceAvailable || demoPending}
          onClick={resetDemo}
          title={demoSpaceAvailable ? undefined : "仅在开发模式演示空间可用"}
        >
          {demoPending ? "重置中…" : "重置演示数据"}
        </Button>
      </div>

      {logsOpen ? (
        <p
          data-testid="developer-logs-note"
          className="rounded-[4px] border border-border bg-[var(--color-surface-muted)]/60 px-3 py-2 text-[12.5px] leading-relaxed text-muted-foreground"
        >
          浏览器无法直接打开本机日志目录。连接器与 AI 助手的日志输出在启动它们的终端窗口：请查看运行
          <code className="mx-1 rounded-[3px] border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]">
            npm run connector
          </code>
          或
          <code className="mx-1 rounded-[3px] border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]">
            npm run worker
          </code>
          的终端；服务端请求日志在运行
          <code className="mx-1 rounded-[3px] border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]">
            npm run dev
          </code>
          或
          <code className="mx-1 rounded-[3px] border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]">
            npm run start
          </code>
          的终端。
        </p>
      ) : null}

      {copyMessage ? (
        <p role="status" data-testid="developer-copy-message" className="text-[12px] text-muted-foreground">
          {copyMessage}
        </p>
      ) : null}
      <details className="rounded-[4px] border border-border bg-card/70 p-3 text-xs">
        <summary className="cursor-pointer text-muted-foreground">查看诊断信息</summary>
        <pre
          data-testid="developer-diagnostic-output"
          className="mt-2 overflow-x-auto break-all whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed"
        >
          {diagnosticJson}
        </pre>
      </details>

      {!demoSpaceAvailable ? (
        <p data-testid="developer-demo-unavailable" className="text-[12px] text-muted-foreground">
          重置演示数据仅在开发模式的演示空间可用；当前空间不会修改数据。
        </p>
      ) : (
        <p className="text-[12px] text-muted-foreground">
          重置演示数据会重新加载四个平台近 7 天的示例记录，并清理本机热点收藏。
        </p>
      )}
      {demoMessage ? (
        <p role="status" data-testid="developer-demo-message" className="text-[12px] text-muted-foreground">
          {demoMessage}
        </p>
      ) : null}
    </div>
  );
}
