import os from "node:os";
import { randomUUID } from "node:crypto";
import { Agent, type AgentEvent } from "@earendil-works/pi-agent-core";
import { count, eq } from "drizzle-orm";
import {
  AI_ERROR_LABELS,
  detectAiErrorKind,
  type AssistantMessage,
  type Message,
  type ModelRuntime,
  type RuntimeStreamFn,
} from "@/lib/ai";
import { getDb } from "@/lib/db";
import { getEffectiveModelRuntime } from "@/lib/settings/model-settings";
import { agentJobs, toolCalls } from "@/lib/db/schema";
import { budgetViolationMessage, evaluateBudgets } from "@/lib/observability/budget";
import { createJsonLogger, type JsonLogger } from "@/lib/observability/logger";
import { priceUsage } from "@/lib/observability/pricing";
import {
  createTraceRuntime,
  type TraceExporter,
  type TraceRuntime,
} from "@/lib/observability/trace-exporter";
import {
  cancelApprovedApprovalFenced,
  claimApprovalDispatchFenced,
  completeApprovalFenced,
  executeSnapshotTool,
  findApprovedApproval,
  modelToolCallIdOf,
  requestApprovalFenced,
} from "./approvals";
import { loadAgentConfig, type AgentConfig, type AgentEnvironment } from "./config";
import type { AgentDb } from "./db-tx";
import { appendRunEventTx } from "./events";
import { fencedWrite, heartbeatLease, LeaseLostError, verifyLease } from "./fencing";
import { decideToolPermission } from "./permissions";
import { updateRunStatusTx, type AgentRunRow } from "./state";
import {
  appendEventFenced,
  claimNextJob,
  createToolCallPendingFenced,
  finishToolCallFenced,
  markToolCallDispatchingFenced,
  recordUsageFenced,
  recoverExpiredRuns,
  saveCheckpointFenced,
} from "./store";
import {
  createConversationRuntimeToolRegistry,
  createDefaultToolRegistry,
  createRuntimeToolRegistry,
  type ToolExecutionDecision,
  type ToolRegistry,
} from "./tools";
import type {
  AgentCheckpoint,
  AgentErrorKind,
  AgentLease,
  AgentOutcome,
  AgentUsage,
  StoredToolResult,
} from "./types";

