"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUp, Brain, Check, ChevronDown, ChevronLeft, FolderClosed, MessageSquareText, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  ASSISTANT_WIDTH_STORAGE_KEY,
  DEFAULT_EXECUTION_MODE,
  clampAssistantWidth,
  readStoredExecutionMode,
  subscribeBrowserPreference,
} from "@/lib/agent/execution-mode";
import {
  APPROVAL_STATUS_LABELS,
  CHAT_EVENT_TYPES,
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
  type ChatAutoMemory,
  type ChatEvent,
  type ChatMessage,
  type ChatPermissionMode,
  type ChatRunView,
  type ChatToolStep,
  type ProjectChatState,
} from "@/lib/projects/chat-view";
import { formatMemoryKindLabel } from "@/lib/memory/labels";
import type { MemoryKind } from "@/lib/memory/types";
import { formatDateTime } from "@/lib/shared/format";

type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting";

const EMPTY_RUNS: ChatRunView[] = [];
const DEFAULT_SESSION_ID = "__default__";

type ProjectOption = {
  id: string;
  title: string;
};

function projectIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/projects\/([0-9a-f-]{36})(?:\/|$)/i);
  return match?.[1] ?? null;
}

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

function sessionDateGroup(iso: string): "今天" | "昨天" | "更早" {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "更早";
  const now = new Date();
  const dayStart = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((dayStart(now) - dayStart(date)) / 86_400_000);
  if (diffDays <= 0) return "今天";
  if (diffDays === 1) return "昨天";
  return "更早";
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

function newIdempotencyKey(): string {
  const random =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `manual:${random}`;
}

export function AssistantSidebar({
  width,
  onWidthChange,
  onClose,
}: {
  width: number;
  onWidthChange: (width: number) => void;
  onClose: () => void;
}) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [manualSelection, setManualSelection] = useState<{
    pathname: string;
    projectId: string;
  } | null>(null);
  const [rememberedProjectId, setRememberedProjectId] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("workbench:assistant-project") ?? "";
    } catch {
      return "";
    }
  });
  const [state, setState] = useState<ProjectChatState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const executionMode = useSyncExternalStore(
    subscribeBrowserPreference,
    readStoredExecutionMode,
    () => DEFAULT_EXECUTION_MODE,
  );
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[] | null>(null);
  const [selectedDataSourceIds, setSelectedDataSourceIds] = useState<string[] | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);
  const [busyMemoryId, setBusyMemoryId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("idle");
  const [openMenu, setOpenMenu] = useState<"memory" | "composer" | "sessions" | null>(null);
  const [sessionPanelStep, setSessionPanelStep] = useState<"projects" | "runs">("projects");
  const [newSessionMode, setNewSessionMode] = useState(false);

  const stateRef = useRef<ProjectChatState | null>(null);
  const activeProjectRef = useRef("");
  const sourceRef = useRef<EventSource | null>(null);
  const sourceRunIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const refreshRef = useRef<() => void>(() => undefined);
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);
  const messageAreaRef = useRef<HTMLDivElement | null>(null);

  const selectedProjectId = useMemo(() => {
    const fromPath = projectIdFromPath(pathname);
    const has = (id: string | null) => Boolean(id && projects.some((project) => project.id === id));
    const selectable = (id: string | null) => has(id) || id === DEFAULT_SESSION_ID;
    if (
      manualSelection &&
      manualSelection.pathname === pathname &&
      selectable(manualSelection.projectId)
    ) {
      return manualSelection.projectId;
    }
    if (has(fromPath)) return fromPath!;
    if (selectable(rememberedProjectId)) return rememberedProjectId;
    return projects[0]?.id ?? (projectsLoading ? "" : DEFAULT_SESSION_ID);
  }, [manualSelection, pathname, projects, projectsLoading, rememberedProjectId]);
  const isDefaultSession = selectedProjectId === DEFAULT_SESSION_ID;

  useEffect(() => {
    activeProjectRef.current = selectedProjectId;
  }, [selectedProjectId]);

  const closeStream = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
    }
    sourceRunIdRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      closeStream();
    };
  }, [closeStream]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/projects", { cache: "no-store" });
        const body = (await response.json().catch(() => ({}))) as {
          projects?: ProjectOption[];
          error?: unknown;
        };
        if (!response.ok || !Array.isArray(body.projects)) {
          throw new Error(
            typeof body.error === "string" ? body.error : "加载内容项目失败，请稍后重试。",
          );
        }
        if (!cancelled) {
          setProjects(
            body.projects.map((project) => ({ id: project.id, title: project.title })),
          );
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "加载内容项目失败，请稍后重试。");
        }
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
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
          window.setTimeout(() => refreshRef.current(), 1500);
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
      const active = [...next.runs].reverse().find((run) => isRunActiveStatus(run.status)) ?? null;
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
      const projectId = selectedProjectId;
      if (!projectId) return;
      try {
        const response = await fetch(
          projectId === DEFAULT_SESSION_ID
            ? "/api/chat"
            : `/api/projects/${encodeURIComponent(projectId)}/chat`,
          { cache: "no-store" },
        );
        const body = (await response.json().catch(() => ({}))) as
          | ProjectChatState
          | { error?: unknown };
        if (activeProjectRef.current !== projectId) return;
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
        if (mountedRef.current && activeProjectRef.current === projectId) {
          setLoadError(error instanceof Error ? error.message : "加载 Agent 状态失败，请稍后重试。");
        }
      }
    },
    [applyState, selectedProjectId],
  );

  useEffect(() => {
    refreshRef.current = () => {
      void refreshState(false);
    };
  }, [refreshState]);

  useEffect(() => {
    if (!selectedProjectId) return;
    let cancelled = false;
    closeStream();
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      stateRef.current = null;
      setState(null);
      setSelectedRunId(null);
      setSelectedSkillIds(null);
      setSelectedDataSourceIds(null);
      setActionError(null);
      setLoading(true);
      await refreshState(true);
      if (!cancelled && mountedRef.current) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [closeStream, refreshState, selectedProjectId]);

  const startRun = useCallback(
    async (rawInput: string, modeOverride?: ChatPermissionMode) => {
      const text = rawInput.trim();
      if (!text || sending || !selectedProjectId) return;
      const targetProjectId = selectedProjectId;
      const latest = stateRef.current?.runs[stateRef.current.runs.length - 1];
      if (latest && isRunActiveStatus(latest.status)) return;
      setActionError(null);
      setSending(true);
      try {
        const response = await fetch("/api/runs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(targetProjectId === DEFAULT_SESSION_ID
              ? {}
              : { projectId: targetProjectId }),
            input: text,
            permissionMode: modeOverride ?? executionMode,
            ...(selectedSkillIds !== null ? { skillIds: selectedSkillIds } : {}),
            ...(selectedDataSourceIds !== null
              ? { dataSourceIds: selectedDataSourceIds }
              : {}),
          }),
        });
        const body = (await response.json().catch(() => ({}))) as {
          error?: unknown;
          runId?: unknown;
        };
        if (!response.ok) {
          throw new Error(
            typeof body.error === "string" ? body.error : "提交失败，请稍后重试。",
          );
        }
        if (mountedRef.current) {
          setInput("");
          if (typeof body.runId === "string") setSelectedRunId(body.runId);
        }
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
    [
      executionMode,
      refreshState,
      router,
      selectedDataSourceIds,
      selectedProjectId,
      selectedSkillIds,
      sending,
    ],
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

  const handleForgetMemory = useCallback(
    async (memory: ChatAutoMemory) => {
      if (
        busyMemoryId !== null ||
        !selectedProjectId ||
        selectedProjectId === DEFAULT_SESSION_ID
      )
        return;
      setActionError(null);
      setBusyMemoryId(memory.id);
      try {
        const response = await fetch(
          `/api/projects/${encodeURIComponent(selectedProjectId)}/memories/forget`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              memoryId: memory.id,
              expectedRevision: memory.revision,
              idempotencyKey: newIdempotencyKey(),
            }),
          },
        );
        const body = (await response.json().catch(() => ({}))) as { error?: unknown };
        if (!response.ok) {
          throw new Error(
            typeof body.error === "string" ? body.error : "撤销记忆失败，请稍后重试。",
          );
        }
        await refreshState(false);
        router.refresh();
      } catch (error) {
        if (mountedRef.current) {
          setActionError(error instanceof Error ? error.message : "撤销记忆失败，请稍后重试。");
        }
      } finally {
        if (mountedRef.current) setBusyMemoryId(null);
      }
    },
    [busyMemoryId, refreshState, router, selectedProjectId],
  );

  const handleRecheck = useCallback(() => {
    setLoadError(null);
    setActionError(null);
    setLoading(true);
    void refreshState(true).finally(() => {
      if (mountedRef.current) setLoading(false);
    });
  }, [refreshState]);

  const startNewSession = useCallback(() => {
    setSelectedRunId(null);
    setInput("");
    setActionError(null);
    setSelectedSkillIds(null);
    setSelectedDataSourceIds(null);
  }, []);

  const selectProject = useCallback(
    (next: string) => {
      if (!next) return;
      setManualSelection({ pathname, projectId: next });
      setRememberedProjectId(next);
      try {
        window.localStorage.setItem("workbench:assistant-project", next);
      } catch {
        // 忽略本地存储不可用。
      }
    },
    [pathname],
  );

  const toggleSessionPanel = () => {
    setNewSessionMode(false);
    setSessionPanelStep("projects");
    setOpenMenu(openMenu === "sessions" ? null : "sessions");
  };

  const startNewSessionFlow = () => {
    setNewSessionMode(true);
    setSessionPanelStep("projects");
    setOpenMenu("sessions");
  };

  const handlePickProject = (projectId: string) => {
    selectProject(projectId);
    if (newSessionMode) {
      startNewSession();
      setOpenMenu(null);
      return;
    }
    setSessionPanelStep("runs");
  };

  const toggleSkill = (skillId: string, checked: boolean) => {
    setSelectedSkillIds((previous) => {
      const base = previous ?? [];
      return checked
        ? Array.from(new Set([...base, skillId]))
        : base.filter((id) => id !== skillId);
    });
  };

  const toggleDataSource = (sourceId: string, checked: boolean) => {
    setSelectedDataSourceIds((previous) => {
      const base = previous ?? [];
      return checked
        ? Array.from(new Set([...base, sourceId]))
        : base.filter((id) => id !== sourceId);
    });
  };

  const handleResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: width,
    };
  };

  const handleResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const next = clampAssistantWidth(
      drag.startWidth + (drag.startX - event.clientX),
      window.innerWidth,
    );
    onWidthChange(next);
  };

  const handleResizePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // 指针捕获可能已由浏览器释放。
      }
    }
  };

  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (event.key === "ArrowLeft") next = width + 40;
    else if (event.key === "ArrowRight") next = width - 40;
    else if (event.key === "Home") next = 360;
    else if (event.key === "End") next = 760;
    if (next === null) return;
    event.preventDefault();
    const clamped = clampAssistantWidth(next, window.innerWidth);
    onWidthChange(clamped);
    try {
      window.localStorage.setItem(ASSISTANT_WIDTH_STORAGE_KEY, String(clamped));
    } catch {
      // 忽略本地存储不可用。
    }
  };

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-assistant-menu]")) return;
      setOpenMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const runs = state?.runs ?? EMPTY_RUNS;
  const currentProjectTitle =
    selectedProjectId === DEFAULT_SESSION_ID
      ? "默认会话"
      : projects.find((project) => project.id === selectedProjectId)?.title ?? "";
  const groupedRuns = useMemo(() => {
    const buckets: Record<"今天" | "昨天" | "更早", ChatRunView[]> = {
      今天: [],
      昨天: [],
      更早: [],
    };
    for (const run of [...runs].reverse()) {
      buckets[sessionDateGroup(run.createdAt)].push(run);
    }
    return (["今天", "昨天", "更早"] as const)
      .map((label) => ({ label, runs: buckets[label] }))
      .filter((group) => group.runs.length > 0);
  }, [runs]);
  const latestRun = runs[runs.length - 1] ?? null;
  const activeRun = latestRun && isRunActiveStatus(latestRun.status) ? latestRun : null;
  const selectedRun = useMemo(
    () => (selectedRunId ? runs.find((run) => run.id === selectedRunId) ?? null : null),
    [runs, selectedRunId],
  );
  const modelInvalid = Boolean(state && !state.model.valid);
  const workerUnavailable = Boolean(state && !state.worker.available);
  const hasProject = Boolean(selectedProjectId);
  const canSend = Boolean(
    state &&
      hasProject &&
      state.model.valid &&
      state.worker.available &&
      !sending &&
      !activeRun &&
      input.trim().length > 0,
  );

  const skills = state?.availableSkills ?? [];
  const dataSources = state?.availableDataSources ?? [];
  const skillSummary =
    selectedSkillIds === null
      ? "技能：自动"
      : selectedSkillIds.length === 0
        ? "技能：不注入"
        : `技能：${selectedSkillIds.length} 项`;
  const mcpSummary =
    selectedDataSourceIds === null
      ? "MCP：自动"
      : selectedDataSourceIds.length === 0
        ? "MCP：不调用"
        : `MCP：${selectedDataSourceIds.length} 个`;

  useEffect(() => {
    const area = messageAreaRef.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [selectedRunId, selectedRun?.messages.length, selectedRun?.status]);

  return (
    <aside
      aria-label="Agent 助手侧栏"
      data-testid="assistant-sidebar"
      style={{ "--assistant-width": `${width}px` } as CSSProperties}
      className="assistant-sidebar fixed inset-y-0 right-0 z-50 flex h-full min-w-0 flex-col border-l border-border/70 bg-card text-card-foreground shadow-[0_0_40px_rgba(0,0,0,0.18)]"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="调整助手侧栏宽度"
        aria-valuemin={360}
        aria-valuemax={760}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        data-testid="assistant-resize-handle"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        onKeyDown={handleResizeKeyDown}
        className="absolute inset-y-0 left-0 hidden w-1.5 cursor-col-resize touch-none bg-transparent outline-none transition-colors hover:bg-[var(--color-brand-soft)] focus-visible:bg-[var(--color-brand)] md:block"
      />

      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
        <h2 className="sr-only">Agent 助手</h2>
        <div className="relative min-w-0 flex-1" data-assistant-menu>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="max-w-full gap-1.5 rounded-full px-2.5"
            aria-haspopup="dialog"
            aria-expanded={openMenu === "sessions"}
            aria-controls="assistant-sessions-panel"
            data-testid="assistant-project-session-button"
            onClick={toggleSessionPanel}
          >
            <FolderClosed className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{currentProjectTitle || "选择项目"}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Button>
          {openMenu === "sessions" ? (
            <section
              id="assistant-sessions-panel"
              role="dialog"
              aria-label="项目与会话"
              data-testid="assistant-sessions-panel"
              className="absolute left-0 top-full z-30 mt-2 flex max-h-[70vh] w-[21rem] max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-hidden rounded-[18px] border border-border/70 bg-card p-2 text-sm shadow-[var(--shadow-card-hover)]"
            >
              {sessionPanelStep === "projects" ? (
                <>
                  <div className="px-1.5 pt-1">
                    <p
                      data-testid="assistant-sessions-title"
                      className="text-xs font-semibold text-muted-foreground"
                    >
                      项目
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="选择默认会话"
                    onClick={() => handlePickProject(DEFAULT_SESSION_ID)}
                    className={`flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13px] outline-none transition-colors focus-visible:bg-[var(--color-fill-2)] ${
                      selectedProjectId === DEFAULT_SESSION_ID
                        ? "bg-[var(--color-fill-2)] font-medium text-foreground"
                        : "text-foreground hover:bg-[var(--color-fill-2)]"
                    }`}
                  >
                    <MessageSquareText
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">默认会话</span>
                    {selectedProjectId === DEFAULT_SESSION_ID ? (
                      <span className="shrink-0 text-[11px] text-muted-foreground">当前</span>
                    ) : null}
                  </button>
                  {projects.length === 0 ? (
                    <div className="mx-1 mb-1 flex flex-col gap-1.5 rounded-[12px] border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
                      <span>暂无项目</span>
                      <Link
                        href="/projects/new"
                        onClick={onClose}
                        className="font-medium text-[var(--color-brand-ink)] hover:underline"
                      >
                        创建内容项目 →
                      </Link>
                    </div>
                  ) : (
                    <ul
                      className="flex max-h-64 flex-col gap-0.5 overflow-y-auto"
                      aria-label="项目列表"
                    >
                      {projects.map((project) => (
                        <li key={project.id}>
                          <button
                            type="button"
                            aria-label={`选择项目 ${project.title}`}
                            onClick={() => handlePickProject(project.id)}
                            className={`flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13px] outline-none transition-colors focus-visible:bg-[var(--color-fill-2)] ${
                              project.id === selectedProjectId
                                ? "bg-[var(--color-fill-2)] font-medium text-foreground"
                                : "text-foreground hover:bg-[var(--color-fill-2)]"
                            }`}
                          >
                            <FolderClosed
                              className="size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">{project.title}</span>
                            {project.id === selectedProjectId ? (
                              <span className="shrink-0 text-[11px] text-muted-foreground">当前</span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1 px-0.5 pt-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="返回项目列表"
                      onClick={() => setSessionPanelStep("projects")}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </Button>
                    <p className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                      {currentProjectTitle || "内容项目"}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 rounded-full px-2.5 text-xs"
                      onClick={() => {
                        startNewSession();
                        setOpenMenu(null);
                      }}
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      新会话
                    </Button>
                  </div>
                  <div
                    className="flex max-h-72 flex-col gap-2 overflow-y-auto"
                    aria-label="会话列表"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        startNewSession();
                        setOpenMenu(null);
                      }}
                      className={`flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13px] text-foreground outline-none transition-colors hover:bg-[var(--color-fill-2)] focus-visible:bg-[var(--color-fill-2)] ${
                        selectedRunId === null && !loading
                          ? "bg-[var(--color-fill-2)] font-medium"
                          : ""
                      }`}
                    >
                      <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      新会话
                    </button>
                    {loading && !state ? (
                      <p className="px-2.5 py-1 text-[11px] text-muted-foreground">正在加载会话…</p>
                    ) : runs.length === 0 ? (
                      <p className="px-2.5 py-1 text-[11px] leading-relaxed text-muted-foreground">
                        暂无对话
                      </p>
                    ) : (
                      groupedRuns.map((group) => (
                        <div key={group.label}>
                          <p className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground">
                            {group.label}
                          </p>
                          <ul className="flex flex-col gap-0.5">
                            {group.runs.map((run) => (
                              <li key={run.id}>
                                <button
                                  type="button"
                                  aria-label={`选择会话 ${previewText(run.input, 24)}`}
                                  onClick={() => {
                                    setSelectedRunId(run.id);
                                    setOpenMenu(null);
                                  }}
                                  className={`flex w-full items-start gap-2 rounded-[10px] px-2.5 py-2 text-left outline-none transition-colors hover:bg-[var(--color-fill-2)] focus-visible:bg-[var(--color-fill-2)] ${
                                    selectedRunId === run.id
                                      ? "bg-[var(--color-fill-2)]"
                                      : ""
                                  }`}
                                >
                                  <MessageSquareText
                                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] text-foreground">
                                      {previewText(run.input, 28)}
                                    </span>
                                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                                      {runStatusLabel(run)} · {formatRunTime(run.createdAt)}
                                    </span>
                                  </span>
                                  {selectedRunId === run.id ? (
                                    <Check
                                      className="mt-0.5 size-3.5 shrink-0 text-[var(--color-brand-ink)]"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </section>
          ) : null}
        </div>
        <div className="relative flex shrink-0 items-center gap-1" data-assistant-menu>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="relative rounded-full"
            aria-label="已记住"
            aria-haspopup="dialog"
            aria-expanded={openMenu === "memory"}
            aria-controls="assistant-memory-panel"
            data-testid="assistant-memory-button"
            title="已记住"
            onClick={() => setOpenMenu(openMenu === "memory" ? null : "memory")}
          >
            <Brain className="size-4" aria-hidden="true" />
            {state?.memories.length ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-brand-fill)] px-1 text-[10px] font-semibold leading-none text-white">
                {state.memories.length}
              </span>
            ) : null}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1 rounded-full"
            data-testid="assistant-new-session-button"
            onClick={startNewSessionFlow}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            新会话
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="收起助手"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
          {openMenu === "memory" ? (
            <section
              id="assistant-memory-panel"
              role="dialog"
              aria-label="已记住"
              data-testid="remembered-section"
              className="absolute right-0 top-full z-30 mt-2 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-[16px] border border-border/70 bg-card p-3 text-xs shadow-[var(--shadow-card-hover)]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-muted-foreground">已记住</span>
                {state?.memories.length ? (
                  <span className="text-muted-foreground">{state.memories.length} 条自动记忆</span>
                ) : null}
              </div>
              {state?.memories && state.memories.length > 0 ? (
                <ul
                  className="flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-0.5"
                  aria-label="已记住的条目"
                >
                  {state.memories.map((memory) => (
                    <li
                      key={memory.id}
                      data-testid="remembered-memory"
                      className="flex items-start justify-between gap-2 border-t border-border/40 pt-1.5 first:border-t-0 first:pt-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] leading-snug text-muted-foreground">
                          {formatMemoryKindLabel(memory.kind as MemoryKind)} ·{" "}
                          {formatDateTime(new Date(memory.createdAt))}
                        </p>
                        <p className="mt-0.5 line-clamp-2 break-words text-xs leading-relaxed">
                          {memory.content}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={busyMemoryId === memory.id}
                        onClick={() => void handleForgetMemory(memory)}
                      >
                        {busyMemoryId === memory.id ? "撤销中…" : "撤销"}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] leading-relaxed text-muted-foreground">暂无自动记忆。</p>
              )}
            </section>
          ) : null}
        </div>
      </header>

      <div
        ref={messageAreaRef}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3"
      >
        {loading && !state && hasProject ? (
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
        {!projectsLoading && projects.length === 0 ? (
          <div className="flex flex-col gap-2 rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <p>暂无内容项目，可直接使用默认会话。</p>
            <Link
              href="/projects/new"
              onClick={onClose}
              className="font-medium text-[var(--color-brand-ink)] hover:underline"
            >
              创建第一个内容项目 →
            </Link>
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
                onClick={onClose}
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

        {!loading && hasProject && state && selectedRunId === null ? (
          <div className="flex flex-col gap-2">
            {activeRun ? (
              <div
                role="status"
                className="flex flex-col gap-2 rounded-[14px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)]/50 p-3 text-xs leading-relaxed text-[var(--color-warning)]"
              >
                <span>
                  {isDefaultSession
                    ? `当前会话有一个进行中的会话（${runStatusLabel(activeRun)}）。新会话需要等它结束或停止后才能发送，避免审批被隐藏。`
                    : `当前项目有一个进行中的会话（${runStatusLabel(activeRun)}）。新会话需要等它结束或停止后才能发送，避免审批被隐藏。`}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-fit"
                  onClick={() => setSelectedRunId(activeRun.id)}
                >
                  查看进行中的会话
                </Button>
              </div>
            ) : null}
            <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-3 text-xs leading-relaxed text-muted-foreground">
              新会话还没有对话，直接输入消息开始。
            </p>
          </div>
        ) : null}

        {selectedRunId !== null && !selectedRun && !loading && state ? (
          <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-3 text-xs leading-relaxed text-muted-foreground">
            未找到该会话，可能已被清理。可点击「新会话」开始新的对话。
          </p>
        ) : null}

        {selectedRun ? (
          <section
            key={selectedRun.id}
            aria-label={`对话运行 ${selectedRun.createdAt}`}
            className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 p-3"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className={`rounded-full border px-2 py-0.5 font-medium ${statusBadgeClass(selectedRun)}`}
              >
                {runStatusLabel(selectedRun)}
              </span>
              <span>{permissionModeLabel(selectedRun.permissionMode)}</span>
              <span>{formatRunTime(selectedRun.createdAt)}</span>
              {isRunActiveStatus(selectedRun.status) ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  className="ml-auto"
                  onClick={() => void handleStop(selectedRun.id)}
                  disabled={stopping}
                >
                  {stopping ? "停止中…" : "停止运行"}
                </Button>
              ) : (
                <Link
                  href={`/xray/${selectedRun.id}`}
                  data-testid="run-xray-link"
                  className="ml-auto rounded-full border border-border/70 bg-card px-2 py-0.5 font-medium text-foreground outline-none transition-colors hover:bg-[var(--color-surface-muted)]/60"
                >
                  运行观测
                </Link>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              {selectedRun.messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
              {selectedRun.toolSteps.length > 0 ? (
                <ul aria-label="工具调用步骤" className="flex flex-col gap-1.5">
                  {selectedRun.toolSteps.map((step) => (
                    <ToolStepItem key={step.id} step={step} />
                  ))}
                </ul>
              ) : null}
              {selectedRun.approvals.map((approval) => (
                <ApprovalCard
                  key={approval.id}
                  approval={approval}
                  busyApprovalId={busyApprovalId}
                  onAction={(item, action) =>
                    void handleApproval(item.runId, item.id, action)
                  }
                />
              ))}
              {selectedRun.status === "failed" ? (
                <div className="flex flex-col gap-2 rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)]/70 p-2.5 text-xs leading-relaxed text-destructive">
                  <span className="break-words">
                    {selectedRun.errorKind === "cancelled"
                      ? runStatusHint(selectedRun) ?? "用户已取消运行。"
                      : `${errorKindLabel(selectedRun.errorKind)}：${runStatusHint(selectedRun) ?? "运行失败，请重试。"}`}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    disabled={sending || Boolean(activeRun) || modelInvalid || workerUnavailable}
                    onClick={() => void startRun(selectedRun.input)}
                  >
                    重试
                  </Button>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {actionError ? (
          <p
            role="alert"
            className="break-words rounded-[10px] border border-destructive/25 bg-[var(--color-danger-soft)] px-2.5 py-1.5 text-xs text-destructive"
          >
            {actionError}
          </p>
        ) : null}
      </div>

      <form
        className="shrink-0 min-w-0 px-4 pb-4 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          void startRun(input);
        }}
      >
        <div className="relative" data-assistant-menu>
          {openMenu === "composer" ? (
            <div
              id="assistant-composer-panel"
              role="dialog"
              aria-label="助手选项"
              data-testid="assistant-composer-menu"
              className="absolute bottom-full left-0 right-0 z-30 mb-2 flex max-h-[60vh] flex-col gap-3 overflow-y-auto rounded-[20px] border border-border/70 bg-card p-3 text-xs shadow-[var(--shadow-card-hover)]"
            >
              <div className="flex flex-col gap-2">
                <details className="min-w-0">
                  <summary
                    data-testid="assistant-skill-picker"
                    className="inline-flex h-8 cursor-pointer list-none items-center rounded-full border border-border/70 bg-card px-3 text-xs font-medium text-foreground hover:bg-[var(--color-fill-2)]"
                  >
                    {skillSummary}
                  </summary>
                  <div className="mt-1.5 flex max-h-40 flex-col gap-1 overflow-y-auto rounded-[12px] border border-border/60 p-1.5">
                    <label className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 hover:bg-[var(--color-fill-2)]">
                      <input
                        type="checkbox"
                        checked={selectedSkillIds === null}
                        onChange={() => setSelectedSkillIds(null)}
                      />
                      自动匹配（按场景与平台）
                    </label>
                    {skills.length === 0 ? (
                      <p className="px-2 py-1 text-muted-foreground">暂无已启用的技能。</p>
                    ) : (
                      skills.map((skill) => (
                        <label
                          key={skill.id}
                          className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 hover:bg-[var(--color-fill-2)]"
                        >
                          <input
                            type="checkbox"
                            aria-label={`选择技能 ${skill.name}`}
                            checked={selectedSkillIds?.includes(skill.id) ?? false}
                            onChange={(event) => toggleSkill(skill.id, event.target.checked)}
                          />
                          <span className="truncate">{skill.name}</span>
                        </label>
                      ))
                    )}
                    <Link
                      href="/settings/skills"
                      onClick={onClose}
                      className="mt-1 border-t border-border/50 px-2 pt-1.5 text-[11px] text-[var(--color-brand-ink)] hover:underline"
                    >
                      管理技能
                    </Link>
                  </div>
                </details>

                <details className="min-w-0">
                  <summary
                    data-testid="assistant-mcp-picker"
                    className="inline-flex h-8 cursor-pointer list-none items-center rounded-full border border-border/70 bg-card px-3 text-xs font-medium text-foreground hover:bg-[var(--color-fill-2)]"
                  >
                    {mcpSummary}
                  </summary>
                  <div className="mt-1.5 flex max-h-40 flex-col gap-1 overflow-y-auto rounded-[12px] border border-border/60 p-1.5">
                    <label className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 hover:bg-[var(--color-fill-2)]">
                      <input
                        type="checkbox"
                        checked={selectedDataSourceIds === null}
                        onChange={() => setSelectedDataSourceIds(null)}
                      />
                      自动（使用全部已启用数据源）
                    </label>
                    {dataSources.length === 0 ? (
                      <p className="px-2 py-1 text-muted-foreground">暂无已启用的 MCP 数据源。</p>
                    ) : (
                      dataSources.map((source) => (
                        <label
                          key={source.id}
                          className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 hover:bg-[var(--color-fill-2)]"
                        >
                          <input
                            type="checkbox"
                            aria-label={`选择 MCP ${source.name}`}
                            checked={selectedDataSourceIds?.includes(source.id) ?? false}
                            onChange={(event) => toggleDataSource(source.id, event.target.checked)}
                          />
                          <span className="truncate">{source.name}</span>
                        </label>
                      ))
                    )}
                    <Link
                      href="/settings/data-sources"
                      onClick={onClose}
                      className="mt-1 border-t border-border/50 px-2 pt-1.5 text-[11px] text-[var(--color-brand-ink)] hover:underline"
                    >
                      管理 MCP 数据源
                    </Link>
                  </div>
                </details>
              </div>

              <Link
                href="/settings/model"
                onClick={onClose}
                data-testid="assistant-execution-mode"
                className="inline-flex h-8 w-fit items-center rounded-full border border-border/70 bg-[var(--color-surface-muted)]/50 px-3 text-[11px] text-muted-foreground hover:text-foreground"
              >
                执行模式：{permissionModeLabel(executionMode)} · 前往设置
              </Link>
            </div>
          ) : null}

          <div className="flex min-w-0 items-end gap-1 rounded-[28px] border border-border/70 bg-[var(--color-surface-muted)]/50 p-1.5 transition-[border-color,background-color] focus-within:border-ring focus-within:bg-card">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              aria-label="添加技能或 MCP"
              aria-haspopup="dialog"
              aria-expanded={openMenu === "composer"}
              aria-controls="assistant-composer-panel"
              data-testid="assistant-composer-plus"
              disabled={sending || !hasProject}
              onClick={() => setOpenMenu(openMenu === "composer" ? null : "composer")}
            >
              <Plus className="size-5" aria-hidden="true" />
            </Button>
            <Textarea
              aria-label="给 Agent 的消息"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={
                hasProject
                  ? "输入写作或改稿需求，Enter 发送…"
                  : "请先选择或创建内容项目"
              }
              disabled={sending || !hasProject}
              className="max-h-40 min-h-[40px] min-w-0 flex-1 resize-none border-0 bg-transparent px-1 py-2 shadow-none focus-visible:border-transparent focus-visible:bg-transparent"
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  if (canSend) void startRun(input);
                }
              }}
            />
            <Button
              type="submit"
              size="icon"
              disabled={!canSend}
              aria-label="发送"
              className="size-9 shrink-0 rounded-full disabled:bg-[var(--color-fill)] disabled:text-muted-foreground disabled:opacity-100"
            >
              <ArrowUp className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </form>
    </aside>
  );
}
