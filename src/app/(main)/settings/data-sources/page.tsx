import type { Metadata } from "next";
import { SectionTabs } from "@/components/layout/section-tabs";
import { SETTINGS_TABS } from "@/components/layout/nav";

import {
  confirmExternalActionAction,
  rejectExternalActionAction,
  testDataSourceAction,
  toggleDataSourceAction,
} from "@/app/actions/data-sources";
import {
  DataSourceCreateForm,
  DataSourceEditForm,
  DataSourceGrantsForm,
  type GrantToolOption,
} from "@/components/data-sources/data-source-forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  title: "外部数据源 · 创作工作台",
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

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
            外部数据源（MCP）
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            接入本地 stdio MCP 服务器。公开只读工具在确认分类并保存授权后可直接调用；账号只读需显式开启并受限流约束；写入/发布工具不提供自动放行，Agent
            只能创建本地待执行任务，必须由你逐条人工确认后才会执行一次。
          </p>
        </div>

        <SectionTabs items={SETTINGS_TABS} ariaLabel="设置导航" />

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>添加 MCP 数据源</h2>
            </CardTitle>
            <CardDescription>
              配置仅支持 stdio 传输。环境变量值只保存在服务端，不会在页面、错误消息或日志中回显；保存后请先测试连接。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataSourceCreateForm />
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>已配置的数据源</h2>
            </CardTitle>
            <CardDescription>
              共 {sources.length} 个数据源。每 60 秒限流按数据源 + 工具持久化计数（默认公开只读 60 次、账号只读 20 次）。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sources.length === 0 ? (
              <Alert>
                <AlertDescription>尚未添加 MCP 数据源。</AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col gap-4" aria-label="数据源列表">
                {sources.map((source) => {
                  const grantByTool = new Map(
                    source.grants.map((grant) => [grant.toolName, grant]),
                  );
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
                  return (
                    <li
                      key={source.id}
                      data-testid="data-source-item"
                      data-source-name={source.name}
                      className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold">{source.name}</span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                          {source.transport}
                        </span>
                        <span
                          className={
                            source.enabled
                              ? "rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-success)]"
                              : "rounded-full bg-[var(--color-danger-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-danger)]"
                          }
                        >
                          {source.enabled ? "已启用" : "已停用"}
                        </span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                          状态：{MCP_SOURCE_STATUS_LABELS[source.status]}
                        </span>
                        <form action={toggleDataSourceAction} className="ml-auto">
                          <input type="hidden" name="id" value={source.id} />
                          <input
                            type="hidden"
                            name="enabled"
                            value={source.enabled ? "false" : "true"}
                          />
                          <Button type="submit" variant="outline" size="xs">
                            {source.enabled ? "停用数据源" : "启用数据源"}
                          </Button>
                        </form>
                      </div>

                      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">启动命令</dt>
                          <dd className="break-all font-mono">{source.command}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">启动参数</dt>
                          <dd className="break-all font-mono">
                            {source.args.length > 0 ? source.args.join(" ") : "（无）"}
                          </dd>
                        </div>
                        <div className="min-w-0 sm:col-span-2">
                          <dt className="text-muted-foreground">环境变量（仅键名）</dt>
                          <dd className="mt-1 break-all">
                            {source.envKeys.length > 0
                              ? source.envKeys.map((key) => (
                                  <code
                                    key={key}
                                    className="mr-1.5 rounded-[10px] border border-border/60 bg-card px-1.5 py-0.5 font-mono"
                                  >
                                    {key}
                                  </code>
                                ))
                              : "（未配置）"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">最近测试</dt>
                          <dd>{source.lastTestedAt ? formatDateTime(source.lastTestedAt) : "尚未测试"}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">已发现工具</dt>
                          <dd>{source.tools.length} 个</dd>
                        </div>
                      </dl>

                      {source.lastError ? (
                        <Alert variant="destructive" className="mt-3">
                          <AlertDescription>最近测试/调用错误：{source.lastError}</AlertDescription>
                        </Alert>
                      ) : null}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <form action={testDataSourceAction}>
                          <input type="hidden" name="id" value={source.id} />
                          <Button type="submit" variant="outline" size="sm">
                            测试连接
                          </Button>
                        </form>
                        <span className="text-xs text-muted-foreground">
                          测试连接只列出工具并刷新缓存，不会调用工具；保存授权后仅对新运行生效。
                        </span>
                      </div>

                      <details className="mt-3 rounded-[10px] border border-border/60 bg-card/70 p-3">
                        <summary className="cursor-pointer text-sm font-medium">编辑配置</summary>
                        <div className="mt-3">
                          <DataSourceEditForm
                            source={{
                              id: source.id,
                              name: source.name,
                              command: source.command,
                              args: source.args,
                              envKeys: source.envKeys,
                            }}
                          />
                        </div>
                      </details>

                      <div className="mt-4 rounded-[14px] border border-border/70 bg-card/70 p-3">
                        <h3 className="text-sm font-medium">工具授权</h3>
                        {source.tools.length === 0 ? (
                          <p className="mt-1.5 text-xs text-muted-foreground">
                            先点击「测试连接」发现工具，再保存分类与授权。
                          </p>
                        ) : (
                          <div className="mt-3">
                            <DataSourceGrantsForm sourceId={source.id} tools={toolOptions} />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>待执行任务</h2>
            </CardTitle>
            <CardDescription>
              Agent 对 MCP 写入/发布工具的调用只会在这里生成待确认任务（参数快照不可变，24
              小时过期）。逐条确认后服务端才会调用 MCP 一次；调用异常或超时记为「结果不确定」且不会自动重试，请人工核对。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {actions.length === 0 ? (
              <Alert>
                <AlertDescription>暂无待执行任务。</AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col gap-3" aria-label="待执行任务列表">
                {actions.map((action) => {
                  const output = resultText(action.result);
                  return (
                    <li
                      key={action.id}
                      data-testid="external-action-item"
                      data-tool-name={action.toolName}
                      className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-3.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${actionStatusClass(action.status)}`}
                        >
                          {EXTERNAL_ACTION_STATUS_LABELS[action.status]}
                        </span>
                        <span className="text-sm font-medium">
                          {action.sourceName} / {action.toolName}
                        </span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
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
                          <pre className="mt-1 max-h-40 overflow-auto break-all whitespace-pre-wrap rounded-[10px] border border-border/60 bg-card/80 p-2 font-mono">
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
                        <details className="mt-2 rounded-[10px] border border-border/60 bg-card/80 p-2 text-xs">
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
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
