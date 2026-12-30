export type ChatPermissionMode = "explore" | "ask" | "auto";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  streaming?: boolean;
};

export type ChatToolStepStatus =
  | "started"
  | "running"
  | "waiting_approval"
  | "approved"
  | "rejected"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired"
  | "uncertain";

export type ChatToolStep = {
  id: string;
  name: string;
  label: string;
  status: ChatToolStepStatus;
  arguments: Record<string, unknown>;
  summary: string;
  resultSummary: string | null;
};

export type ChatApproval = {
  id: string;
  runId: string;
  toolCallId: string;
  modelToolCallId: string;
  toolName: string;
  riskLevel: string;
  status: string;
  arguments: Record<string, unknown>;
  message: string | null;
  reason: string | null;
  expiresAt: string;
  createdAt: string;
  decidedAt: string | null;
};

export type ChatRunView = {
  id: string;
  input: string;
  status: string;
  permissionMode: string;
  errorKind: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  messages: ChatMessage[];
  toolSteps: ChatToolStep[];
  approvals: ChatApproval[];
  lastEventSeq: number;
};

export type ChatModelInfo = {
  valid: boolean;
  providerLabel: string;
  modelName: string | null;
  error: string | null;
};

export type ChatWorkerInfo = {
  available: boolean;
  message: string | null;
  lastSeenAt: string | null;
};

export type ChatAutoMemory = {
  id: string;
  kind: string;
  content: string;
  createdAt: string;
  revision: number;
  sourceRef: string;
};

export type ChatSkillOption = {
  id: string;
  name: string;
  slug: string;
};

export type ChatDataSourceOption = {
  id: string;
  name: string;
};

export type ProjectChatState = {
  projectId: string | null;
  runs: ChatRunView[];
  memories: ChatAutoMemory[];
  availableSkills: ChatSkillOption[];
  availableDataSources: ChatDataSourceOption[];
  model: ChatModelInfo;
  worker: ChatWorkerInfo;
  generatedAt: string;
};

export type ChatEvent = {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt?: string;
};

export const CHAT_EVENT_TYPES = [
  "run.queued",
  "message.user",
  "run.started",
  "run.requeued",
  "run.resumed",
  "assistant.delta",
  "assistant.message",
  "tool.started",
  "tool.completed",
  "usage.recorded",
  "run.completed",
  "run.failed",
  "approval.requested",
  "approval.approved",
  "approval.rejected",
  "approval.expired",
  "approval.cancelled",
  "approval.dispatched",
  "approval.completed",
  "approval.uncertain",
  "memory.extracted",
  "memory.extraction_failed",
] as const;

export const PERMISSION_MODE_OPTIONS = [
  { value: "explore", label: "Explore · 只读" },
  { value: "ask", label: "Ask · 写操作需审批" },
  { value: "auto", label: "Auto · 写操作自动执行" },
] as const;

export const APPROVAL_STATUS_LABELS: Record<string, string> = {
  pending: "待处理",
  approved: "已批准，等待执行",
  rejected: "已拒绝",
  expired: "已过期",
  cancelled: "已取消",
  dispatching: "执行中",
  completed: "已完成",
  uncertain: "结果不确定",
};

const TOOL_STEP_STATUS_LABELS: Record<ChatToolStepStatus, string> = {
  started: "执行中",
  running: "执行中",
  waiting_approval: "等待审批",
  approved: "已批准",
  rejected: "已拒绝",
  completed: "已完成",
  failed: "失败",
  cancelled: "已取消",
  expired: "已过期",
  uncertain: "结果不确定",
};

const ERROR_KIND_LABELS: Record<string, string> = {
  provider: "模型服务错误",
  rate_limit: "模型服务限流",
  timeout: "运行超时",
  invalid_output: "模型输出格式异常",
  cancelled: "已停止",
  tool_error: "工具执行失败",
  budget_exceeded: "超出运行预算",
  no_progress: "检测到重复调用",
  uncertain: "结果不确定",
  worker_error: "运行内部错误",
};

