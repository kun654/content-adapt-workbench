"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  APPROVAL_STATUS_LABELS,
  CHAT_EVENT_TYPES,
  PERMISSION_MODE_OPTIONS,
  applyChatEvent,
  errorKindLabel,
  isRunActiveStatus,
  permissionModeLabel,
  previewText,
  runStatusHint,
  runStatusLabel,
  toolLabel,
  toolStepStatusLabel,
  upsertRunInState,
  type ChatApproval,
  type ChatEvent,
  type ChatMessage,
  type ChatPermissionMode,
  type ChatRunView,
  type ChatToolStep,
  type ProjectChatState,
} from "@/lib/projects/chat-view";

type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting";

function formatRunTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function statusBadgeClass(run: ChatRunView): string {
  if (run.status === "done") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (run.status === "failed") {
    if (run.errorKind === "cancelled") {
      return "border-border/70 bg-[var(--color-surface-muted)]/70 text-muted-foreground";
    }
    return "border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  if (run.status === "waiting_approval") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-[color-mix(in_oklab,var(--color-brand)_30%,transparent)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]";
}

function approvalBadgeClass(status: string): string {
  if (status === "completed" || status === "approved") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "rejected" || status === "cancelled" || status === "expired" || status === "uncertain") {
    return "border-[color-mix(in_oklab,var(--color-danger)_25%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
}

function ApprovalArguments({ approval }: { approval: ChatApproval }) {
  if (approval.toolName === "save_master_draft") {
    const title = typeof approval.arguments.title === "string" ? approval.arguments.title : "";
    const body = typeof approval.arguments.body === "string" ? approval.arguments.body : "";
    return (
      <div className="flex flex-col gap-1 rounded-[10px] border border-border/60 bg-card/80 px-2.5 py-2 text-xs leading-relaxed">
        <p className="break-words">
          <span className="text-muted-foreground">标题：</span>
          {title}
        </p>
        <p className="whitespace-pre-wrap break-words">
          <span className="text-muted-foreground">正文预览：</span>
          {previewText(body, 200)}
        </p>
      </div>
    );
  }
  return (
    <pre className="max-w-full overflow-x-auto rounded-[10px] border border-border/60 bg-card/80 px-2.5 py-2 text-[11px] leading-relaxed whitespace-pre-wrap break-words">
      {previewText(JSON.stringify(approval.arguments), 300)}
    </pre>
  );
}

function ApprovalCard({
  approval,
  busyApprovalId,
  onAction,
}: {
  approval: ChatApproval;
  busyApprovalId: string | null;
  onAction: (approval: ChatApproval, action: "approve" | "reject") => void;
}) {
  const busy = busyApprovalId === approval.id;
  const actionsDisabled = busyApprovalId !== null;
  const statusLabel = APPROVAL_STATUS_LABELS[approval.status] ?? approval.status;
  return (
    <section
      aria-label={`审批：${approval.toolName}`}
      className="flex flex-col gap-2 rounded-[14px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)]/45 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="text-xs font-semibold tracking-tight break-words">
          {toolLabel(approval.toolName)}审批 · {approval.toolName}
        </p>
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${approvalBadgeClass(approval.status)}`}
        >
          {statusLabel}
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">
        工具：{approval.toolName} · 风险级别：{approval.riskLevel}
      </p>
      <ApprovalArguments approval={approval} />
      {approval.status === "pending" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => onAction(approval, "approve")}
            disabled={actionsDisabled}
          >
            批准
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => onAction(approval, "reject")}
            disabled={actionsDisabled}
          >
            拒绝
          </Button>
          {busy ? (
            <span role="status" className="text-xs text-muted-foreground">
              处理中…
            </span>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {busy ? (
            <span role="status" className="text-xs text-muted-foreground">
              处理中…
            </span>
          ) : null}
          {approval.message ? (
            <p className="break-words text-xs leading-relaxed text-muted-foreground">
              {approval.message}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}

function ToolStepItem({ step }: { step: ChatToolStep }) {
  return (
    <li className="rounded-[10px] border border-border/60 bg-card/70 px-2.5 py-2 text-xs leading-relaxed">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium">{step.label}</span>
        <span className="text-[11px] text-muted-foreground">{step.name}</span>
        <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2 py-0.5 text-[11px] text-muted-foreground">
          {toolStepStatusLabel(step.status)}
        </span>
      </div>
      <p className="mt-1 break-words text-muted-foreground">{step.summary}</p>
      {step.resultSummary ? (
        <p className="mt-0.5 break-words text-foreground/85">{step.resultSummary}</p>
      ) : null}
    </li>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[92%] rounded-[14px] bg-primary px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words text-primary-foreground">
          <span className="sr-only">用户：</span>
          {message.content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div className="max-w-full rounded-[14px] border border-border/60 bg-card px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words">
        <span className="sr-only">Agent：</span>
        {message.content}
        {message.streaming ? (
          <span aria-hidden="true" className="ml-0.5 inline-block animate-pulse">
            ▍
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function AgentSidebar({
  projectId,
  variant = "sidebar",
}: {
  projectId: string;
  variant?: "sidebar" | "page";
}) {
  const isPage = variant === "page";
  const router = useRouter();
  const [state, setState] = useState<ProjectChatState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [permissionMode, setPermissionMode] = useState<ChatPermissionMode>("ask");
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("idle");

  const stateRef = useRef<ProjectChatState | null>(null);
  const sourceRef = useRef<EventSource | null>(null);
  const sourceRunIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const closeStream = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
    }
    sourceRunIdRef.current = null;
  }, []);

  const handleStreamEvent = useCallback(
    (runId: string, raw: MessageEvent<string>) => {
      let event: ChatEvent;
      try {
        event = JSON.parse(raw.data) as ChatEvent;
      } catch {
        return;
      }
      if (typeof event.seq !== "number" || typeof event.type !== "string") return;
      if (mountedRef.current) {
        setState((previous) => {
          if (!previous) return previous;
          const next = upsertRunInState(previous, runId, (run) => applyChatEvent(run, event));
          stateRef.current = next;
          return next;
        });
      }
      if (
        event.type === "tool.completed" &&
        event.payload?.tool_name === "save_master_draft" &&
        event.payload.is_error !== true
      ) {
        router.refresh();
      }
      if (event.type === "run.completed" || event.type === "run.failed") {
        closeStream();
        setConnectionStatus("idle");
        if (event.type === "run.completed") {
          router.refresh();
          // 记忆抽取在 run 完成后异步执行，稍后刷新一次以展示最新「已记住」。
          window.setTimeout(() => router.refresh(), 1500);
        }
      }
    },
    [closeStream, router],
  );

  const connectToRun = useCallback(
    (run: ChatRunView) => {
      closeStream();
      if (typeof EventSource === "undefined") {
        setConnectionStatus("idle");
        return;
      }
      const source = new EventSource(
        `/api/runs/${encodeURIComponent(run.id)}/events?lastEventId=${run.lastEventSeq}`,
      );
      sourceRef.current = source;
      sourceRunIdRef.current = run.id;
      setConnectionStatus("connecting");
      source.onopen = () => {
        if (sourceRef.current === source) setConnectionStatus("connected");
      };
      source.onerror = () => {
        if (sourceRef.current === source) setConnectionStatus("reconnecting");
      };
      for (const type of CHAT_EVENT_TYPES) {
        source.addEventListener(type, (event) => {
          if (sourceRef.current !== source) return;
          handleStreamEvent(run.id, event as MessageEvent<string>);
        });
      }
    },
    [closeStream, handleStreamEvent],
  );

  const applyState = useCallback(
    (next: ProjectChatState, reconnect: boolean) => {
      if (mountedRef.current) {
        stateRef.current = next;
        setState(next);
      }
      const latest = next.runs[next.runs.length - 1];
      const active = latest && isRunActiveStatus(latest.status) ? latest : null;
      if (!active) {
        closeStream();
        setConnectionStatus("idle");
        return;
      }
      if (!reconnect && sourceRunIdRef.current === active.id && sourceRef.current) {
        return;
      }
      connectToRun(active);
    },
    [closeStream, connectToRun],
  );

  const refreshState = useCallback(
    async (reconnect = false) => {
      try {
        const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/chat`, {
          cache: "no-store",
        });
        const body = (await response.json().catch(() => ({}))) as
          | ProjectChatState
          | { error?: unknown };
        if (!response.ok) {
          const message =
            "error" in body && typeof body.error === "string"
              ? body.error
              : "加载 Agent 状态失败，请稍后重试。";
          throw new Error(message);
        }
        applyState(body as ProjectChatState, reconnect);
        if (mountedRef.current) setLoadError(null);
      } catch (error) {
        if (mountedRef.current) {
          setLoadError(error instanceof Error ? error.message : "加载 Agent 状态失败，请稍后重试。");
        }
      }
    },
    [applyState, projectId],
  );

  useEffect(() => {
    mountedRef.current = true;
    void (async () => {
      await refreshState(true);
      if (mountedRef.current) setLoading(false);
    })();
    return () => {
      mountedRef.current = false;
      closeStream();
    };
  }, [closeStream, refreshState]);

  const startRun = useCallback(
    async (rawInput: string, mode: string) => {
      const text = rawInput.trim();
      if (!text || sending) return;
      const latest = stateRef.current?.runs[stateRef.current.runs.length - 1];
      if (latest && isRunActiveStatus(latest.status)) return;
      setActionError(null);
      setSending(true);
      try {
        const response = await fetch("/api/runs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId, input: text, permissionMode: mode }),
        });
        const body = (await response.json().catch(() => ({}))) as { error?: unknown };
        if (!response.ok) {
          throw new Error(
            typeof body.error === "string" ? body.error : "提交失败，请稍后重试。",
          );
        }
        if (mountedRef.current) setInput("");
        await refreshState(true);
        router.refresh();
      } catch (error) {
        if (mountedRef.current) {
          setActionError(error instanceof Error ? error.message : "提交失败，请稍后重试。");
        }
      } finally {
        if (mountedRef.current) setSending(false);
      }
    },
    [projectId, refreshState, router, sending],
  );

  const handleApproval = useCallback(
    async (runId: string, approvalId: string, action: "approve" | "reject") => {
      if (busyApprovalId !== null) return;
      setActionError(null);
      setBusyApprovalId(approvalId);
      try {
        const response = await fetch(
          `/api/runs/${encodeURIComponent(runId)}/approvals/${encodeURIComponent(approvalId)}/${action}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: action === "reject" ? JSON.stringify({}) : undefined,
          },
        );
        const body = (await response.json().catch(() => ({}))) as { error?: unknown };
        if (!response.ok) {
          throw new Error(
            typeof body.error === "string" ? body.error : "审批操作失败，请稍后重试。",
          );
        }
        await refreshState(true);
        router.refresh();
      } catch (error) {
        if (mountedRef.current) {
          setActionError(error instanceof Error ? error.message : "审批操作失败，请稍后重试。");
        }
        await refreshState(true);
      } finally {
        if (mountedRef.current) setBusyApprovalId(null);
      }
    },
    [busyApprovalId, refreshState, router],
  );

  const handleStop = useCallback(
    async (runId: string) => {
      if (stopping) return;
      setActionError(null);
      setStopping(true);
      try {
        const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/cancel`, {
          method: "POST",
        });
        const body = (await response.json().catch(() => ({}))) as { error?: unknown };
        if (!response.ok) {
          throw new Error(
            typeof body.error === "string" ? body.error : "停止运行失败，请稍后重试。",
          );
        }
        await refreshState(true);
      } catch (error) {
        if (mountedRef.current) {
          setActionError(error instanceof Error ? error.message : "停止运行失败，请稍后重试。");
        }
        await refreshState(true);
      } finally {
        if (mountedRef.current) setStopping(false);
      }
    },
    [refreshState, stopping],
  );

  const handleRecheck = useCallback(() => {
    setLoadError(null);
    setActionError(null);
    setLoading(true);
    void refreshState(true).finally(() => {
      if (mountedRef.current) setLoading(false);
    });
  }, [refreshState]);

  const runs = state?.runs ?? [];
  const latestRun = runs[runs.length - 1] ?? null;
  const activeRun = latestRun && isRunActiveStatus(latestRun.status) ? latestRun : null;
  const modelInvalid = Boolean(state && !state.model.valid);
  const workerUnavailable = Boolean(state && !state.worker.available);
  const canSend = Boolean(
    state &&
      state.model.valid &&
      state.worker.available &&
      !sending &&
      !activeRun &&
      input.trim().length > 0,
  );

  return (
    <aside
      aria-label="Agent 写作助手"
      className={
        isPage
          ? "flex w-full min-w-0 flex-col gap-3"
          : "flex w-full min-w-0 flex-col gap-3 xl:order-2 xl:w-[390px] xl:shrink-0"
      }
    >
      {isPage ? null : (
        <Button
          type="button"
          variant="outline"
          className="w-full xl:hidden"
          aria-expanded={mobileOpen}
          aria-controls={`agent-sidebar-panel-${projectId}`}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? "收起 Agent 助手" : "打开 Agent 助手"}
        </Button>
      )}
      <div
        id={`agent-sidebar-panel-${projectId}`}
        className={
          isPage
            ? "flex min-w-0 flex-col"
            : `${mobileOpen ? "flex" : "hidden"} min-w-0 flex-col xl:sticky xl:top-24 xl:flex xl:max-h-[calc(100vh-7rem)]`
        }
      >
        <Card
          className={
            isPage
              ? "flex min-h-[560px] min-w-0 flex-col border-border/70 bg-card/95 xl:h-[calc(100vh-17rem)] xl:max-h-[760px]"
              : "flex min-h-0 min-w-0 flex-col border-border/70 bg-card/95 xl:max-h-[calc(100vh-7rem)]"
          }
        >
          <CardHeader className="shrink-0 gap-1.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <CardTitle>
                <h2 className="text-lg font-semibold tracking-tight">Agent 助手</h2>
              </CardTitle>
              {latestRun ? (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusBadgeClass(latestRun)}`}
                >
                  {runStatusLabel(latestRun)}
                </span>
              ) : null}
            </div>
            <CardDescription className="text-xs leading-relaxed">
              用对话写稿、改稿；需要保存为当前项目母稿时，Agent 会调用受审批保护的
              save_master_draft 工具。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
              {loading && !state ? (
                <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-3 text-xs text-muted-foreground">
                  正在加载 Agent 状态…
                </p>
              ) : null}
              {loadError ? (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)] p-3 text-xs text-destructive"
                >
                  <span className="break-words">{loadError}</span>
                  <Button type="button" size="sm" variant="outline" onClick={handleRecheck}>
                    重新检测
                  </Button>
                </div>
              ) : null}
              {modelInvalid && state ? (
                <div
                  role="status"
                  className="flex flex-col gap-2 rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)] p-3 text-xs leading-relaxed text-destructive"
                >
                  <span className="break-words">
                    模型未配置或配置无效：{state.model.error ?? "请检查模型设置。"}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href="/settings/model"
                      className="rounded-full border border-current px-2.5 py-1 font-medium hover:bg-card/60"
                    >
                      前往模型设置
                    </Link>
                    <Button type="button" size="sm" variant="outline" onClick={handleRecheck}>
                      重新检测
                    </Button>
                  </div>
                </div>
              ) : workerUnavailable && state ? (
                <div
                  role="status"
                  className="flex flex-col gap-2 rounded-[14px] border border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)]/60 p-3 text-xs leading-relaxed text-[var(--color-warning)]"
                >
                  <span className="break-words">
                    {state.worker.message ??
                      "Worker 未启动或暂不可用。请先运行 npm run worker，再点击「重新检测」。"}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    onClick={handleRecheck}
                  >
                    重新检测
                  </Button>
                </div>
              ) : null}
              {connectionStatus === "reconnecting" ? (
                <p
                  role="status"
                  className="rounded-[10px] border border-border/70 bg-[var(--color-surface-muted)]/50 px-2.5 py-1.5 text-[11px] text-muted-foreground"
                >
                  事件流连接中断，正在重连…
                </p>
              ) : null}
              {runs.length === 0 && !loading ? (
                <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-3 text-xs leading-relaxed text-muted-foreground">
                  还没有对话。输入你的写作或改稿需求，例如「写一篇关于早起的母稿」。
                </p>
              ) : null}
              {runs.map((run) => {
                const hint = runStatusHint(run);
                return (
                  <section
                    key={run.id}
                    aria-label={`对话运行 ${run.createdAt}`}
                    className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-medium ${statusBadgeClass(run)}`}
                      >
                        {runStatusLabel(run)}
                      </span>
                      <span>{permissionModeLabel(run.permissionMode)}</span>
                      <span>{formatRunTime(run.createdAt)}</span>
                      <Link
                        href={`/xray/${run.id}`}
                        data-testid="run-xray-link"
                        className="ml-auto rounded-full border border-border/70 bg-card px-2 py-0.5 font-medium text-foreground outline-none transition-colors hover:bg-[var(--color-surface-muted)]/60"
                      >
                        运行观测
                      </Link>
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      {run.messages.map((message) => (
                        <MessageBubble key={message.id} message={message} />
                      ))}
                      {run.toolSteps.length > 0 ? (
                        <ul aria-label="工具调用步骤" className="flex flex-col gap-1.5">
                          {run.toolSteps.map((step) => (
                            <ToolStepItem key={step.id} step={step} />
                          ))}
                        </ul>
                      ) : null}
                      {run.approvals.map((approval) => (
                        <ApprovalCard
                          key={approval.id}
                          approval={approval}
                          busyApprovalId={busyApprovalId}
                          onAction={(item, action) =>
                            void handleApproval(item.runId, item.id, action)
                          }
                        />
                      ))}
                      {run.status === "failed" ? (
                        <div className="flex flex-col gap-2 rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)]/70 p-2.5 text-xs leading-relaxed text-destructive">
                          <span className="break-words">
                            {run.errorKind === "cancelled"
                              ? hint ?? "用户已取消运行。"
                              : `${errorKindLabel(run.errorKind)}：${hint ?? "运行失败，请重试。"}`}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="w-fit"
                            disabled={sending || Boolean(activeRun) || modelInvalid || workerUnavailable}
                            onClick={() => void startRun(run.input, run.permissionMode)}
                          >
                            重试
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </section>
                );
              })}
            </div>

            <form
              className="flex shrink-0 min-w-0 flex-col gap-2 border-t border-border/60 pt-3"
              onSubmit={(event) => {
                event.preventDefault();
                void startRun(input, permissionMode);
              }}
            >
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-[150px] flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
                  <span>权限模式（仅对新运行生效）</span>
                  <select
                    aria-label="权限模式"
                    value={permissionMode}
                    onChange={(event) =>
                      setPermissionMode(event.target.value as ChatPermissionMode)
                    }
                    disabled={sending}
                    className="h-9 w-full min-w-0 rounded-full border border-border bg-card/80 px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring disabled:opacity-50"
                  >
                    {PERMISSION_MODE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                {activeRun ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleStop(activeRun.id)}
                    disabled={stopping}
                  >
                    {stopping ? "停止中…" : "停止运行"}
                  </Button>
                ) : null}
              </div>
              <label className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                <span>给 Agent 的消息</span>
                <Textarea
                  aria-label="给 Agent 的消息"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="例如：写一篇关于早起的母稿，或告诉我怎么修改当前母稿"
                  disabled={sending}
                  className="min-h-[72px] w-full min-w-0 resize-y"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {sending
                    ? "发送中，请稍候…"
                    : activeRun
                      ? "当前运行进行中，结束或停止后可发送下一条。"
                      : "每次发送会创建一个新运行。"}
                </span>
                <Button type="submit" size="sm" disabled={!canSend}>
                  {sending ? "发送中…" : "发送"}
                </Button>
              </div>
              {actionError ? (
                <p
                  role="alert"
                  className="break-words rounded-[10px] border border-destructive/25 bg-[var(--color-danger-soft)] px-2.5 py-1.5 text-xs text-destructive"
                >
                  {actionError}
                </p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </div>
    </aside>
  );
}