export function createWorkerOwner(): string {
  return `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
}

export type RunWorkerOnceOptions = {
  db?: AgentDb;
  runtime?: ModelRuntime;
  env?: AgentEnvironment;
  config?: AgentConfig;
  owner?: string;
  registry?: ToolRegistry;
  clock?: () => Date;
  shutdownSignal?: AbortSignal;
  onHeartbeat?: (now: Date) => void;
  logger?: JsonLogger;
  trace?: TraceRuntime;
  traceExporter?: TraceExporter;
};

export async function runWorkerOnce(options: RunWorkerOnceOptions = {}): Promise<AgentOutcome> {
  const env = options.env ?? process.env;
  const config = options.config ?? loadAgentConfig(env);
  const registry = options.registry ?? createDefaultToolRegistry();
  const dynamicMcp = !options.registry;
  const clock = options.clock ?? (() => new Date());
  const owner = options.owner ?? createWorkerOwner();
  const db = options.db ?? (await getDb());
  const runtime = options.runtime ?? getEffectiveModelRuntime(db, env);
  const logger = options.logger ?? createJsonLogger();
  const trace =
    options.trace ??
    createTraceRuntime(env, { logger, exporter: options.traceExporter });

  const now = clock();
  recoverExpiredRuns(db, { now });
  const claimed = claimNextJob(db, {
    owner,
    leaseMs: config.leaseMs,
    now,
  });
  if (!claimed) {
    return { kind: "idle" };
  }
  const outcome = await processClaimedJob({
    db,
    runtime,
    config,
    registry,
    dynamicMcp,
    env,
    clock,
    lease: claimed.lease,
    run: claimed.run,
    shutdownSignal: options.shutdownSignal,
    onHeartbeat: options.onHeartbeat,
    logger,
    trace,
  });
  logAndTraceOutcome({ logger, trace, run: claimed.run, runtime, outcome, clock });
  return outcome;
}

function logAndTraceOutcome(input: {
  logger: JsonLogger;
  trace: TraceRuntime;
  run: AgentRunRow;
  runtime: ModelRuntime;
  outcome: AgentOutcome;
  clock: () => Date;
}): void {
  const { logger, trace, run, runtime, outcome, clock } = input;
  if (outcome.kind === "idle" || outcome.kind === "lease_lost") return;
  const now = clock();
  const startedAt = run.startedAt ?? run.createdAt;
  const durationMs = Math.max(0, now.getTime() - startedAt.getTime());
  const common = {
    run_id: run.id,
    duration_ms: durationMs,
    status: outcome.kind,
  };
  const attributes = {
    strategy: run.strategy,
    permission_mode: run.permissionMode,
    model_provider: runtime.provider,
    model_name: runtime.modelName,
  };
  if (outcome.kind === "completed") {
    logger.info("run_completed", { ...common, status: "done" });
    trace.emit({
      name: "run",
      runId: run.id,
      projectId: run.projectId,
      timestamp: now,
      durationMs,
      status: "ok",
      attributes,
    });
    return;
  }
  if (outcome.kind === "waiting_approval") {
    logger.info("run_waiting_approval", { ...common, approval_id: outcome.approvalId });
    trace.emit({
      name: "run",
      runId: run.id,
      projectId: run.projectId,
      timestamp: now,
      durationMs,
      status: "waiting",
      attributes: { ...attributes, approval_status: "pending" },
    });
    return;
  }
  if (outcome.kind === "requeued") {
    logger.info("run_requeued", { ...common, reason: outcome.reason });
    trace.emit({
      name: "run",
      runId: run.id,
      projectId: run.projectId,
      timestamp: now,
      durationMs,
      status: "requeued",
      attributes: { ...attributes, reason: outcome.reason },
    });
    return;
  }
  logger.warn("run_failed", { ...common, status: "failed", error_kind: outcome.errorKind });
  trace.emit({
    name: "run",
    runId: run.id,
    projectId: run.projectId,
    timestamp: now,
    durationMs,
    status: "error",
    attributes: { ...attributes, error_kind: outcome.errorKind },
  });
  trace.emit({
    name: "run.error",
    runId: run.id,
    projectId: run.projectId,
    timestamp: now,
    durationMs,
    status: "error",
    attributes: { ...attributes, error_kind: outcome.errorKind },
  });
}

function messageText(message: AssistantMessage): string {
  return message.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("");
}

function collectToolCallIds(messages: Message[]): string[] {
  return messages
    .filter((message) => message.role === "toolResult")
    .map((message) => message.toolCallId);
}

function countAssistantTurns(messages: Message[]): number {
  return messages.filter(
    (message) =>
      message.role === "assistant" &&
      message.stopReason !== "error" &&
      message.stopReason !== "aborted",
  ).length;
}

function buildCheckpoint(
  messages: Message[],
  usage: AgentUsage,
): AgentCheckpoint {
  const transcript = messages.filter((message) => message.role !== "system");
  return {
    version: 1,
    step: countAssistantTurns(transcript),
    messages: transcript,
    completedToolCalls: collectToolCallIds(transcript),
    usage: { ...usage },
  };
}

function normalizeToolResult(raw: unknown, isError: boolean): StoredToolResult {
  const record =
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawContent = Array.isArray(record.content) ? record.content : [];
  const content = rawContent.map((block) => {
    if (typeof block === "object" && block !== null) {
      const item = block as Record<string, unknown>;
      if (item.type === "text" && typeof item.text === "string") {
        return { type: "text" as const, text: item.text };
      }
    }
    return { type: "text" as const, text: JSON.stringify(block) };
  });
  const result: StoredToolResult = {
    content,
    details: record.details ?? null,
    isError: isError || record.isError === true,
  };
  if (record.terminate === true) {
    result.terminate = true;
  }
  return result;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? String(value);
}

async function processClaimedJob(input: {
  db: AgentDb;
  runtime: ModelRuntime;
  config: AgentConfig;
  registry: ToolRegistry;
  dynamicMcp?: boolean;
  env: AgentEnvironment;
  clock: () => Date;
  lease: AgentLease;
  run: AgentRunRow;
  shutdownSignal?: AbortSignal;
  onHeartbeat?: (now: Date) => void;
  logger: JsonLogger;
  trace: TraceRuntime;
}): Promise<AgentOutcome> {
  const { db, runtime, config, env, clock, lease, run, shutdownSignal, onHeartbeat, logger, trace } =
    input;
  const runId = lease.runId;
  const jobId = lease.jobId;
  const promptPlan = run.promptPlanJson;
  const checkpoint = run.checkpointJson;
  if (!promptPlan || !checkpoint) {    return failRun(
      db,
      lease,
      runtime,
      clock(),
      "worker_error",
      "运行缺少 PromptPlan 或检查点快照。",
    );
  }
  // 动态注册表按 PromptPlan 快照中的 MCP 工具名 + 当前仍有效的授权重建，撤销授权后调用会被拒绝。
  const buildRuntimeRegistry =
    run.projectId === null
      ? createConversationRuntimeToolRegistry
      : createRuntimeToolRegistry;
  const registry = input.dynamicMcp
    ? (
        await buildRuntimeRegistry({
          db,
          onlyMcpToolNames: promptPlan.dataSourceTools ?? [],
        })
      ).registry
    : input.registry;
  if (!verifyLease(db, lease, clock())) {
    console.warn("[agent-worker] 租约校验失败，放弃处理当前运行。");
    return { kind: "lease_lost", runId, jobId };
  }

  const usage: AgentUsage = { ...checkpoint.usage };
  let activeCheckpoint: AgentCheckpoint = checkpoint;
  let leaseLost = false;
  let shutdownRequested = false;
  let pauseRequested = false;
  let pausedApprovalId: string | null = null;
  let pausedModelToolCallId: string | null = null;
  let wallTimedOut = false;
  let maxStepsExceeded = false;
  let maxToolCallsExceeded = false;
  let maxTokensExceeded = false;
  let budgetExceededMessage: string | null = null;
  let noProgressTriggered = false;
  let admissionStartedAt: Date | null = null;
  let pendingModelCall: {
    admissionStartedAt: Date;
    providerStartedAt: Date;
    providerEndedAt: Date | null;
  } | null = null;
  const toolStartedAt = new Map<string, Date>();
  let unexpectedError: unknown = null;
  let modelRequestCount = 0;
  let toolCallCount =db
    .select({ value: count() })
    .from(toolCalls)
    .where(eq(toolCalls.runId, runId))
    .get()?.value ?? 0;
  let previousSignature: string | null = null;
  let repeatCount = 0;
  let finished = false;

  const loseLease = (): void => {
    if (leaseLost) return;
    leaseLost = true;
    try {
      agent?.abort();
    } catch {
      // Agent 可能尚未创建，忽略。
    }
    console.warn("[agent-worker] 租约已失效，停止推进当前运行，不再写入。");
  };

  const assertLeaseAlive = (): boolean => {
    if (leaseLost) return false;
    if (!verifyLease(db, lease, clock())) {
      loseLease();
      return false;
    }
    return true;
  };

  const handleFencedError = (error: unknown): boolean => {
    if (error instanceof LeaseLostError) {
      loseLease();
      return true;
    }
    throw error;
  };

  const approvedApproval = findApprovedApproval(db, runId);
  if (approvedApproval) {
    const toolSummary = registry.get(approvedApproval.toolName);
    const currentFingerprint = registry.getFingerprint(approvedApproval.toolName);
    const validationNow = clock();
    let invalidReason: string | null = null;
    if (!toolSummary || !currentFingerprint) {
      invalidReason = `审批对应的工具 ${approvedApproval.toolName} 已不存在，原审批已取消，请重新发起调用。`;
    } else if (currentFingerprint !== approvedApproval.definitionFingerprint) {
      invalidReason = `工具 ${approvedApproval.toolName} 的定义已变更（指纹不一致），原审批已取消，请重新发起调用。`;
    } else if (approvedApproval.expiresAt.getTime() <= validationNow.getTime()) {
      invalidReason = `审批已过期，原审批已取消，请重新发起调用。`;
    }
    if (invalidReason) {
      try {
        cancelApprovedApprovalFenced(db, lease, {
          approvalId: approvedApproval.id,
          reason: invalidReason,
          now: validationNow,
        });
      } catch (error) {
        if (handleFencedError(error)) {
          return { kind: "lease_lost", runId, jobId };
        }
        throw error;
      }
      return {
        kind: "failed",
        runId,
        jobId,
        errorKind: "tool_error",
        message: invalidReason,
      };
    }
    let claim;
    try {
      claim = claimApprovalDispatchFenced(db, lease, approvedApproval.id, clock());
    } catch (error) {
      if (handleFencedError(error)) {
        return { kind: "lease_lost", runId, jobId };
      }
      throw error;
    }
    if (claim.state !== "dispatching") {
      return failRun(
        db,
        lease,
        runtime,
        clock(),
        "cancelled",
        "审批已取消或状态变化，无法执行。",
      );
    }
    const modelToolCallId = modelToolCallIdOf(runId, claim.call.idempotencyKey);
    const approvalStartedAt = clock();
    let snapshotResult: StoredToolResult;
    try {
      snapshotResult = await executeSnapshotTool(registry, {
        approval: claim.approval,
        modelToolCallId,
        projectId: run.projectId ?? "",
      });
    } catch (error) {
      if (error instanceof LeaseLostError) {
        loseLease();
        return { kind: "lease_lost", runId, jobId };
      }
      throw error;
    }
    let updatedCheckpoint: AgentCheckpoint | null;
    const approvalCompletedAt = clock();
    try {
      updatedCheckpoint = completeApprovalFenced(db, lease, {
        approvalId: claim.approval.id,
        modelToolCallId,
        result: snapshotResult,
        now: approvalCompletedAt,
      });
    } catch (error) {
      if (error instanceof LeaseLostError) {
        loseLease();
        return { kind: "lease_lost", runId, jobId };
      }
      throw error;
    }
    if (!updatedCheckpoint) {
      return failRun(
        db,
        lease,
        runtime,
        clock(),
        "tool_error",
        "审批状态已变化，无法提交工具结果。",
      );
    }
    const approvalDurationMs = Math.max(
      0,
      approvalCompletedAt.getTime() - approvalStartedAt.getTime(),
    );
    trace.emit({
      name: "approval.completed",
      runId,
      projectId: run.projectId,
      timestamp: approvalCompletedAt,
      durationMs: approvalDurationMs,
      status: snapshotResult.isError ? "error" : "ok",
      attributes: {
        tool_name: claim.approval.toolName,
        tool_risk_level: claim.approval.riskLevel,
        tool_status: snapshotResult.isError ? "failed" : "completed",
        approval_status: "completed",
      },
    });
    logger.info("approval_completed", {
      run_id: runId,
      approval_id: claim.approval.id,
      tool: claim.approval.toolName,
      duration_ms: approvalDurationMs,
      status: snapshotResult.isError ? "failed" : "completed",
      ...(snapshotResult.isError ? { error_kind: "tool_error" } : {}),
    });
    activeCheckpoint = updatedCheckpoint;
  }

  const beforeExecute = (info: {
    toolName: string;
    toolCallId: string;
    args: unknown;
  }): ToolExecutionDecision => {
    if (leaseLost) {
      return { action: "deny", code: "tool_error", message: "租约已失效。" };
    }
    if (!assertLeaseAlive()) {
      return { action: "deny", code: "tool_error", message: "租约已失效。" };
    }
    let decision;
    try {
      decision = markToolCallDispatchingFenced(
        db,
        lease,
        info.toolCallId,
        clock(),
        info.args,
      );
    } catch (error) {
      if (handleFencedError(error)) {
        return { action: "deny", code: "tool_error", message: "租约已失效。" };
      }
      throw error;
    }
    if (decision.state === "replay") {
      return { action: "replay", result: decision.result };
    }
    if (decision.state === "missing") {
      return { action: "deny", code: "tool_error", message: "缺少工具调用记录。" };
    }
    if (decision.state === "blocked") {
      return { action: "deny", code: "tool_error", message: "工具调用状态不允许执行。" };
    }
    toolCallCount += 1;
    if (toolCallCount > config.maxToolCalls) {
      maxToolCallsExceeded = true;
      try {
        agent?.abort();
      } catch {
        // ignore
      }
      return {
        action: "deny",
        code: "budget_exceeded",
        message: `已达到最大工具调用数限制（${config.maxToolCalls} 次）。`,
      };
    }
    const signature = `${info.toolName}:${stableStringify(info.args)}`;
    if (signature === previousSignature) {
      repeatCount += 1;
    } else {
      previousSignature = signature;
      repeatCount = 1;
    }
    if (repeatCount >= config.noProgressThreshold) {
      noProgressTriggered = true;
      try {
        agent?.abort();
      } catch {
        // ignore
      }
      return {
        action: "deny",
        code: "no_progress",
        message: "检测到连续重复的工具调用，已中止运行。",
      };
    }
    return { action: "execute" };
  };

  const agentTools = registry.toAgentTools(
    { runId, projectId: run.projectId ?? "" },
    { beforeExecute },
  );

  const handleEvent = (event: AgentEvent): void => {
    if (leaseLost) return;
    const now = clock();
    try {
      switch (event.type) {
        case "message_update": {
          if (
            event.message.role === "assistant" &&
            event.assistantMessageEvent.type === "text_delta"
          ) {
            appendEventFenced(
              db,
              lease,
              "assistant.delta",
              { delta: event.assistantMessageEvent.delta },
              now,
            );
          }
          break;
        }
        case "message_end": {
          if (event.message.role === "assistant") {
            const message = event.message;
            const call = pendingModelCall;
            pendingModelCall = null;
            admissionStartedAt = null;
            if (message.stopReason === "error" || message.stopReason === "aborted") {
              break;
            }
            const admissionWaitMs = call
              ? Math.max(0, call.providerStartedAt.getTime() - call.admissionStartedAt.getTime())
              : 0;
            const providerEndedAt = call?.providerEndedAt ?? now;
            const providerLatencyMs = call
              ? Math.max(0, providerEndedAt.getTime() - call.providerStartedAt.getTime())
              : 0;
            const promptTokens = message.usage.input ?? 0;
            const completionTokens = message.usage.output ?? 0;
            if (promptTokens + completionTokens > 0) {
              const pricing = priceUsage({
                provider: message.provider,
                model: message.model,
                promptTokens,
                completionTokens,
                env,
              });
              const totals = recordUsageFenced(
                db,
                lease,
                {
                  provider: message.provider,
                  model: message.model,
                  promptTokens,
                  completionTokens,
                  costMicros: pricing.costMicros,
                  costStatus: pricing.costStatus,
                  admissionWaitMs,
                  providerLatencyMs,
                },
                now,
              );
              usage.inputTokens = totals.inputTokens;
              usage.outputTokens = totals.outputTokens;
              usage.costMicros = totals.costMicros;
              logger.info("model_call", {
                run_id: runId,
                duration_ms: admissionWaitMs + providerLatencyMs,
                admission_wait_ms: admissionWaitMs,
                provider_latency_ms: providerLatencyMs,
                model_provider: message.provider,
                model_name: message.model,
                prompt_tokens: promptTokens,
                completion_tokens: completionTokens,
                cost_status: pricing.costStatus,
                status: "ok",
              });
              trace.emit({
                name: "model.call",
                runId,
                projectId: run.projectId,
                timestamp: now,
                durationMs: admissionWaitMs + providerLatencyMs,
                status: "ok",
                attributes: {
                  model_provider: message.provider,
                  model_name: message.model,
                  prompt_tokens: promptTokens,
                  completion_tokens: completionTokens,
                  admission_wait_ms: admissionWaitMs,
                  provider_latency_ms: providerLatencyMs,
                  cost_status: pricing.costStatus,
                  ...(pricing.costMicros !== null ? { cost_micros: pricing.costMicros } : {}),
                },
              });
              if (
                !maxTokensExceeded &&
                totals.inputTokens + totals.outputTokens > config.maxRunTokens
              ) {
                maxTokensExceeded = true;
                try {
                  agent?.abort();
                } catch {
                  // ignore
                }
              }
            }
            const toolCallsInMessage = message.content
              .filter((block) => block.type === "toolCall")
              .map((block) => block.name);
            const assistantEvent = {
              text: messageText(message),
              stop_reason: message.stopReason,
              tool_calls: toolCallsInMessage,
            };
            // 复用受 fencing 保护的事件写入。
            appendEventFenced(db, lease, "assistant.message", assistantEvent, now);
          } else if (event.message.role === "toolResult") {
            if (pauseRequested && event.message.toolCallId === pausedModelToolCallId) {
              break;
            }
            const transcript = agent.state.messages.filter(
              (message) => message.role !== "system",
            );
            saveCheckpointFenced(db, lease, buildCheckpoint(transcript, usage), now);
          }
          break;
        }
        case "tool_execution_start": {
          toolStartedAt.set(event.toolCallId, now);
          const summary = registry.get(event.toolName);
          createToolCallPendingFenced(
            db,
            lease,
            {
              toolCallId: event.toolCallId,
              toolName: event.toolName,
              riskLevel: summary?.riskLevel ?? "read",
              arguments: event.args,
            },
            now,
          );
          break;
        }
        case "tool_execution_end": {
          if (pauseRequested && event.toolCallId === pausedModelToolCallId) {
            break;
          }
          finishToolCallFenced(
            db,
            lease,
            event.toolCallId,
            normalizeToolResult(event.result, event.isError),
            now,
          );
          const startedAt = toolStartedAt.get(event.toolCallId);
          toolStartedAt.delete(event.toolCallId);
          const durationMs = startedAt ? Math.max(0, now.getTime() - startedAt.getTime()) : 0;
          const summary = registry.get(event.toolName);
          logger.log(
            event.isError ? "warn" : "info",
            event.isError ? "tool_failed" : "tool_completed",
            {
              run_id: runId,
              tool: event.toolName,
              duration_ms: durationMs,
              status: event.isError ? "failed" : "completed",
              ...(event.isError ? { error_kind: "tool_error" } : {}),
            },
          );
          trace.emit({
            name: "tool.call",
            runId,
            projectId: run.projectId,
            timestamp: now,
            durationMs,
            status: event.isError ? "error" : "ok",
            attributes: {
              tool_name: event.toolName,
              tool_risk_level: summary?.riskLevel ?? "read",
              tool_status: event.isError ? "failed" : "completed",
            },
          });
          break;
        }
        default:
          break;
      }
    } catch (error) {
      if (error instanceof LeaseLostError) {
        loseLease();
        return;
      }
      unexpectedError = error;
      try {
        agent?.abort();
      } catch {
        // ignore
      }
    }
  };

  const streamFn: RuntimeStreamFn = (model, context, options) => {
    const providerStartedAt = clock();
    const admissionStart = admissionStartedAt ?? providerStartedAt;
    const call: {
      admissionStartedAt: Date;
      providerStartedAt: Date;
      providerEndedAt: Date | null;
    } = {
      admissionStartedAt: admissionStart,
      providerStartedAt,
      providerEndedAt: null,
    };
    pendingModelCall = call;
    admissionStartedAt = null;
    const stream = runtime.streamFn(model, context, options);
    const markProviderEnded = (): void => {
      call.providerEndedAt = clock();
    };
    void stream.result().then(markProviderEnded, markProviderEnded);
    return stream;
  };

  const agent: Agent = new Agent({
    initialState: {
      model: runtime.model,
      systemPrompt: promptPlan.systemPrompt,
      tools: agentTools,
      messages: activeCheckpoint.messages,
      thinkingLevel: "off",
    },
    streamFn,
    toolExecution: "sequential",
    prepareRequest: () => {
      if (pauseRequested) {
        return;
      }
      modelRequestCount += 1;
      if (modelRequestCount > config.maxSteps) {
        maxStepsExceeded = true;
        try {
          agent.abort();
        } catch {
          // ignore
        }
        return;
      }
      assertLeaseAlive();
      const budget = evaluateBudgets(db, env, clock());
      if (!budget.ok) {
        budgetExceededMessage =
          budgetViolationMessage(budget) ?? "已达到预算上限，无法继续发起模型请求。";
        try {
          agent.abort();
        } catch {
          // ignore
        }
        return;
      }
      admissionStartedAt = clock();
    },
    beforeToolCall: async ({ toolCall, args }) => {
      if (!assertLeaseAlive()) {
        return { block: true, reason: "租约已失效。", terminate: true };
      }
      const summary = registry.get(toolCall.name);
      if (!summary) {
        return { block: true, reason: `工具 ${toolCall.name} 不存在。`, terminate: true };
      }
      const permission = decideToolPermission({
        mode: run.permissionMode,
        riskLevel: summary.riskLevel,
        alwaysRequiresApproval: summary.alwaysRequiresApproval,
        proposalOnly: summary.proposalOnly,
      });
      if (permission.action === "deny") {
        return { block: true, reason: permission.reason };
      }
      if (permission.action === "require_approval") {
        const fingerprint = registry.getFingerprint(toolCall.name);
        if (!fingerprint) {
          return { block: true, reason: `工具 ${toolCall.name} 不存在。`, terminate: true };
        }
        const transcript = agent.state.messages.filter((message) => message.role !== "system");
        const pauseCheckpoint = buildCheckpoint(transcript, usage);
        try {
          const approvalNow = clock();
          const approval = requestApprovalFenced(db, lease, {
            modelToolCallId: toolCall.id,
            toolName: summary.name,
            riskLevel: summary.riskLevel,
            validatedArgs: args,
            definitionFingerprint: fingerprint,
            checkpoint: pauseCheckpoint,
            now: approvalNow,
          });
          logger.info("approval_requested", {
            run_id: runId,
            approval_id: approval.id,
            tool: summary.name,
            status: "pending",
          });
          trace.emit({
            name: "approval.request",
            runId,
            projectId: run.projectId,
            timestamp: approvalNow,
            durationMs: 0,
            status: "pending",
            attributes: {
              tool_name: summary.name,
              tool_risk_level: summary.riskLevel,
              approval_status: "pending",
            },
          });
          pauseRequested = true;
          pausedApprovalId = approval.id;
          pausedModelToolCallId = toolCall.id;
          try {
            agent.abort();
          } catch {
            // ignore
          }
          return { block: true, reason: "等待用户审批。", terminate: true };
        } catch (error) {
          if (error instanceof LeaseLostError) {
            loseLease();
            return { block: true, reason: "租约已失效。", terminate: true };
          }
          unexpectedError = error;
          try {
            agent.abort();
          } catch {
            // ignore
          }
          return { block: true, reason: "内部错误。", terminate: true };
        }
      }
      return undefined;
    },
    // 票 12/17 将在此接入结果审计与可观测性扩展。
    afterToolCall: async () => undefined,
  });

  const onShutdown = (): void => {
    shutdownRequested = true;
    try {
      agent.abort();
    } catch {
      // ignore
    }
  };
  if (shutdownSignal) {
    if (shutdownSignal.aborted) {
      onShutdown();
    } else {
      shutdownSignal.addEventListener("abort", onShutdown, { once: true });
    }
  }

  const unsubscribe = agent.subscribe((event) => {
    handleEvent(event);
  });
  const heartbeatTimer = setInterval(() => {
    if (finished || leaseLost) return;
    try {
      if (!heartbeatLease(db, lease, clock(), config.leaseMs)) {
        loseLease();
        return;
      }
      try {
        onHeartbeat?.(clock());
      } catch {
        // Worker 心跳仅用于健康状态展示，写入失败不影响运行。
      }
    } catch (error) {
      if (error instanceof LeaseLostError) {
        loseLease();
      } else {
        unexpectedError = error;
        try {
          agent.abort();
        } catch {
          // ignore
        }
      }
    }
  }, config.heartbeatMs);
  const wallTimer = setTimeout(() => {
    if (finished || leaseLost) return;
    wallTimedOut = true;
    try {
      agent.abort();
    } catch {
      // ignore
    }
  }, config.wallTimeoutMs);

  return (async () => {
    try {
      if (!shutdownRequested) {
        await agent.continue();
      }
    } catch (error) {
      if (!leaseLost) {
        unexpectedError = error;
      }
    } finally {
      finished = true;
      clearInterval(heartbeatTimer);
      clearTimeout(wallTimer);
      shutdownSignal?.removeEventListener("abort", onShutdown);
      unsubscribe();
    }

    const now = clock();
    if (leaseLost) {
      return { kind: "lease_lost", runId, jobId };
    }
    if (pauseRequested && pausedApprovalId) {
      return { kind: "waiting_approval", runId, jobId, approvalId: pausedApprovalId };
    }
    if (shutdownRequested) {
      try {
        fencedWrite(
          db,
          lease,
          (tx) => {
            const updatedRun = updateRunStatusTx(
              tx,
              runId,
              "running",
              "queued",
              { leaseOwner: null, leaseExpiresAt: null },
              now,
            );
            tx.update(agentJobs)
              .set({ status: "queued", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
              .where(eq(agentJobs.id, jobId))
              .run();
            appendRunEventTx(
              tx,
              runId,
              "run.requeued",
              {
                reason: "worker_shutdown",
                previous_lease_owner: lease.owner,
                previous_attempts: lease.attempts,
                checkpoint_step: updatedRun.checkpointJson?.step ?? 0,
              },
              now,
            );
          },
          now,
        );
        return { kind: "requeued", runId, jobId, reason: "worker_shutdown" };
      } catch (error) {
        if (error instanceof LeaseLostError) {
          return { kind: "lease_lost", runId, jobId };
        }
        throw error;
      }
    }
    if (unexpectedError) {
      return failRun(db, lease, runtime, now, "worker_error", "运行过程中发生内部错误。");
    }
    if (wallTimedOut) {
      return failRun(
        db,
        lease,
        runtime,
        now,
        "timeout",
        `运行超过墙钟超时限制（${config.wallTimeoutMs} ms），已中止。`,
      );
    }
    if (maxStepsExceeded) {
      return failRun(
        db,
        lease,
        runtime,
        now,
        "budget_exceeded",
        `已达到最大步数限制（${config.maxSteps} 步），运行已中止。`,
      );
    }
    if (maxToolCallsExceeded) {
      return failRun(
        db,
        lease,
        runtime,
        now,
        "budget_exceeded",
        `已达到最大工具调用数限制（${config.maxToolCalls} 次），运行已中止。`,
      );
    }
    if (maxTokensExceeded) {
      return failRun(
        db,
        lease,
        runtime,
        now,
        "budget_exceeded",
        `已达到单次运行 token 上限（${config.maxRunTokens}），运行已中止。`,
      );
    }
    if (budgetExceededMessage) {
      return failRun(db, lease, runtime, now, "budget_exceeded", budgetExceededMessage);
    }
    if (noProgressTriggered) {
      return failRun(
        db,
        lease,
        runtime,
        now,
        "no_progress",
        "检测到连续重复的工具调用，已中止运行。",
      );
    }

    const transcript = agent.state.messages.filter((message) => message.role !== "system");
    const lastAssistant = [...transcript]
      .reverse()
      .find((message): message is AssistantMessage => message.role === "assistant");
    if (
      lastAssistant &&
      (lastAssistant.stopReason === "error" || lastAssistant.stopReason === "aborted")
    ) {
      const raw = lastAssistant.errorMessage ?? "";
      const kind: AgentErrorKind = detectAiErrorKind({
        message: raw,
        name: lastAssistant.stopReason === "aborted" ? "AbortError" : undefined,
      });
      const message = raw || AI_ERROR_LABELS[kind];
      trace.emit({
        name: "model.call",
        runId,
        projectId: run.projectId,
        timestamp: now,
        durationMs: 0,
        status: "error",
        attributes: {
          model_provider: lastAssistant.provider,
          model_name: lastAssistant.model,
          error_kind: kind,
        },
      });
      return failRun(db, lease, runtime, now, kind, message);
    }

    const finalCheckpoint = buildCheckpoint(transcript, usage);
    try {
      fencedWrite(
        db,
        lease,
        (tx) => {
          updateRunStatusTx(
            tx,
            runId,
            "running",
            "done",
            {
              finishedAt: now,
              leaseOwner: null,
              leaseExpiresAt: null,
              model: runtime.modelName,
              checkpointJson: finalCheckpoint,
            },
            now,
          );
          tx.update(agentJobs)
            .set({ status: "done", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
            .where(eq(agentJobs.id, jobId))
            .run();
          appendRunEventTx(
            tx,
            runId,
            "run.completed",
            {
              steps: finalCheckpoint.step,
              completed_tool_calls: finalCheckpoint.completedToolCalls.length,
              usage: {
                input_tokens: usage.inputTokens,
                output_tokens: usage.outputTokens,
                cost_micros: usage.costMicros,
              },
              model: runtime.modelName,
            },
            now,
          );
        },
        now,
      );
    } catch (error) {
      if (error instanceof LeaseLostError) {
        return { kind: "lease_lost", runId, jobId };
      }
      throw error;
    }
    return { kind: "completed", runId, jobId };
  })();
}

function failRun(
  db: AgentDb,
  lease: AgentLease,
  runtime: ModelRuntime,
  now: Date,
  errorKind: AgentErrorKind,
  message: string,
): AgentOutcome {
  try {
    fencedWrite(
      db,
      lease,
      (tx) => {
        updateRunStatusTx(
          tx,
          lease.runId,
          "running",
          "failed",
          {
            errorKind,
            errorMessage: message,
            finishedAt: now,
            leaseOwner: null,
            leaseExpiresAt: null,
            model: runtime.modelName,
          },
          now,
        );
        tx.update(agentJobs)
          .set({ status: "done", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
          .where(eq(agentJobs.id, lease.jobId))
          .run();
        appendRunEventTx(tx, lease.runId, "run.failed", { error_kind: errorKind, message }, now);
      },
      now,
    );
    return { kind: "failed", runId: lease.runId, jobId: lease.jobId, errorKind, message };
  } catch (error) {
    if (error instanceof LeaseLostError) {
      return { kind: "lease_lost", runId: lease.runId, jobId: lease.jobId };
    }
    throw error;
  }
}
