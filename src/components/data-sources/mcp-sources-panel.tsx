"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import {
  deleteDataSourceAction,
  testDataSourceAction,
  toggleDataSourceAction,
} from "@/app/actions/data-sources";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DataSourceCreateForm,
  DataSourceEditForm,
  DataSourceGrantsForm,
  type GrantToolOption,
} from "@/components/data-sources/data-source-forms";
import { SettingsModal } from "@/components/settings/settings-modal";
import type { McpSourceStatus } from "@/lib/mcp/types";

export type McpSourceCard = {
  id: string;
  name: string;
  description: string;
  transport: "stdio";
  command: string;
  args: string[];
  envKeys: string[];
  enabled: boolean;
  status: McpSourceStatus;
  statusLabel: string;
  lastError: string | null;
  lastTestedAtLabel: string | null;
  toolsCount: number;
  tools: GrantToolOption[];
};

function statusClass(status: McpSourceStatus, enabled: boolean): string {
  if (!enabled || status === "disabled") return "text-muted-foreground";
  if (status === "connected") return "text-[var(--color-success)]";
  if (status === "error") return "text-destructive";
  return "text-[var(--color-warning)]";
}

export function McpSourcesPanel({ sources }: { sources: McpSourceCard[] }) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<McpSourceCard | null>(null);
  const [deleting, setDeleting] = useState<McpSourceCard | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deletePending, startDelete] = useTransition();

  function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    startDelete(async () => {
      const formData = new FormData();
      formData.set("id", target.id);
      await deleteDataSourceAction(formData);
      setDeleting(null);
      setNotice(`已移除 MCP 服务「${target.name}」。`);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-muted-foreground">
          共 {sources.length} 个 MCP 服务。仅支持本机命令（stdio）；环境变量只保存在服务端，页面只显示键名。
        </p>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setNotice(null);
            setCreateOpen(true);
          }}
        >
          <Plus className="size-3.5" aria-hidden="true" />
          添加 MCP
        </Button>
      </div>

      {notice ? (
        <p
          role="status"
          data-testid="mcp-notice"
          className="rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-[12.5px] text-[var(--color-success)]"
        >
          {notice}
        </p>
      ) : null}

      {sources.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[5px] border border-dashed border-[var(--color-border-strong,var(--border))] bg-[var(--color-surface-muted)]/50 px-4 py-8 text-center">
          <p className="text-[13px] font-semibold">还没有 MCP 服务</p>
          <p className="text-[12px] text-muted-foreground">
            添加一个 MCP 后，助手就可以在对话中调用它。
          </p>
          <Button type="button" size="sm" className="mt-1" onClick={() => setCreateOpen(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            添加第一个 MCP
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label="数据源列表">
          {sources.map((source) => {
            const commandLine = `${source.command} ${source.args.join(" ")}`.trim();
            return (
              <li
                key={source.id}
                data-testid="data-source-item"
                data-source-name={source.name}
                className="rounded-[5px] border border-border bg-card px-4 py-3.5"
              >
                <div className="mb-1.5 flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
                    <span className="break-all">{source.name}</span>
                    <span className="rounded-[3px] border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {source.transport}
                    </span>
                    {source.toolsCount > 0 ? (
                      <span className="rounded-[3px] border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {source.toolsCount} 个工具
                      </span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap ${statusClass(source.status, source.enabled)}`}
                    >
                      <i
                        aria-hidden="true"
                        className="block size-1.5 rounded-full bg-current"
                      />
                      状态：{source.enabled ? source.statusLabel : "已停用"}
                    </span>
                    <form action={toggleDataSourceAction}>
                      <input type="hidden" name="id" value={source.id} />
                      <input
                        type="hidden"
                        name="enabled"
                        value={source.enabled ? "false" : "true"}
                      />
                      <button
                        type="submit"
                        role="switch"
                        aria-checked={source.enabled}
                        aria-label={`启用 ${source.name}`}
                        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors ${
                          source.enabled
                            ? "border-foreground bg-foreground"
                            : "border-border bg-[var(--color-surface-muted)]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`block size-3 rounded-full bg-card shadow-sm transition-transform ${
                            source.enabled ? "translate-x-[15px]" : "translate-x-[2px]"
                          }`}
                        />
                      </button>
                    </form>
                  </div>
                </div>

                <p className="mb-2 text-[12.5px] leading-relaxed text-muted-foreground">
                  {source.description || "暂无说明"}
                </p>
                <div
                  title={commandLine}
                  className="mb-2.5 truncate rounded-[3px] border border-border bg-[var(--color-surface-muted)] px-2 py-1.5 font-mono text-[11.5px] text-[#4a463d]"
                >
                  {commandLine || "未填写启动命令"}
                </div>

                {source.lastError ? (
                  <Alert variant="destructive" className="mb-2.5">
                    <AlertDescription>最近测试/调用错误：{source.lastError}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                    {source.envKeys.length > 0 ? (
                      <>
                        环境变量已配置：
                        {source.envKeys.map((key) => (
                          <code
                            key={key}
                            className="rounded-[3px] border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]"
                          >
                            {key}
                          </code>
                        ))}
                        ·
                      </>
                    ) : (
                      "未配置环境变量 · "
                    )}
                    {source.lastTestedAtLabel
                      ? `最近测试：${source.lastTestedAtLabel}`
                      : "尚未测试"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <form action={testDataSourceAction}>
                      <input type="hidden" name="id" value={source.id} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        disabled={!source.enabled}
                      >
                        测试连接
                      </Button>
                    </form>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setNotice(null);
                        setEditing(source);
                      }}
                    >
                      编辑
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDeleting(source)}
                      className="h-8 rounded-[4px] px-2.5 text-[12px] font-medium text-[var(--color-accent,var(--destructive))] underline-offset-2 hover:underline"
                    >
                      删除
                    </button>
                  </div>
                </div>

                <details className="mt-3 border-t border-border/60 pt-2.5">
                  <summary className="cursor-pointer text-[12.5px] font-medium text-muted-foreground hover:text-foreground">
                    工具授权与高级信息
                  </summary>
                  <div className="mt-2.5">
                    <p className="mb-2 text-[11.5px] leading-relaxed text-muted-foreground">
                      每 60 秒限流按数据源 + 工具持久化计数（默认公开只读 60 次、账号只读 20 次）。测试连接只列出工具并刷新缓存，不会调用工具；保存授权后仅对新运行生效。
                    </p>
                    {source.toolsCount === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        先点击「测试连接」发现工具，再保存分类与授权。
                      </p>
                    ) : (
                      <DataSourceGrantsForm sourceId={source.id} tools={source.tools} />
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      <SettingsModal
        open={createOpen}
        title="添加 MCP 服务"
        onClose={() => setCreateOpen(false)}
        testId="mcp-create-modal"
      >
        <p className="mb-3 text-[12px] leading-relaxed text-muted-foreground">
          目前只支持在本机启动的标准输入输出方式（stdio），暂不支持远程 HTTP / SSE。保存后请先测试连接。
        </p>
        <DataSourceCreateForm
          onSuccess={(message) => {
            setCreateOpen(false);
            setNotice(message);
          }}
        />
      </SettingsModal>

      <SettingsModal
        open={editing !== null}
        title="编辑 MCP 服务"
        onClose={() => setEditing(null)}
        testId="mcp-edit-modal"
      >
        {editing ? (
          <DataSourceEditForm
            source={{
              id: editing.id,
              name: editing.name,
              description: editing.description,
              command: editing.command,
              args: editing.args,
              envKeys: editing.envKeys,
              enabled: editing.enabled,
            }}
            onSuccess={(message) => {
              setEditing(null);
              setNotice(message);
            }}
          />
        ) : null}
      </SettingsModal>

      <SettingsModal
        open={deleting !== null}
        title="移除 MCP 服务"
        onClose={() => setDeleting(null)}
        wide={false}
        testId="mcp-delete-modal"
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={deletePending}
              onClick={confirmDelete}
              data-testid="mcp-delete-confirm"
            >
              {deletePending ? "移除中…" : "确认移除"}
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed">
          确认移除 MCP 服务「{deleting?.name}」？该服务的工具授权、调用记录和待执行任务会一并删除，无法恢复。
        </p>
      </SettingsModal>
    </div>
  );
}
