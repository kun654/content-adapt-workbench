import type { Metadata } from "next";
import {
  confirmExternalActionAction,
  rejectExternalActionAction,
} from "@/app/actions/data-sources";
import type { GrantToolOption } from "@/components/data-sources/data-source-forms";
import {
  McpSourcesPanel,
  type McpSourceCard,
} from "@/components/data-sources/mcp-sources-panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { getDb } from "@/lib/db";
import {
  defaultEnabledForSuggestion,
  listDataSources,
  listExternalActions,
  suggestCapability,
} from "@/lib/mcp";
import {
  EXTERNAL_ACTION_STATUS_LABELS,
  MCP_CAPABILITY_LABELS,
  MCP_SOURCE_STATUS_LABELS,
} from "@/lib/mcp/labels";
import { formatDateTime } from "@/lib/shared/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "MCP 服务 · 创作工作台",
};

function actionStatusClass(status: string): string {
  if (status === "executed") {
    return "bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "failed" || status === "rejected" || status === "expired") {
    return "bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  if (status === "uncertain") {
    return "bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  if (status === "pending") {
    return "bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]";
}

function resultText(result: unknown): string | null {
  if (result === null || result === undefined) return null;
  if (typeof result === "object" && result !== null && "text" in result) {
    const candidate = (result as { text?: unknown }).text;
    if (typeof candidate === "string") return candidate;
  }
  return JSON.stringify(result);
}

export default async function DataSourcesSettingsPage() {
  const db = await getDb();
  const sources = listDataSources(db);
  const actions = listExternalActions(db, { limit: 100 });
  const sourceCards: McpSourceCard[] = sources.map((source) => {
    const grantByTool = new Map(source.grants.map((grant) => [grant.toolName, grant]));
    const toolOptions: GrantToolOption[] = source.tools.map((tool) => {
      const suggestion = suggestCapability(tool);
      const existing = grantByTool.get(tool.name);
      return {
        name: tool.name,
        description: tool.description,
        suggestedCapability: suggestion,
        defaultEnabled: defaultEnabledForSuggestion(suggestion),
        currentCapability: existing?.capability ?? null,
        currentEnabled: existing ? existing.enabled : null,
      };
    });
    return {
      id: source.id,
      name: source.name,
      description: source.description,
      transport: source.transport,
      command: source.command,
      args: source.args,
      envKeys: source.envKeys,
      enabled: source.enabled,
      status: source.status,
      statusLabel: MCP_SOURCE_STATUS_LABELS[source.status],
      lastError: source.lastError,
      lastTestedAtLabel: source.lastTestedAt ? formatDateTime(source.lastTestedAt) : null,
      toolsCount: source.tools.length,
      tools: toolOptions,
    };
  });

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="MCP 服务"
        description="连接本机外部工具（MCP），让助手在对话中直接调用。公开只读工具保存授权后可直接调用；账号只读需手动开启；写入与发布类工具不会自动执行，只会生成待办，由你逐条确认后执行一次。"
      />

      <McpSourcesPanel sources={sourceCards} />

      <SettingsSection
        title="待执行任务"
        description="Agent 对 MCP 写入/发布工具的调用只会在这里生成待确认任务（参数快照不可变，24 小时过期）。逐条确认后服务端才会调用 MCP 一次；调用异常或超时记为「结果不确定」且不会自动重试，请人工核对。"
      >
            {actions.length === 0 ? (
              <Alert>
                <AlertDescription>暂无待执行任务。</AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col divide-y divide-border/50" aria-label="待执行任务列表">
                {actions.map((action) => {
                  const output = resultText(action.result);
                  return (
                    <li
                      key={action.id}
                      data-testid="external-action-item"
                      data-tool-name={action.toolName}
                      className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-[3px] px-2.5 py-0.5 text-xs font-medium ${actionStatusClass(action.status)}`}
                        >
                          {EXTERNAL_ACTION_STATUS_LABELS[action.status]}
                        </span>
                        <span className="text-sm font-medium">
                          {action.sourceName} / {action.toolName}
                        </span>
                        <span className="rounded-[3px] border border-border bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                          {MCP_CAPABILITY_LABELS[action.capability]}
                        </span>
                        <span className="ml-auto text-xs text-muted-foreground">
                          创建于 {formatDateTime(action.createdAt)} · 过期时间{" "}
                          {formatDateTime(action.expiresAt)}
                        </span>
                      </div>

                      <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                        <div className="min-w-0">
                          <p className="text-muted-foreground">参数快照</p>
                          <pre className="mt-1 max-h-40 overflow-auto break-all whitespace-pre-wrap rounded-[4px] border border-border bg-card p-2 font-mono">
                            {JSON.stringify(action.arguments, null, 2)}
                          </pre>
                        </div>
                        <div className="min-w-0">
                          <p className="text-muted-foreground">参数哈希</p>
                          <p className="mt-1 break-all font-mono">{action.argumentsHash}</p>
                          {action.confirmedAt ? (
                            <p className="mt-1 text-muted-foreground">
                              确认时间：{formatDateTime(action.confirmedAt)}
                            </p>
                          ) : null}
                          {action.completedAt ? (
                            <p className="mt-1 text-muted-foreground">
                              完成时间：{formatDateTime(action.completedAt)}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {action.errorMessage ? (
                        <Alert variant="destructive" className="mt-2">
                          <AlertDescription>{action.errorMessage}</AlertDescription>
                        </Alert>
                      ) : null}
                      {output ? (
                        <details className="mt-2 rounded-[4px] border border-border bg-card p-2 text-xs">
                          <summary className="cursor-pointer text-muted-foreground">
                            MCP 返回结果
                          </summary>
                          <pre className="mt-1 max-h-40 overflow-auto break-all whitespace-pre-wrap font-mono">
                            {output}
                          </pre>
                        </details>
                      ) : null}

                      {action.status === "pending" ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <form action={confirmExternalActionAction}>
                            <input type="hidden" name="actionId" value={action.id} />
                            <Button type="submit" size="sm">
                              确认执行
                            </Button>
                          </form>
                          <form action={rejectExternalActionAction}>
                            <input type="hidden" name="actionId" value={action.id} />
                            <Button type="submit" variant="outline" size="sm">
                              拒绝
                            </Button>
                          </form>
                          <span className="text-xs text-muted-foreground">
                            确认后将通过 MCP 执行一次，执行前会再次复核数据源与工具授权。
                          </span>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
      </SettingsSection>
    </div>
  );
}
