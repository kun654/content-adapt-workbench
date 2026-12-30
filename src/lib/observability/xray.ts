import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { AgentRunStatus } from "@/lib/agent/types";
import type { Database } from "@/lib/db";
import {
  agentRunEvents,
  agentRuns,
  approvals,
  contentProjects,
  toolCalls,
  usageLedger,
} from "@/lib/db/schema";
import { evaluateBudgets, type BudgetCheck } from "./budget";
import type { CostStatus } from "./pricing";
import { redactSensitiveText } from "./redact";

export type XrayRunFilter = {
  status?: AgentRunStatus;
  projectId?: string;
};

export type XrayRunSummary = {
  id: string;
  projectId: string | null;
  projectTitle: string | null;
  input: string;
  status: string;
  strategy: string;
  permissionMode: string;
  model: string | null;
  provider: string | null;
  steps: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costMicros: number;
  pricedCalls: number;
  unpricedCalls: number;
  durationMs: number;
  errorKind: string | null;
  errorMessage: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
};

export type XrayToolCall = {
  id: string;
  modelToolCallId: string;
  toolName: string;
  riskLevel: string;
  status: string;
  arguments: unknown;
  resultText: string | null;
  errorMessage: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  durationMs: number | null;
  createdAt: Date;
};

export type XrayApproval = {
  id: string;
  toolCallId: string;
  modelToolCallId: string | null;
  toolName: string;
  riskLevel: string;
  status: string;
  arguments: unknown;
  reason: string | null;
  message: string | null;
  expiresAt: Date;
  decidedAt: Date | null;
  dispatchedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  uncertainAt: Date | null;
  durationMs: number | null;
  createdAt: Date;
};

export type XrayUsageRow = {
  id: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costMicros: number | null;
  costStatus: CostStatus;
  admissionWaitMs: number;
  providerLatencyMs: number;
  createdAt: Date;
};

export type XrayTimelineItemKind = "message" | "model" | "tool" | "approval" | "lifecycle";

export type XrayTimelineUsage = {
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  costMicros: number | null;
  costStatus: CostStatus;
  admissionWaitMs: number;
  providerLatencyMs: number;
};

export type XrayTimelineApproval = {
  approvalId: string | null;
  toolName: string | null;
  riskLevel: string | null;
  status: string | null;
  arguments: unknown;
  reason: string | null;
  message: string | null;
  expiresAt: string | null;
  decidedAt: Date | null;
};

export type XrayTimelineItem = {
  id: string;
  seq: number;
  type: string;
  kind: XrayTimelineItemKind;
  title: string;
  status: string;
  timestamp: Date;
  durationMs: number | null;
  text: string | null;
  toolName: string | null;
  riskLevel: string | null;
  toolCallId: string | null;
  arguments: unknown;
  resultText: string | null;
  approval: XrayTimelineApproval | null;
  usage: XrayTimelineUsage | null;
  errorKind: string | null;
};

export type XrayPromptPlanTool = {
  name: string;
  description: string;
  riskLevel: string;
  proposalOnly: boolean;
};

export type XrayPromptPlanSkill = {
  slug: string;
  name: string;
  version: number;
  appliesTo: string[];
  tools: string[] | null;
};

export type XrayPromptPlanMemory = {
  id: string;
  scope: string;
  kind: string;
  source: string;
  sourceRef: string;
};

export type XrayPromptPlan = {
  version: number;
  builtAt: Date | null;
  systemRules: string;
  projectSummary: string;
  stylePreferences: { revision: number; text: string } | null;
  injectedMemoryIds: string[];
  injectedMemories: XrayPromptPlanMemory[];
  skills: XrayPromptPlanSkill[];
  dataSourceTools: string[];
  availableTools: XrayPromptPlanTool[];
  recentMessages: Array<{ role: string; content: string }>;
};

export type XrayRunDetail = {
  run: XrayRunSummary;
  promptPlan: XrayPromptPlan | null;
  timeline: XrayTimelineItem[];
  tools: XrayToolCall[];
  approvalList: XrayApproval[];
  usage: XrayUsageRow[];
  budget: BudgetCheck;
};