const TOOL_LABELS: Record<string, string> = {
  get_project_summary: "读取项目概况",
  save_master_draft: "保存母稿",
  save_memory: "保存记忆",
  update_memory: "更新记忆",
  forget_memory: "删除记忆",
  search_memories: "检索记忆",
  update_style_preferences: "更新风格偏好",
  generate_platform_variants: "生成平台版本",
  regenerate_platform_variant: "重生成平台版本",
  update_variant: "编辑平台版本",
  select_title: "切换选定标题",
  build_publish_pack: "生成发布包",
  list_project_assets: "列出素材",
  check_platform_spec: "规格检查",
  check_compliance: "合规检查",
  schedule_publish: "加入发布日历",
  update_publish_receipt: "更新发布回执",
  update_project_status: "更新项目状态",
  list_schedule: "查看排期与回执",
  get_traffic_summary: "查询流量汇总",
  generate_weekly_report: "生成增强周报",
  list_inspiration_items: "查询灵感池",
  search_topic_leads: "搜索选题线索",
  parse_public_work_link: "解析公开作品链接",
  save_inspiration_item: "收藏灵感",
  get_project_review: "读取内容复盘",
};

export function isRunActiveStatus(status: string): boolean {
  return (
    status === "queued" ||
    status === "running" ||
    status === "waiting_approval" ||
    status === "paused"
  );
}

export function permissionModeLabel(mode: string): string {
  const option = PERMISSION_MODE_OPTIONS.find((item) => item.value === mode);
  return option ? option.label.split(" · ")[0]! : mode;
}

export function runStatusLabel(
  run: Pick<ChatRunView, "status" | "errorKind" | "errorMessage">,
): string {
  switch (run.status) {
    case "queued":
      return "排队中";
    case "running":
      return "运行中";
    case "waiting_approval":
      return "等待审批";
    case "paused":
      return "已暂停";
    case "done":
      return "已完成";
    case "failed":
      if (run.errorKind === "cancelled") {
        return run.errorMessage?.includes("过期") ? "审批已过期" : "已停止";
      }
      return "运行失败";
    default:
      return run.status;
  }
}

export function runStatusHint(
  run: Pick<ChatRunView, "status" | "errorKind" | "errorMessage">,
): string | null {
  if (run.status !== "failed") return null;
  if (run.errorKind === "cancelled") {
    return run.errorMessage ?? "用户已取消运行。";
  }
  return run.errorMessage ?? "运行失败，请重试。";
}

export function errorKindLabel(kind: string | null): string {
  if (!kind) return "运行错误";
  return ERROR_KIND_LABELS[kind] ?? "运行错误";
}

export function toolLabel(toolName: string): string {
  return TOOL_LABELS[toolName] ?? toolName;
}

export function toolStepStatusLabel(status: ChatToolStepStatus): string {
  return TOOL_STEP_STATUS_LABELS[status];
}

