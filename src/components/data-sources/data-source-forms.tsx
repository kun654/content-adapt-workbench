"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import {
  createDataSourceAction,
  saveGrantsAction,
  updateDataSourceAction,
  type DataSourceFormActionState,
  type GrantsFormActionState,
} from "@/app/actions/data-sources";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MCP_CAPABILITY_HINTS, MCP_CAPABILITY_LABELS } from "@/lib/mcp/labels";
import { MCP_CAPABILITIES, type McpCapability } from "@/lib/mcp/types";

function useSuccessMessage(
  state: { ok?: boolean; message?: string } | undefined,
  onSuccess: ((message: string) => void) | undefined,
) {
  const lastMessage = useRef<string | null>(null);
  useEffect(() => {
    if (!state?.ok || !state.message) return;
    if (lastMessage.current === state.message) return;
    lastMessage.current = state.message;
    onSuccess?.(state.message);
  }, [state, onSuccess]);
}

function EnvHint({ envKeys }: { envKeys: string[] }) {
  if (envKeys.length === 0) {
    return <p className="text-xs text-muted-foreground">当前未配置环境变量。</p>;
  }
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      已配置的环境变量键（敏感值不回显）：
      {envKeys.map((key) => (
        <code
          key={key}
          className="mr-1.5 rounded-[4px] border border-border bg-card px-1.5 py-0.5 font-mono text-xs"
        >
          {key}
        </code>
      ))}
    </p>
  );
}

export function DataSourceCreateForm({
  onSuccess,
}: {
  onSuccess?: (message: string) => void;
} = {}) {
  const [state, action, pending] = useActionState<
    DataSourceFormActionState | undefined,
    FormData
  >(createDataSourceAction, undefined);
  const idPrefix = useId();
  useSuccessMessage(state, onSuccess);

  return (
    <form data-testid="data-source-create-form" action={action} noValidate className="flex flex-col gap-4">
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-name`}>数据源名称</Label>
        <Input id={`${idPrefix}-name`} name="name" maxLength={60} placeholder="例如：本地笔记 MCP" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-description`}>用途说明（可选）</Label>
        <Input
          id={`${idPrefix}-description`}
          name="description"
          maxLength={300}
          placeholder="这个 MCP 帮助手做什么，例如：读取本地笔记"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-command`}>启动命令</Label>
        <Input
          id={`${idPrefix}-command`}
          name="command"
          placeholder="例如：node 或 node 可执行文件路径"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-args`}>启动参数（每行一个）</Label>
        <Textarea
          id={`${idPrefix}-args`}
          name="args"
          rows={3}
          placeholder="例如：/绝对路径/mcp-server.mjs"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-env`}>环境变量（每行 KEY=VALUE，可选）</Label>
        <Textarea
          id={`${idPrefix}-env`}
          name="env"
          rows={3}
          placeholder={"API_TOKEN=只保存在服务端，不回显"}
        />
        <p className="text-xs leading-relaxed text-muted-foreground">
          env 值仅保存在服务端并只传给该 MCP 子进程；页面与错误消息只显示键名或脱敏内容。子进程只继承安全默认环境变量与这里配置的 env，不会继承工作台模型 Key。
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          value="true"
          defaultChecked
          className="size-4 accent-[var(--color-brand-ink)]"
        />
        启用这个 MCP 服务
      </label>
      <input type="hidden" name="enabled" value="false" />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "添加中…" : "添加数据源"}
        </Button>
      </div>
    </form>
  );
}

export function DataSourceEditForm({
  source,
  onSuccess,
}: {
  source: {
    id: string;
    name: string;
    description: string;
    command: string;
    args: string[];
    envKeys: string[];
    enabled: boolean;
  };
  onSuccess?: (message: string) => void;
}) {
  const [state, action, pending] = useActionState<
    DataSourceFormActionState | undefined,
    FormData
  >(updateDataSourceAction, undefined);
  const idPrefix = useId();
  useSuccessMessage(state, onSuccess);

  return (
    <form data-testid="data-source-edit-form" action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="id" value={source.id} />
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-name`}>数据源名称</Label>
        <Input id={`${idPrefix}-name`} name="name" defaultValue={source.name} maxLength={60} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-description`}>用途说明（可选）</Label>
        <Input
          id={`${idPrefix}-description`}
          name="description"
          maxLength={300}
          defaultValue={source.description}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-command`}>启动命令</Label>
        <Input id={`${idPrefix}-command`} name="command" defaultValue={source.command} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-args`}>启动参数（每行一个）</Label>
        <Textarea id={`${idPrefix}-args`} name="args" rows={3} defaultValue={source.args.join("\n")} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-env`}>环境变量（每行 KEY=VALUE，留空保持原值）</Label>
        <Textarea
          id={`${idPrefix}-env`}
          name="env"
          rows={3}
          defaultValue=""
          placeholder="留空保持原值；填写后将整体替换现有环境变量"
        />
        <EnvHint envKeys={source.envKeys} />
        <p className="text-xs text-muted-foreground">
          修改命令、参数或环境变量会使已发现的工具缓存与授权失效，需要重新测试连接并重新保存授权。
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          value="true"
          defaultChecked={source.enabled}
          className="size-4 accent-[var(--color-brand-ink)]"
        />
        启用这个 MCP 服务
      </label>
      <input type="hidden" name="enabled" value="false" />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存数据源"}
        </Button>
      </div>
    </form>
  );
}