export type XrayEventInput = {
  id: string;
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: Date;
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

const SENSITIVE_OBJECT_KEY =
  /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api[_-]?key|openai-api-key|access[_-]?token|refresh[_-]?token|password|passwd|secret)$/i;

function redactUnknown(value: unknown): unknown {
  if (typeof value === "string") return redactSensitiveText(value);
  if (Array.isArray(value)) return value.map(redactUnknown);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_OBJECT_KEY.test(key) ? "[已隐藏]" : redactUnknown(item);
    }
    return result;
  }
  return value;
}

function redactNullable(value: string | null): string | null {
  return value === null ? null : redactSensitiveText(value);
}

function modelToolCallIdFromKey(runId: string, idempotencyKey: string): string {
  const prefix = `${runId}:`;
  return idempotencyKey.startsWith(prefix) ? idempotencyKey.slice(prefix.length) : idempotencyKey;
}

function resultTextFromJson(raw: unknown): string | null {
  const record = asRecord(raw);
  if (!Array.isArray(record.content)) return null;
  const text = record.content
    .map((block) => {
      const item = asRecord(block);
      return item.type === "text" && typeof item.text === "string" ? item.text : "";
    })
    .filter(Boolean)
    .join("\n");
  return text.length > 0 ? redactSensitiveText(text) : null;
}

function effectiveApprovalStatus(row: {
  status: string;
  expiresAt: Date;
  decidedAt: Date | null;
}, now: Date): string {
  if (row.status === "pending" && row.expiresAt.getTime() <= now.getTime()) return "expired";
  return row.status;
}

function approvalDuration(
  createdAt: Date,
  decidedAt: Date | null,
  status: string,
  now: Date,
): number | null {
  if (decidedAt) return Math.max(0, decidedAt.getTime() - createdAt.getTime());
  if (status === "expired" || status === "pending") {
    return Math.max(0, now.getTime() - createdAt.getTime());
  }
  return null;
}

export function parsePromptPlan(raw: unknown): XrayPromptPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const record = asRecord(raw);
  if (Object.keys(record).length === 0) return null;
  const preferences = asRecord(record.stylePreferences);
  const hasPreferences = Object.keys(preferences).length > 0;
  const tools = Array.isArray(record.availableTools)
    ? record.availableTools.map((item) => {
        const tool = asRecord(item);
        return {
          name: asString(tool.name),
          description: redactSensitiveText(asString(tool.description)),
          riskLevel: asString(tool.riskLevel),
          proposalOnly: asBoolean(tool.proposalOnly),
        };
      })
    : [];
  const skills = Array.isArray(record.skills)
    ? record.skills.map((item) => {
        const skill = asRecord(item);
        return {
          slug: asString(skill.slug),
          name: asString(skill.name),
          version: asNumber(skill.version),
          appliesTo: asStringArray(skill.appliesTo),
          tools: Array.isArray(skill.tools) ? asStringArray(skill.tools) : null,
        };
      })
    : [];
  const injectedMemories = Array.isArray(record.injectedMemories)
    ? record.injectedMemories.map((item) => {
        const memory = asRecord(item);
        return {
          id: asString(memory.id),
          scope: asString(memory.scope),
          kind: asString(memory.kind),
          source: asString(memory.source),
          sourceRef: asString(memory.sourceRef),
        };
      })
    : [];
  const recentMessages = Array.isArray(record.recentMessages)
    ? record.recentMessages.map((item) => {
        const message = asRecord(item);
        return {
          role: asString(message.role),
          content: redactSensitiveText(asString(message.content)),
        };
      })
    : [];
  const builtAtValue = asNumber(record.builtAt, Number.NaN);
  return {
    version: asNumber(record.version, 1),
    builtAt: Number.isFinite(builtAtValue) ? new Date(builtAtValue) : null,
    systemRules: redactSensitiveText(asString(record.systemRules)),
    projectSummary: redactSensitiveText(asString(record.projectSummary)),
    stylePreferences: hasPreferences
      ? {
          revision: asNumber(preferences.revision),
          text: redactSensitiveText(asString(preferences.text)),
        }
      : null,
    injectedMemoryIds: asStringArray(record.injectedMemoryIds),
    injectedMemories,
    skills,
    dataSourceTools: asStringArray(record.dataSourceTools),
    availableTools: tools,
    recentMessages,
  };
}