export function previewText(text: string, maxLength = 180): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength)}…`;
}

export function toolArgumentsSummary(
  toolName: string,
  args: Record<string, unknown>,
): string {
  if (toolName === "save_master_draft") {
    const title = typeof args.title === "string" ? args.title : "未命名";
    const body = typeof args.body === "string" ? args.body : "";
    return `标题：${title}；正文：${previewText(body, 80)}`;
  }
  if (toolName === "get_project_summary") {
    return "读取当前项目概况";
  }
  if (toolName === "save_memory") {
    const content = typeof args.content === "string" ? args.content : "";
    const scope = typeof args.scope === "string" ? args.scope : "";
    return `scope：${scope}；内容：${previewText(content, 80)}`;
  }
  if (toolName === "search_memories") {
    const query = typeof args.query === "string" ? args.query : "";
    return query ? `检索：${previewText(query, 80)}` : "检索长期记忆";
  }
  if (toolName === "update_style_preferences") {
    return "提议更新显式风格偏好（需审批）";
  }
  const keys = Object.keys(args);
  if (keys.length === 0) return "无参数";
  return previewText(JSON.stringify(args), 120);
}

export function toolCompletedSummary(
  toolName: string,
  args: Record<string, unknown>,
): string {
  if (toolName === "save_master_draft") {
    const title = typeof args.title === "string" ? args.title : "当前项目";
    return `已更新母稿「${title}」`;
  }
  if (toolName === "get_project_summary") {
    return "已读取项目概况";
  }
  if (toolName === "save_memory") {
    return "已记住";
  }
  if (toolName === "update_memory") {
    return "已更新记忆";
  }
  if (toolName === "forget_memory") {
    return "已删除记忆";
  }
  if (toolName === "search_memories") {
    return "已检索记忆";
  }
  if (toolName === "update_style_preferences") {
    return "已更新风格偏好";
  }
  return "执行完成";
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function upsertToolStep(
  steps: ChatToolStep[],
  stepId: string,
  update: Partial<ChatToolStep> & { name?: string },
): ChatToolStep[] {
  const index = steps.findIndex((step) => step.id === stepId);
  if (index === -1) {
    const name = update.name ?? "";
    const args = update.arguments ?? {};
    return [
      ...steps,
      {
        id: stepId,
        name,
        label: toolLabel(name),
        status: update.status ?? "started",
        arguments: args,
        summary: update.summary ?? toolArgumentsSummary(name, args),
        resultSummary: update.resultSummary ?? null,
      },
    ];
  }
  return steps.map((step, current) => {
    if (current !== index) return step;
    const nextArgs = update.arguments ?? step.arguments;
    const nextName = update.name ?? step.name;
    return {
      ...step,
      ...update,
      name: nextName,
      label: toolLabel(nextName),
      arguments: nextArgs,
      summary:
        update.summary ??
        (update.arguments ? toolArgumentsSummary(nextName, nextArgs) : step.summary),
    };
  });
}

function updateApproval(
  approvals: ChatApproval[],
  approvalId: string,
  update: Partial<ChatApproval>,
): ChatApproval[] {
  return approvals.map((approval) =>
    approval.id === approvalId ? { ...approval, ...update } : approval,
  );
}

function finishStreamingMessages(messages: ChatMessage[]): ChatMessage[] {
  if (!messages.some((message) => message.streaming)) return messages;
  return messages.map((message) =>
    message.streaming ? { ...message, streaming: false } : message,
  );
}

export function applyChatEvent(run: ChatRunView, event: ChatEvent): ChatRunView {
  if (typeof event.seq === "number" && event.seq <= run.lastEventSeq) {
    return run;
  }
  const seq = typeof event.seq === "number" ? event.seq : run.lastEventSeq + 1;
  const payload = asRecord(event.payload);
  const base: ChatRunView = { ...run, lastEventSeq: seq };
  const createdAt = event.createdAt ?? run.createdAt;

  switch (event.type) {
    case "message.user": {
      const content = asString(payload.content);
      if (!content) return base;
      return {
        ...base,
        messages: [
          ...base.messages,
          { id: `${run.id}:msg:${seq}`, role: "user", content, createdAt },
        ],
      };
    }
    case "assistant.delta": {
      const delta = asString(payload.delta);
      if (!delta) return base;
      const messages = [...base.messages];
      const last = messages[messages.length - 1];
      if (last && last.role === "assistant" && last.streaming) {
        messages[messages.length - 1] = { ...last, content: last.content + delta };
      } else {
        messages.push({
          id: `${run.id}:msg:${seq}`,
          role: "assistant",
          content: delta,
          createdAt,
          streaming: true,
        });
      }
      return { ...base, messages };
    }
    case "assistant.message": {
      const text = asString(payload.text);
      const messages = [...base.messages];
      const lastIndex = messages.length - 1;
      const last = messages[lastIndex];
      if (last && last.role === "assistant" && last.streaming) {
        if (text.trim().length > 0 || last.content.length === 0) {
          messages[lastIndex] = {
            ...last,
            content: text || last.content,
            streaming: false,
          };
        } else {
          messages[lastIndex] = { ...last, streaming: false };
        }
      } else if (text.trim().length > 0) {
        messages.push({
          id: `${run.id}:msg:${seq}`,
          role: "assistant",
          content: text,
          createdAt,
        });
      }
      return { ...base, messages };
    }
    case "tool.started": {
      const toolCallId = asString(payload.tool_call_id, `${seq}`);
      const name = asString(payload.tool_name, "unknown_tool");
      const args = asRecord(payload.arguments);
      return {
        ...base,
        toolSteps: upsertToolStep(base.toolSteps, toolCallId, {
          name,
          status: "started",
          arguments: args,
          summary: toolArgumentsSummary(name, args),
          resultSummary: null,
        }),
      };
    }
    case "tool.completed": {
      const toolCallId = asString(payload.tool_call_id, `${seq}`);
      const name = asString(payload.tool_name, "unknown_tool");
      const isError = payload.is_error === true;
      const rejected = payload.rejected === true;
      const errorMessage = asString(payload.error_message) || null;
      const approvalId = asString(payload.approval_id);
      const existing = base.toolSteps.find((step) => step.id === toolCallId);
      const args = existing?.arguments ?? {};
      const status: ChatToolStepStatus = rejected
        ? "rejected"
        : isError
          ? "failed"
          : "completed";
      const resultSummary = rejected
        ? errorMessage ?? "用户拒绝，未执行"
        : isError
          ? errorMessage ?? "工具执行失败"
          : toolCompletedSummary(name, args);
      let approvals = base.approvals;
      if (rejected && approvalId) {
        const existingApproval = approvals.find((item) => item.id === approvalId);
        const fallbackReason =
          errorMessage
            ?.replace(/^用户拒绝(，原因\/备注：)?/, "")
            .replace(/。$/, "") || null;
        approvals = updateApproval(approvals, approvalId, {
          status: "rejected",
          message: existingApproval?.message ?? errorMessage ?? "用户拒绝。",
          reason: existingApproval?.reason ?? fallbackReason,
        });
      }
      return {
        ...base,
        approvals,
        toolSteps: upsertToolStep(base.toolSteps, toolCallId, {
          name,
          status,
          resultSummary,
        }),
      };
    }
    case "approval.requested": {
      const approvalId = asString(payload.approval_id, `${seq}`);
      const toolCallId = asString(payload.tool_call_id);
      const modelToolCallId = asString(payload.model_tool_call_id, toolCallId || `${seq}`);
      const toolName = asString(payload.tool_name, "unknown_tool");
      const args = asRecord(payload.arguments);
      const approval: ChatApproval = {
        id: approvalId,
        runId: run.id,
        toolCallId,
        modelToolCallId,
        toolName,
        riskLevel: asString(payload.risk_level, "write"),
        status: "pending",
        arguments: args,
        message: null,
        reason: null,
        expiresAt: asString(payload.expires_at, createdAt),
        createdAt,
        decidedAt: null,
      };
      const exists = base.approvals.some((item) => item.id === approvalId);
      return {
        ...base,
        status: "waiting_approval",
        approvals: exists ? base.approvals : [...base.approvals, approval],
        toolSteps: upsertToolStep(base.toolSteps, modelToolCallId, {
          name: toolName,
          status: "waiting_approval",
          arguments: args,
          summary: toolArgumentsSummary(toolName, args),
          resultSummary: "等待人工审批",
        }),
      };
    }
    case "approval.approved": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      return {
        ...base,
        status: "running",
        approvals: updateApproval(base.approvals, approvalId, {
          status: "approved",
          message: "已批准，等待执行。",
        }),
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: approval?.toolName,
              status: "approved",
              resultSummary: "已批准，等待执行",
            })
          : base.toolSteps,
      };
    }
    case "approval.rejected": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      const reason = asString(payload.reason) || null;
      const message = reason ? `用户拒绝：${reason}` : "用户拒绝。";
      return {
        ...base,
        status: "running",
        approvals: updateApproval(base.approvals, approvalId, {
          status: "rejected",
          reason,
          message,
          decidedAt: event.createdAt ?? approval?.decidedAt ?? null,
        }),
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: approval?.toolName,
              status: "rejected",
              resultSummary: message,
            })
          : base.toolSteps,
      };
    }
    case "approval.cancelled": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      const reason = asString(payload.reason) || null;
      const message = reason ? `审批已取消：${reason}` : "审批已取消。";
      return {
        ...base,
        approvals: updateApproval(base.approvals, approvalId, {
          status: "cancelled",
          reason,
          message,
        }),
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: approval?.toolName,
              status: "cancelled",
              resultSummary: message,
            })
          : base.toolSteps,
      };
    }
    case "approval.expired": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      return {
        ...base,
        approvals: updateApproval(base.approvals, approvalId, {
          status: "expired",
          message: "审批已过期。",
        }),
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: approval?.toolName,
              status: "expired",
              resultSummary: "审批已过期",
            })
          : base.toolSteps,
      };
    }
    case "approval.dispatched": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      return {
        ...base,
        approvals: updateApproval(base.approvals, approvalId, {
          status: "dispatching",
          message: "正在执行。",
        }),
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: approval?.toolName,
              status: "running",
              resultSummary: "正在执行…",
            })
          : base.toolSteps,
      };
    }
    case "approval.completed": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      const toolName = asString(payload.tool_name, approval?.toolName ?? "unknown_tool");
      const isError = payload.is_error === true;
      const errorMessage = asString(payload.error_message) || null;
      const step = base.toolSteps.find((item) => item.id === modelToolCallId);
      const resultSummary = isError
        ? errorMessage ?? "工具执行失败"
        : toolCompletedSummary(toolName, step?.arguments ?? approval?.arguments ?? {});
      return {
        ...base,
        approvals: updateApproval(base.approvals, approvalId, {
          status: "completed",
          message: null,
        }),
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: toolName,
              status: isError ? "failed" : "completed",
              resultSummary,
            })
          : base.toolSteps,
      };
    }
    case "approval.uncertain": {
      const approvalId = asString(payload.approval_id);
      const modelToolCallId = asString(payload.model_tool_call_id);
      const approval = base.approvals.find((item) => item.id === approvalId);
      const message = asString(payload.message, "结果不确定，请人工核对。");
      return {
        ...base,
        approvals: approval
          ? updateApproval(base.approvals, approvalId, { status: "uncertain", message })
          : base.approvals,
        toolSteps: modelToolCallId
          ? upsertToolStep(base.toolSteps, modelToolCallId, {
              name: approval?.toolName,
              status: "uncertain",
              resultSummary: message,
            })
          : base.toolSteps,
      };
    }
    case "run.queued":
    case "run.requeued":
      return { ...base, status: "queued" };
    case "run.started":
    case "run.resumed":
      return { ...base, status: "running" };
    case "run.completed":
      return {
        ...base,
        status: "done",
        messages: finishStreamingMessages(base.messages),
      };
    case "run.failed":
      return {
        ...base,
        status: "failed",
        errorKind: asString(payload.error_kind, "worker_error"),
        errorMessage: asString(payload.message, "运行失败。"),
        messages: finishStreamingMessages(base.messages),
      };
    default:
      return base;
  }
}

export function upsertRunInState(
  state: ProjectChatState,
  runId: string,
  updater: (run: ChatRunView) => ChatRunView,
): ProjectChatState {
  return {
    ...state,
    runs: state.runs.map((run) => (run.id === runId ? updater(run) : run)),
  };
}