export type GrantToolOption = {
  name: string;
  description: string;
  suggestedCapability: McpCapability;
  defaultEnabled: boolean;
  currentCapability: McpCapability | null;
  currentEnabled: boolean | null;
};

export function DataSourceGrantsForm({
  sourceId,
  tools,
}: {
  sourceId: string;
  tools: GrantToolOption[];
}) {
  const [state, action, pending] = useActionState<
    GrantsFormActionState | undefined,
    FormData
  >(saveGrantsAction, undefined);
  const idPrefix = useId();

  return (
    <form data-testid="data-source-grants-form" action={action} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="sourceId" value={sourceId} />
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <ul className="flex flex-col gap-2.5">
        {tools.map((tool) => {
          const checked =
            tool.currentEnabled === null
              ? tool.defaultEnabled
              : tool.currentEnabled;
          const selectedCapability =
            tool.currentCapability ?? tool.suggestedCapability;
          return (
            <li
              key={tool.name}
              data-testid="grant-tool-item"
              data-tool-name={tool.name}
              className="rounded-[4px] border border-border bg-[var(--color-surface-muted)]/40 p-3"
            >
              <input type="hidden" name="toolName" value={tool.name} />
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor={`${idPrefix}-enabled-${tool.name}`}
                  className="flex items-center gap-2 text-sm font-medium"
                >
                  <input
                    id={`${idPrefix}-enabled-${tool.name}`}
                    type="checkbox"
                    name={`enabled:${tool.name}`}
                    defaultChecked={checked}
                    className="size-4 accent-[var(--color-brand-ink)]"
                  />
                  启用 {tool.name}
                </label>
                <span className="text-xs text-muted-foreground">
                  建议分类：{MCP_CAPABILITY_LABELS[tool.suggestedCapability]}（仅建议，需保存确认）
                </span>
                <div className="ml-auto flex min-w-0 items-center gap-2">
                  <label
                    htmlFor={`${idPrefix}-capability-${tool.name}`}
                    className="text-xs text-muted-foreground"
                  >
                    能力分级
                  </label>
                  <select
                    id={`${idPrefix}-capability-${tool.name}`}
                    name={`capability:${tool.name}`}
                    defaultValue={selectedCapability}
                    aria-label={`${tool.name} 能力分级`}
                    className="h-9 min-w-0 rounded-[4px] border border-input bg-card/75 px-2.5 text-sm"
                  >
                    {MCP_CAPABILITIES.map((capability) => (
                      <option key={capability} value={capability}>
                        {MCP_CAPABILITY_LABELS[capability]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {tool.description ? (
                <p className="mt-1.5 text-xs text-muted-foreground">{tool.description}</p>
              ) : null}
              <p className="mt-1 text-xs text-muted-foreground">
                {MCP_CAPABILITY_HINTS[selectedCapability]}
              </p>
            </li>
          );
        })}
      </ul>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存授权"}
        </Button>
      </div>
    </form>
  );
}