function buildSummary(input: {
  run: typeof agentRuns.$inferSelect;
  projectTitle: string | null;
  ledger: {
    costMicros: number;
    pricedCalls: number;
    unpricedCalls: number;
    promptTokens: number;
    completionTokens: number;
    provider: string | null;
  };
  steps: number;
  now: Date;
}): XrayRunSummary {
  const { run, ledger, now } = input;
  const startedAt = run.startedAt;
  const finishedAt = run.finishedAt;
  const startMs = startedAt?.getTime() ?? run.createdAt.getTime();
  const endMs = finishedAt?.getTime() ?? now.getTime();
  return {
    id: run.id,
    projectId: run.projectId,
    projectTitle: input.projectTitle,
    input: redactSensitiveText(run.input),
    status: run.status,
    strategy: run.strategy,
    permissionMode: run.permissionMode,
    model: run.model,
    provider: ledger.provider,
    steps: input.steps,
    promptTokens: ledger.promptTokens,
    completionTokens: ledger.completionTokens,
    totalTokens: ledger.promptTokens + ledger.completionTokens,
    costMicros: ledger.costMicros,
    pricedCalls: ledger.pricedCalls,
    unpricedCalls: ledger.unpricedCalls,
    durationMs: Math.max(0, endMs - startMs),
    errorKind: run.errorKind,
    errorMessage: redactNullable(run.errorMessage),
    createdAt: run.createdAt,
    startedAt,
    finishedAt,
  };
}

function loadRunAggregates(db: Database, runIds: string[]) {
  const ledgerRows = db
    .select({
      runId: usageLedger.runId,
      costMicros: sql<number>`coalesce(sum(case when ${usageLedger.costStatus} = 'priced' then ${usageLedger.costMicros} else 0 end), 0)`,
      pricedCalls: sql<number>`coalesce(sum(case when ${usageLedger.costStatus} = 'priced' then 1 else 0 end), 0)`,
      unpricedCalls: sql<number>`coalesce(sum(case when ${usageLedger.costStatus} = 'unpriced' then 1 else 0 end), 0)`,
      promptTokens: sql<number>`coalesce(sum(${usageLedger.promptTokens}), 0)`,
      completionTokens: sql<number>`coalesce(sum(${usageLedger.completionTokens}), 0)`,
      provider: sql<string | null>`max(${usageLedger.provider})`,
    })
    .from(usageLedger)
    .groupBy(usageLedger.runId)
    .all();
  const stepRows = db
    .select({ runId: agentRunEvents.runId, steps: sql<number>`count(*)` })
    .from(agentRunEvents)
    .where(eq(agentRunEvents.type, "assistant.message"))
    .groupBy(agentRunEvents.runId)
    .all();
  const ledgerMap = new Map(
    ledgerRows
      .filter((row) => runIds.includes(row.runId))
      .map((row) => [row.runId, row] as const),
  );
  const stepMap = new Map(
    stepRows
      .filter((row) => runIds.includes(row.runId))
      .map((row) => [row.runId, Number(row.steps)] as const),
  );
  return { ledgerMap, stepMap };
}

const EMPTY_LEDGER = {
  costMicros: 0,
  pricedCalls: 0,
  unpricedCalls: 0,
  promptTokens: 0,
  completionTokens: 0,
  provider: null,
} as const;

export function listXrayRuns(
  db: Database,
  options: { filter?: XrayRunFilter; now?: Date } = {},
): XrayRunSummary[] {
  const now = options.now ?? new Date();
  const filter = options.filter ?? {};
  const conditions = [];
  if (filter.status) conditions.push(eq(agentRuns.status, filter.status));
  if (filter.projectId) conditions.push(eq(agentRuns.projectId, filter.projectId));
  const rows = db
    .select({ run: agentRuns, projectTitle: contentProjects.title })
    .from(agentRuns)
    .leftJoin(contentProjects, eq(agentRuns.projectId, contentProjects.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(agentRuns.createdAt), desc(agentRuns.id))
    .all();
  const { ledgerMap, stepMap } = loadRunAggregates(
    db,
    rows.map((row) => row.run.id),
  );
  return rows.map((row) => {
    const ledger = ledgerMap.get(row.run.id) ?? EMPTY_LEDGER;
    return buildSummary({
      run: row.run,
      projectTitle: row.projectTitle,
      ledger: {
        costMicros: Number(ledger.costMicros),
        pricedCalls: Number(ledger.pricedCalls),
        unpricedCalls: Number(ledger.unpricedCalls),
        promptTokens: Number(ledger.promptTokens),
        completionTokens: Number(ledger.completionTokens),
        provider: ledger.provider ?? null,
      },
      steps: stepMap.get(row.run.id) ?? 0,
      now,
    });
  });
}

export function buildTimeline(input: {
  runId: string;
  events: XrayEventInput[];
  toolCalls: XrayToolCall[];
  approvalList: XrayApproval[];
  now?: Date;
}): XrayTimelineItem[] {
  const now = input.now ?? new Date();
  const callsByModelId = new Map(input.toolCalls.map((call) => [call.modelToolCallId, call]));
  const approvalsByModelId = new Map(
    input.approvalList
      .filter((approval) => approval.modelToolCallId)
      .map((approval) => [approval.modelToolCallId as string, approval]),
  );
  const items: XrayTimelineItem[] = [];
  const base = (event: XrayEventInput): Omit<
    XrayTimelineItem,
    "kind" | "title" | "status" | "durationMs" | "text" | "toolName" | "riskLevel" | "toolCallId" | "arguments" | "resultText" | "approval" | "usage" | "errorKind"
  > => ({
    id: event.id,
    seq: event.seq,
    type: event.type,
    timestamp: event.createdAt,
  });
  const empty = {
    text: null,
    toolName: null,
    riskLevel: null,
    toolCallId: null,
    arguments: null,
    resultText: null,
    approval: null,
    usage: null,
    errorKind: null,
  };

  for (const event of input.events) {
    const payload = event.payload;
    switch (event.type) {
      case "assistant.delta":
        continue;
      case "message.user":
        items.push({
          ...base(event),
          ...empty,
          kind: "message",
          title: "用户消息",
          status: "received",
          durationMs: 0,
          text: redactSensitiveText(asString(payload.content)),
        });
        continue;
      case "assistant.message":
        items.push({
          ...base(event),
          ...empty,
          kind: "message",
          title: "助手消息",
          status: asString(payload.stop_reason, "stop"),
          durationMs: 0,
          text: redactSensitiveText(asString(payload.text)),
        });
        continue;
      case "tool.started": {
        const toolCallId = asString(payload.tool_call_id);
        const call = callsByModelId.get(toolCallId);
        const approval = approvalsByModelId.get(toolCallId);
        items.push({
          ...base(event),
          ...empty,
          kind: "tool",
          title: `工具开始 · ${asString(payload.tool_name, "unknown_tool")}`,
          status: "started",
          durationMs: 0,
          toolName: asString(payload.tool_name, "unknown_tool"),
          riskLevel: call?.riskLevel ?? approval?.riskLevel ?? null,
          toolCallId,
          arguments: redactUnknown(payload.arguments ?? call?.arguments ?? approval?.arguments ?? null),
        });
        continue;
      }
      case "tool.completed": {
        const toolCallId = asString(payload.tool_call_id);
        const call = callsByModelId.get(toolCallId);
        const approval = approvalsByModelId.get(toolCallId);
        const toolName = asString(payload.tool_name, "unknown_tool");
        const isError = payload.is_error === true;
        const rejected = payload.rejected === true;
        const errorMessage = asStringOrNull(payload.error_message);
        const resultText = redactNullable(
          call?.resultText ?? (errorMessage ? errorMessage : null),
        );
        items.push({
          ...base(event),
          ...empty,
          kind: "tool",
          title: rejected
            ? `工具被拒绝 · ${toolName}`
            : isError
              ? `工具失败 · ${toolName}`
              : `工具完成 · ${toolName}`,
          status: rejected ? "rejected" : isError ? "failed" : "completed",
          durationMs: call?.durationMs ?? 0,
          toolName,
          riskLevel: call?.riskLevel ?? approval?.riskLevel ?? null,
          toolCallId,
          arguments: redactUnknown(call?.arguments ?? approval?.arguments ?? null),
          resultText,
          errorKind: isError ? errorMessage : null,
        });
        continue;
      }
      case "usage.recorded": {
        const admissionWaitMs = Math.max(0, Math.round(asNumber(payload.admission_wait_ms)));
        const providerLatencyMs = Math.max(0, Math.round(asNumber(payload.provider_latency_ms)));
        const costStatus: CostStatus =
          payload.cost_status === "priced" ? "priced" : "unpriced";
        const costValue = payload.cost_micros;
        items.push({
          ...base(event),
          ...empty,
          kind: "model",
          title: "模型调用",
          status: costStatus,
          durationMs: admissionWaitMs + providerLatencyMs,
          usage: {
            provider: asString(payload.provider),
            model: asString(payload.model),
            promptTokens: Math.max(0, Math.round(asNumber(payload.prompt_tokens))),
            completionTokens: Math.max(0, Math.round(asNumber(payload.completion_tokens))),
            costMicros:
              costStatus === "priced" && typeof costValue === "number" ? costValue : null,
            costStatus,
            admissionWaitMs,
            providerLatencyMs,
          },
        });
        continue;
      }
      case "approval.requested": {
        const approvalId = asStringOrNull(payload.approval_id);
        const approval = input.approvalList.find((item) => item.id === approvalId);
        items.push({
          ...base(event),
          ...empty,
          kind: "approval",
          title: `审批请求 · ${asString(payload.tool_name, "unknown_tool")}`,
          status: "pending",
          durationMs: approval
            ? approvalDuration(approval.createdAt, approval.decidedAt, approval.status, now)
            : 0,
          toolName: asStringOrNull(payload.tool_name),
          riskLevel: asStringOrNull(payload.risk_level),
          toolCallId: asStringOrNull(payload.model_tool_call_id),
          arguments: redactUnknown(payload.arguments ?? approval?.arguments ?? null),
          approval: {
            approvalId,
            toolName: asStringOrNull(payload.tool_name),
            riskLevel: asStringOrNull(payload.risk_level),
            status: "pending",
            arguments: redactUnknown(payload.arguments ?? approval?.arguments ?? null),
            reason: null,
            message: null,
            expiresAt: asStringOrNull(payload.expires_at),
            decidedAt: null,
          },
        });
        continue;
      }
      case "approval.approved":
      case "approval.rejected":
      case "approval.expired":
      case "approval.cancelled":
      case "approval.uncertain": {
        const statusByType: Record<string, string> = {
          "approval.approved": "approved",
          "approval.rejected": "rejected",
          "approval.expired": "expired",
          "approval.cancelled": "cancelled",
          "approval.uncertain": "uncertain",
        };
        const titleByType: Record<string, string> = {
          "approval.approved": "审批决定：已批准",
          "approval.rejected": "审批决定：已拒绝",
          "approval.expired": "审批已过期",
          "approval.cancelled": "审批已取消",
          "approval.uncertain": "审批结果不确定",
        };
        const approvalId = asStringOrNull(payload.approval_id);
        const approval = input.approvalList.find((item) => item.id === approvalId);
        items.push({
          ...base(event),
          ...empty,
          kind: "approval",
          title: `${titleByType[event.type]}${payload.tool_name ? ` · ${asString(payload.tool_name)}` : ""}`,
          status: statusByType[event.type] ?? event.type,
          durationMs: approval
            ? approvalDuration(approval.createdAt, approval.decidedAt ?? event.createdAt, approval.status, now)
            : 0,
          text: redactNullable(
            asStringOrNull(payload.reason) ?? asStringOrNull(payload.message) ?? null,
          ),
          toolName: asStringOrNull(payload.tool_name),
          riskLevel: asStringOrNull(payload.risk_level),
          toolCallId: asStringOrNull(payload.model_tool_call_id),
          arguments: redactUnknown(approval?.arguments ?? null),
          approval: {
            approvalId,
            toolName: asStringOrNull(payload.tool_name),
            riskLevel: asStringOrNull(payload.risk_level),
            status: statusByType[event.type] ?? event.type,
            arguments: redactUnknown(approval?.arguments ?? null),
            reason: asStringOrNull(payload.reason),
            message: asStringOrNull(payload.message),
            expiresAt: approval?.expiresAt.toISOString() ?? asStringOrNull(payload.expires_at),
            decidedAt: approval?.decidedAt ?? (event.type === "approval.approved" || event.type === "approval.rejected" ? event.createdAt : null),
          },
        });
        continue;
      }
      case "approval.dispatched": {
        items.push({
          ...base(event),
          ...empty,
          kind: "approval",
          title: `审批放行执行${payload.tool_name ? ` · ${asString(payload.tool_name)}` : ""}`,
          status: "dispatching",
          durationMs: 0,
          toolName: asStringOrNull(payload.tool_name),
          riskLevel: asStringOrNull(payload.risk_level),
          toolCallId: asStringOrNull(payload.model_tool_call_id),
        });
        continue;
      }
      case "approval.completed": {
        const isError = payload.is_error === true;
        items.push({
          ...base(event),
          ...empty,
          kind: "approval",
          title: `审批工具${isError ? "执行失败" : "已完成"}${payload.tool_name ? ` · ${asString(payload.tool_name)}` : ""}`,
          status: isError ? "failed" : "completed",
          durationMs: asNumber(payload.duration_ms),
          text: redactNullable(asStringOrNull(payload.error_message)),
          toolName: asStringOrNull(payload.tool_name),
          riskLevel: asStringOrNull(payload.risk_level),
          toolCallId: asStringOrNull(payload.model_tool_call_id),
        });
        continue;
      }
      case "run.queued":
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "运行已排队",
          status: "queued",
          durationMs: 0,
          text: `策略：${asString(payload.strategy, "grounded_agent_loop")}；权限模式：${asString(payload.permission_mode, "ask")}`,
        });
        continue;
      case "run.started":
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "运行开始",
          status: "running",
          durationMs: 0,
          text: `尝试次数：${asNumber(payload.attempts, 1)}`,
        });
        continue;
      case "run.resumed":
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "运行恢复",
          status: "running",
          durationMs: 0,
          text: `从第 ${asNumber(payload.from_step)} 步恢复；尝试次数：${asNumber(payload.attempts, 1)}`,
        });
        continue;
      case "run.requeued":
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "运行重新入队",
          status: "queued",
          durationMs: 0,
          text: `原因：${asString(payload.reason, "unknown")}`,
        });
        continue;
      case "run.completed": {
        const usage = asRecord(payload.usage);
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "运行完成",
          status: "ok",
          durationMs: 0,
          text: `步数：${asNumber(payload.steps)}；工具调用：${asNumber(payload.completed_tool_calls)}；输入 token：${asNumber(usage.input_tokens)}；输出 token：${asNumber(usage.output_tokens)}`,
        });
        continue;
      }
      case "run.failed": {
        const errorKind = asStringOrNull(payload.error_kind);
        const cancelled = errorKind === "cancelled";
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: cancelled ? "运行已取消" : "运行失败",
          status: cancelled ? "cancelled" : "failed",
          durationMs: 0,
          text: redactSensitiveText(asString(payload.message)),
          errorKind,
        });
        continue;
      }
      case "memory.extracted":
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "记忆抽取完成",
          status: "completed",
          durationMs: 0,
          text: `写入 ${asNumber(payload.written_count ?? payload.count)} 条记忆`,
        });
        continue;
      case "memory.extraction_failed":
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: "记忆抽取失败",
          status: "failed",
          durationMs: 0,
          errorKind: asStringOrNull(payload.error_kind),
        });
        continue;
      default:
        items.push({
          ...base(event),
          ...empty,
          kind: "lifecycle",
          title: event.type,
          status: "unknown",
          durationMs: 0,
        });
    }
  }
  return items;
}

export function getXrayRunDetail(
  db: Database,
  runId: string,
  options: { env?: Record<string, string | undefined>; now?: Date } = {},
): XrayRunDetail | null {
  const now = options.now ?? new Date();
  const row = db
    .select({ run: agentRuns, projectTitle: contentProjects.title })
    .from(agentRuns)
    .leftJoin(contentProjects, eq(agentRuns.projectId, contentProjects.id))
    .where(eq(agentRuns.id, runId))
    .get();
  if (!row) return null;

  const usageRows: XrayUsageRow[] = db
    .select()
    .from(usageLedger)
    .where(eq(usageLedger.runId, runId))
    .orderBy(asc(usageLedger.createdAt), asc(usageLedger.id))
    .all()
    .map((item) => ({
      id: item.id,
      provider: item.provider,
      model: item.model,
      promptTokens: item.promptTokens,
      completionTokens: item.completionTokens,
      totalTokens: item.promptTokens + item.completionTokens,
      costMicros: item.costStatus === "priced" ? item.costMicros : null,
      costStatus: item.costStatus === "priced" ? "priced" : "unpriced",
      admissionWaitMs: item.admissionWaitMs,
      providerLatencyMs: item.providerLatencyMs,
      createdAt: item.createdAt,
    }));

  const callRows = db
    .select()
    .from(toolCalls)
    .where(eq(toolCalls.runId, runId))
    .orderBy(asc(toolCalls.createdAt), asc(toolCalls.id))
    .all();
  const tools: XrayToolCall[] = callRows.map((call) => {
    const startedAt = call.startedAt;
    const finishedAt = call.finishedAt;
    const durationMs =
      startedAt && finishedAt
        ? Math.max(0, finishedAt.getTime() - startedAt.getTime())
        : null;
    return {
      id: call.id,
      modelToolCallId: modelToolCallIdFromKey(runId, call.idempotencyKey),
      toolName: call.toolName,
      riskLevel: call.riskLevel,
      status: call.status,
      arguments: redactUnknown(call.argumentsJson),
      resultText: resultTextFromJson(call.resultJson),
      errorMessage: redactNullable(call.errorMessage),
      startedAt,
      finishedAt,
      durationMs,
      createdAt: call.createdAt,
    };
  });
  const approvalRows = db
    .select()
    .from(approvals)
    .where(eq(approvals.runId, runId))
    .orderBy(asc(approvals.createdAt), asc(approvals.id))
    .all();
  const approvalList: XrayApproval[] = approvalRows.map((approval) => {
    const call = callRows.find((item) => item.id === approval.toolCallId);
    const modelToolCallId = call ? modelToolCallIdFromKey(runId, call.idempotencyKey) : null;
    const status = effectiveApprovalStatus(approval, now);
    return {
      id: approval.id,
      toolCallId: approval.toolCallId,
      modelToolCallId,
      toolName: approval.toolName,
      riskLevel: approval.riskLevel,
      status,
      arguments: redactUnknown(approval.argumentsJson),
      reason: approval.reason,
      message: approvalMessage(approval, status),
      expiresAt: approval.expiresAt,
      decidedAt: approval.decidedAt,
      dispatchedAt: approval.dispatchedAt,
      completedAt: approval.completedAt,
      cancelledAt: approval.cancelledAt,
      uncertainAt: approval.uncertainAt,
      durationMs: approvalDuration(approval.createdAt, approval.decidedAt, status, now),
      createdAt: approval.createdAt,
    };
  });

  const events: XrayEventInput[] = db
    .select()
    .from(agentRunEvents)
    .where(eq(agentRunEvents.runId, runId))
    .orderBy(asc(agentRunEvents.seq))
    .all()
    .map((event) => ({
      id: event.id,
      seq: event.seq,
      type: event.type,
      payload: event.payloadJson,
      createdAt: event.createdAt,
    }));

  const promptTokens = usageRows.reduce((sum, item) => sum + item.promptTokens, 0);
  const completionTokens = usageRows.reduce((sum, item) => sum + item.completionTokens, 0);
  const pricedCalls = usageRows.filter((item) => item.costStatus === "priced").length;
  const unpricedCalls = usageRows.length - pricedCalls;
  const costMicros = usageRows.reduce(
    (sum, item) => sum + (item.costStatus === "priced" ? (item.costMicros ?? 0) : 0),
    0,
  );
  const steps = events.filter((event) => event.type === "assistant.message").length;
  const summary = buildSummary({
    run: row.run,
    projectTitle: row.projectTitle,
    ledger: {
      costMicros,
      pricedCalls,
      unpricedCalls,
      promptTokens,
      completionTokens,
      provider: usageRows[0]?.provider ?? null,
    },
    steps,
    now,
  });

  return {
    run: summary,
    promptPlan: parsePromptPlan(row.run.promptPlanJson),
    timeline: buildTimeline({ runId, events, toolCalls: tools, approvalList, now }),
    tools,
    approvalList,
    usage: usageRows,
    budget: evaluateBudgets(db, options.env ?? process.env, now),
  };
}

const APPROVAL_MESSAGES: Record<string, string> = {
  rejected: "用户拒绝。",
  expired: "审批已过期。",
  cancelled: "审批已取消。",
  uncertain: "结果不确定，请人工核对。",
};

function approvalMessage(
  approval: typeof approvals.$inferSelect,
  status: string,
): string | null {
  if (status === "uncertain") return APPROVAL_MESSAGES.uncertain;
  if (status === "rejected") {
    return approval.reason ? `用户拒绝：${approval.reason}` : APPROVAL_MESSAGES.rejected;
  }
  if (status === "expired") return APPROVAL_MESSAGES.expired;
  if (status === "cancelled") {
    return approval.reason ? `审批已取消：${approval.reason}` : APPROVAL_MESSAGES.cancelled;
  }
  return null;
}

/** 与会话侧边栏一致的状态/标签映射（/xray 展示用）。 */
export const XRAY_RUN_STATUS_LABELS: Record<string, string> = {
  queued: "排队中",
  running: "运行中",
  waiting_approval: "等待审批",
  paused: "已暂停",
  done: "已完成",
  failed: "运行失败",
};

export const XRAY_STRATEGY_LABELS: Record<string, string> = {
  fast_tool_route: "快速工具路由",
  grounded_agent_loop: "接地 Agent 循环",
  guarded_hitl: "受控人工审批",
  async_event_pipeline: "异步事件流水线",
  multi_agent_orchestrator: "多 Agent 编排（预留）",
};

export const XRAY_PERMISSION_LABELS: Record<string, string> = {
  explore: "Explore · 只读",
  ask: "Ask · 写操作需审批",
  auto: "Auto · 写操作自动执行",
};

export const XRAY_TOOL_STATUS_LABELS: Record<string, string> = {
  pending: "等待中",
  dispatching: "执行中",
  completed: "已完成",
  failed: "失败",
  rejected: "已拒绝",
  uncertain: "结果不确定",
  started: "开始",
  running: "执行中",
};

export const XRAY_APPROVAL_STATUS_LABELS: Record<string, string> = {
  pending: "待处理",
  approved: "已批准，等待执行",
  rejected: "已拒绝",
  expired: "已过期",
  cancelled: "已取消",
  dispatching: "执行中",
  completed: "已完成",
  uncertain: "结果不确定",
};

export const XRAY_TOOL_RISK_LABELS: Record<string, string> = {
  read: "只读",
  draft: "草稿",
  write: "写入",
  irreversible: "不可逆",
  external: "外部写操作",
  external_read: "外部只读",
};

export const XRAY_ERROR_KIND_LABELS: Record<string, string> = {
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

export function runStatusLabel(status: string): string {
  return XRAY_RUN_STATUS_LABELS[status] ?? status;
}

export function strategyLabel(strategy: string): string {
  return XRAY_STRATEGY_LABELS[strategy] ?? strategy;
}

export function permissionModeLabel(mode: string): string {
  return XRAY_PERMISSION_LABELS[mode] ?? mode;
}

export function riskLevelLabel(level: string | null | undefined): string {
  if (!level) return "—";
  return XRAY_TOOL_RISK_LABELS[level] ?? level;
}

export function toolStatusLabel(status: string): string {
  return XRAY_TOOL_STATUS_LABELS[status] ?? status;
}

export function approvalStatusLabel(status: string): string {
  return XRAY_APPROVAL_STATUS_LABELS[status] ?? status;
}

export function errorKindLabel(kind: string | null | undefined): string {
  if (!kind) return "—";
  return XRAY_ERROR_KIND_LABELS[kind] ?? kind;
}
