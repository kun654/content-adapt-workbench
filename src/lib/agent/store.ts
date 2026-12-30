import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Message } from "@/lib/ai";
import { getDb } from "@/lib/db";
import { listActiveMcpTools, mcpToolName } from "@/lib/mcp";
import { buildMemoryPromptContext } from "@/lib/memory/prompt-injection";
import { resolveSkillsForRun } from "@/lib/skills";
import { agentJobs, agentRuns, approvals, toolCalls, usageLedger } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/service";
import { budgetViolationMessage, evaluateBudgets } from "@/lib/observability/budget";
import { modelToolCallIdOf } from "./approvals";
import { loadAgentConfig, type AgentEnvironment } from "./config";
import type { AgentDb } from "./db-tx";
import {
  appendRunEventTx,
  type AgentEventType,
  type AgentRunEventRecord,
} from "./events";
import { fencedWrite, LeaseLostError } from "./fencing";
import { buildPromptPlan } from "./prompt-plan";
import {
  canTransitionRunStatus,
  updateRunStatusTx,
  type AgentRunRow,
} from "./state";
import {
  createConversationRuntimeToolRegistry,
  createRuntimeToolRegistry,
  type ToolRegistry,
} from "./tools";
import type {
  AgentCheckpoint,
  AgentLease,
  AgentPermissionMode,
  AgentRunCreation,
  AgentUsage,
  StoredToolResult,
  ToolCallStatus,
  ToolRiskLevel,
} from "./types";
import { AGENT_PERMISSION_MODES } from "./types";

export type AgentJobRow = typeof agentJobs.$inferSelect;
export type AgentToolCallRow = typeof toolCalls.$inferSelect;

export class AgentRunCreationError extends Error {
  readonly code: "invalid_input" | "project_not_found" | "budget_exceeded";

  constructor(code: "invalid_input" | "project_not_found" | "budget_exceeded", message: string) {
    super(message);
    this.name = "AgentRunCreationError";
    this.code = code;
  }
}

const createRunSchema = z.object({
  projectId: z
    .union([z.string().trim().min(1), z.null()])
    .optional(),
  input: z
    .string({ error: "请输入要交给 Agent 的内容" })
    .trim()
    .min(1, { error: "请输入要交给 Agent 的内容" }),
  permissionMode: z.enum(AGENT_PERMISSION_MODES, { error: "权限模式不合法" }).optional(),
  skillIds: z.array(z.string().trim().min(1)).max(20).optional(),
  dataSourceIds: z.array(z.string().trim().min(1)).max(20).optional(),
});

export async function createAgentRun(
  rawInput: unknown,
  options: {
    env?: AgentEnvironment;
    db?: AgentDb;
    registry?: ToolRegistry;
    now?: () => Date;
  } = {},
): Promise<AgentRunCreation> {
  const config = loadAgentConfig(options.env);
  const parsed = createRunSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AgentRunCreationError(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "运行输入不合法。",
    );
  }
  if (parsed.data.input.length > config.maxInputChars) {
    throw new AgentRunCreationError(
      "invalid_input",
      `输入不能超过 ${config.maxInputChars} 个字。`,
    );
  }
  const requestedProjectId = parsed.data.projectId ?? null;
  const project = requestedProjectId
    ? await getProject(requestedProjectId)
    : null;
  if (requestedProjectId && !project) {
    throw new AgentRunCreationError("project_not_found", "内容项目不存在。");
  }

  const now = options.now?.() ?? new Date();
  const permissionMode: AgentPermissionMode = parsed.data.permissionMode ?? "ask";
  const db = options.db ?? (await getDb());
  const budget = evaluateBudgets(db, options.env ?? process.env, now);
  if (!budget.ok) {
    throw new AgentRunCreationError(
      "budget_exceeded",
      budgetViolationMessage(budget) ?? "已达到预算上限，无法创建新运行。",
    );
  }
  const selectedDataSourceIds = parsed.data.dataSourceIds;
  const onlyMcpToolNames =
    selectedDataSourceIds === undefined
      ? undefined
      : listActiveMcpTools(db)
          .filter((entry) => selectedDataSourceIds.includes(entry.sourceId))
          .map((entry) => mcpToolName(entry.sourceId, entry.toolName));
  const buildRuntimeRegistry = project
    ? createRuntimeToolRegistry
    : createConversationRuntimeToolRegistry;
  const runtimeRegistry = options.registry
    ? { registry: options.registry, mcpToolNames: [] as string[] }
    : await buildRuntimeRegistry({
        db,
        ...(onlyMcpToolNames === undefined ? {} : { onlyMcpToolNames }),
      });
  const registry = runtimeRegistry.registry;
  const resolvedSkills = resolveSkillsForRun(
    {
      db,
      ...(project ? { projectId: project.id } : {}),
      input: parsed.data.input,
    },
    { now, skillIds: parsed.data.skillIds },
  );
  const userMessage: Message = {
    role: "user",
    content: parsed.data.input,
    timestamp: now.getTime(),
  };
  const checkpoint: AgentCheckpoint = {
    version: 1,
    step: 0,
    messages: [userMessage],
    completedToolCalls: [],
    usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
  };
  const memoryContext = await buildMemoryPromptContext({
    ...(project ? { projectId: project.id } : {}),
    query: parsed.data.input,
    now,
    db,
  });
  const promptPlan = buildPromptPlan({
    project,
    tools: registry.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      riskLevel: tool.riskLevel,
      ...(tool.proposalOnly ? { proposalOnly: true } : {}),
    })),
    messages: [userMessage],
    now: now.getTime(),
    memoryContext: {
      preferencesText: memoryContext.preferencesText,
      preferencesRevision: memoryContext.preferences.revision,
      memoriesText: memoryContext.memoriesText,
      injectedMemories: memoryContext.injectedMemories,
    },
    skills: resolvedSkills,
    dataSourceTools: runtimeRegistry.mcpToolNames,
  });

  return db.transaction(
    (tx) => {
      const runId = randomUUID();
      const jobId = randomUUID();
      tx.insert(agentRuns)
        .values({
          id: runId,
          projectId: project?.id ?? null,
          input: parsed.data.input,
          strategy: "grounded_agent_loop",
          permissionMode,
          status: "queued",
          promptPlanJson: promptPlan,
          checkpointJson: checkpoint,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(agentJobs)
        .values({
          id: jobId,
          runId,
          status: "queued",
          attempts: 0,
          availableAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      appendRunEventTx(
        tx,
        runId,
        "run.queued",
        {
          project_id: project?.id ?? null,
          strategy: "grounded_agent_loop",
          permission_mode: permissionMode,
        },
        now,
      );
      appendRunEventTx(tx, runId, "message.user", { content: parsed.data.input }, now);
      return { runId, jobId, status: "queued" as const };
    },
    { behavior: "immediate" },
  );
}

export function getAgentRunSync(db: AgentDb, runId: string): AgentRunRow | null {
  return db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get() ?? null;
}

export async function getAgentRun(runId: string, db?: AgentDb): Promise<AgentRunRow | null> {
  const target = db ?? (await getDb());
  return getAgentRunSync(target, runId);
}

export function recoverExpiredRuns(
  db: AgentDb,
  options: { now?: Date } = {},
): { requeued: number; uncertain: number } {
  const now = options.now ?? new Date();
  return db.transaction(
    (tx) => {
      let requeued = 0;
      let uncertain = 0;
      const expiredJobs = tx
        .select()
        .from(agentJobs)
        .where(and(eq(agentJobs.status, "running"), lte(agentJobs.leaseExpiresAt, now)))
        .all();
      for (const job of expiredJobs) {
        const run = tx.select().from(agentRuns).where(eq(agentRuns.id, job.runId)).get();
        if (!run) {
          continue;
        }
        const jobGuard = and(
          eq(agentJobs.id, job.id),
          eq(agentJobs.status, "running"),
          eq(agentJobs.attempts, job.attempts),
          job.leaseOwner
            ? eq(agentJobs.leaseOwner, job.leaseOwner)
            : sql`${agentJobs.leaseOwner} IS NULL`,
          lte(agentJobs.leaseExpiresAt, now),
        );
        const dispatching = tx
          .select()
          .from(toolCalls)
          .where(and(eq(toolCalls.runId, run.id), eq(toolCalls.status, "dispatching")))
          .all();
        const dispatchingApprovals = tx
          .select()
          .from(approvals)
          .where(and(eq(approvals.runId, run.id), eq(approvals.status, "dispatching")))
          .all();
        if (dispatching.length > 0 || dispatchingApprovals.length > 0) {
          if (!canTransitionRunStatus(run.status, "failed")) {
            continue;
          }
          const jobUpdated = tx
            .update(agentJobs)
            .set({ status: "done", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
            .where(jobGuard)
            .run();
          if (jobUpdated.changes !== 1) {
            continue;
          }
          const handledApprovalIds = new Set<string>();
          for (const call of dispatching) {
            tx.update(toolCalls)
              .set({
                status: "uncertain",
                errorMessage: "结果不确定，请人工核对。",
                finishedAt: now,
                updatedAt: now,
              })
              .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "dispatching")))
              .run();
            const approval = tx
              .select()
              .from(approvals)
              .where(eq(approvals.toolCallId, call.id))
              .get();
            let payload: Record<string, unknown> = {
              tool_call_id: call.id,
              model_tool_call_id: modelToolCallIdOf(run.id, call.idempotencyKey),
              tool_name: call.toolName,
              message: "结果不确定，请人工核对。",
            };
            if (approval && approval.status === "dispatching") {
              const updatedApproval = tx
                .update(approvals)
                .set({ status: "uncertain", uncertainAt: now, updatedAt: now })
                .where(and(eq(approvals.id, approval.id), eq(approvals.status, "dispatching")))
                .run();
              if (updatedApproval.changes === 1) {
                handledApprovalIds.add(approval.id);
                payload = {
                  approval_id: approval.id,
                  ...payload,
                  risk_level: approval.riskLevel,
                };
              }
            }
            appendRunEventTx(tx, run.id, "approval.uncertain", payload, now);
          }
          for (const approval of dispatchingApprovals) {
            if (handledApprovalIds.has(approval.id)) continue;
            const updatedApproval = tx
              .update(approvals)
              .set({ status: "uncertain", uncertainAt: now, updatedAt: now })
              .where(and(eq(approvals.id, approval.id), eq(approvals.status, "dispatching")))
              .run();
            if (updatedApproval.changes !== 1) continue;
            const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
            if (call && call.status === "dispatching") {
              tx.update(toolCalls)
                .set({
                  status: "uncertain",
                  errorMessage: "结果不确定，请人工核对。",
                  finishedAt: now,
                  updatedAt: now,
                })
                .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "dispatching")))
                .run();
            }
            appendRunEventTx(
              tx,
              run.id,
              "approval.uncertain",
              {
                approval_id: approval.id,
                tool_call_id: approval.toolCallId,
                model_tool_call_id: call ? modelToolCallIdOf(run.id, call.idempotencyKey) : null,
                tool_name: approval.toolName,
                risk_level: approval.riskLevel,
                message: "结果不确定，请人工核对。",
              },
              now,
            );
          }
          updateRunStatusTx(
            tx,
            run.id,
            run.status,
            "failed",
            {
              errorKind: "uncertain",
              errorMessage: "结果不确定，请人工核对。",
              finishedAt: now,
              leaseOwner: null,
              leaseExpiresAt: null,
            },
            now,
          );
          appendRunEventTx(
            tx,
            run.id,
            "run.failed",
            { error_kind: "uncertain", message: "结果不确定，请人工核对。" },
            now,
          );
          uncertain += 1;
        } else {
          if (!canTransitionRunStatus(run.status, "queued")) {
            continue;
          }
          const jobUpdated = tx
            .update(agentJobs)
            .set({ status: "queued", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
            .where(jobGuard)
            .run();
          if (jobUpdated.changes !== 1) {
            continue;
          }
          updateRunStatusTx(
            tx,
            run.id,
            run.status,
            "queued",
            { leaseOwner: null, leaseExpiresAt: null },
            now,
          );
          appendRunEventTx(
            tx,
            run.id,
            "run.requeued",
            {
              reason: "lease_expired",
              previous_lease_owner: job.leaseOwner,
              previous_attempts: job.attempts,
              checkpoint_step: run.checkpointJson?.step ?? 0,
            },
            now,
          );
          requeued += 1;
        }
      }
      return { requeued, uncertain };
    },
    { behavior: "immediate" },
  );
}

export function claimNextJob(
  db: AgentDb,
  options: { owner: string; leaseMs: number; now?: Date },
): { lease: AgentLease; run: AgentRunRow; job: AgentJobRow } | null {
  const now = options.now ?? new Date();
  return db.transaction(
    (tx) => {
      const job = tx
        .select()
        .from(agentJobs)
        .where(and(eq(agentJobs.status, "queued"), lte(agentJobs.availableAt, now)))
        .orderBy(asc(agentJobs.availableAt), asc(agentJobs.createdAt))
        .limit(1)
        .get();
      if (!job) {
        return null;
      }
      const run = tx.select().from(agentRuns).where(eq(agentRuns.id, job.runId)).get();
      if (!run || (run.status !== "queued" && run.status !== "running")) {
        return null;
      }
      const attempts = job.attempts + 1;
      const leaseExpiresAt = new Date(now.getTime() + options.leaseMs);
      const updatedJob = tx
        .update(agentJobs)
        .set({
          status: "running",
          leaseOwner: options.owner,
          leaseExpiresAt,
          attempts,
          updatedAt: now,
        })
        .where(
          and(
            eq(agentJobs.id, job.id),
            eq(agentJobs.status, "queued"),
            eq(agentJobs.attempts, job.attempts),
          ),
        )
        .returning()
        .get();
      if (!updatedJob) {
        throw new Error("任务认领冲突。");
      }
      let updatedRun: AgentRunRow;
      if (run.status === "running") {
        const resumedRun = tx
          .update(agentRuns)
          .set({
            leaseOwner: options.owner,
            leaseExpiresAt,
            startedAt: run.startedAt ?? now,
            errorKind: null,
            errorMessage: null,
            updatedAt: now,
          })
          .where(and(eq(agentRuns.id, run.id), eq(agentRuns.status, "running")))
          .returning()
          .get();
        if (!resumedRun) {
          throw new Error("任务认领冲突。");
        }
        updatedRun = resumedRun;
      } else {
        updatedRun = updateRunStatusTx(
          tx,
          run.id,
          run.status,
          "running",
          {
            leaseOwner: options.owner,
            leaseExpiresAt,
            startedAt: run.startedAt ?? now,
            errorKind: null,
            errorMessage: null,
          },
          now,
        );
      }
      const lease: AgentLease = {
        jobId: updatedJob.id,
        runId: updatedRun.id,
        owner: options.owner,
        attempts,
      };
      const checkpoint = updatedRun.checkpointJson ?? null;
      const isResume =
        attempts > 1 ||
        (checkpoint?.step ?? 0) > 0 ||
        (checkpoint?.completedToolCalls.length ?? 0) > 0;
      if (isResume) {
        appendRunEventTx(
          tx,
          updatedRun.id,
          "run.resumed",
          {
            from_step: checkpoint?.step ?? 0,
            skipped_completed_tool_calls: checkpoint?.completedToolCalls.length ?? 0,
            lease_owner: options.owner,
            attempts,
          },
          now,
        );
      } else {
        appendRunEventTx(
          tx,
          updatedRun.id,
          "run.started",
          { lease_owner: options.owner, attempts },
          now,
        );
      }
      return { lease, run: updatedRun, job: updatedJob };
    },
    { behavior: "immediate" },
  );
}

export function appendEventFenced(
  db: AgentDb,
  lease: AgentLease,
  type: AgentEventType,
  payload: Record<string, unknown>,
  now: Date = new Date(),
): AgentRunEventRecord {
  return fencedWrite(db, lease, (tx) => appendRunEventTx(tx, lease.runId, type, payload, now), now);
}

export function saveCheckpointFenced(
  db: AgentDb,
  lease: AgentLease,
  checkpoint: AgentCheckpoint,
  now: Date = new Date(),
): void {
  fencedWrite(
    db,
    lease,
    (tx) => {
      const result = tx
        .update(agentRuns)
        .set({ checkpointJson: checkpoint, updatedAt: now })
        .where(eq(agentRuns.id, lease.runId))
        .run();
      if (result.changes !== 1) {
        throw new LeaseLostError();
      }
    },
    now,
  );
}

export function recordUsageFenced(
  db: AgentDb,
  lease: AgentLease,
  usage: {
    provider: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    /** 微美元；未定价时必须为 null（不得以 0 代替）。 */
    costMicros: number | null;
    costStatus?: "priced" | "unpriced";
    admissionWaitMs?: number;
    providerLatencyMs?: number;
  },
  now: Date = new Date(),
): AgentUsage {
  const costStatus = usage.costStatus ?? (usage.costMicros === null ? "unpriced" : "priced");
  const pricedCostMicros = costStatus === "priced" ? (usage.costMicros ?? 0) : null;
  const pricedDelta = costStatus === "priced" ? (usage.costMicros ?? 0) : 0;
  const admissionWaitMs = Math.max(0, Math.round(usage.admissionWaitMs ?? 0));
  const providerLatencyMs = Math.max(0, Math.round(usage.providerLatencyMs ?? 0));
  return fencedWrite(
    db,
    lease,
    (tx) => {
      tx.insert(usageLedger)
        .values({
          id: randomUUID(),
          runId: lease.runId,
          provider: usage.provider,
          model: usage.model,
          promptTokens: usage.promptTokens,
          completionTokens: usage.completionTokens,
          costMicros: pricedCostMicros,
          costStatus,
          admissionWaitMs,
          providerLatencyMs,
          createdAt: now,
        })
        .run();
      const updated = tx
        .update(agentRuns)
        .set({
          inputTokens: sql`${agentRuns.inputTokens} + ${usage.promptTokens}`,
          outputTokens: sql`${agentRuns.outputTokens} + ${usage.completionTokens}`,
          costMicros: sql`${agentRuns.costMicros} + ${pricedDelta}`,
          updatedAt: now,
        })
        .where(eq(agentRuns.id, lease.runId))
        .returning({
          inputTokens: agentRuns.inputTokens,
          outputTokens: agentRuns.outputTokens,
          costMicros: agentRuns.costMicros,
        })
        .get();
      if (!updated) {
        throw new LeaseLostError();
      }
      appendRunEventTx(
        tx,
        lease.runId,
        "usage.recorded",
        {
          provider: usage.provider,
          model: usage.model,
          prompt_tokens: usage.promptTokens,
          completion_tokens: usage.completionTokens,
          cost_micros: pricedCostMicros,
          cost_status: costStatus,
          admission_wait_ms: admissionWaitMs,
          provider_latency_ms: providerLatencyMs,
        },
        now,
      );
      return {
        inputTokens: updated.inputTokens,
        outputTokens: updated.outputTokens,
        costMicros: updated.costMicros,
      };
    },
    now,
  );
}

export function toolCallIdempotencyKey(runId: string, toolCallId: string): string {
  return `${runId}:${toolCallId}`;
}

export function createToolCallPendingFenced(
  db: AgentDb,
  lease: AgentLease,
  input: {
    toolCallId: string;
    toolName: string;
    riskLevel: ToolRiskLevel;
    arguments: unknown;
  },
  now: Date = new Date(),
): boolean {
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const idempotencyKey = toolCallIdempotencyKey(lease.runId, input.toolCallId);
      const argsRecord =
        typeof input.arguments === "object" &&
        input.arguments !== null &&
        !Array.isArray(input.arguments)
          ? (input.arguments as Record<string, unknown>)
          : { value: input.arguments };
      const inserted = tx
        .insert(toolCalls)
        .values({
          id: randomUUID(),
          runId: lease.runId,
          toolName: input.toolName,
          riskLevel: input.riskLevel,
          argumentsJson: argsRecord,
          status: "pending",
          idempotencyKey,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: toolCalls.id })
        .get();
      if (!inserted) {
        return false;
      }
      appendRunEventTx(
        tx,
        lease.runId,
        "tool.started",
        {
          tool_call_id: input.toolCallId,
          tool_name: input.toolName,
          arguments: argsRecord,
        },
        now,
      );
      return true;
    },
    now,
  );
}

export type DispatchDecision =
  | { state: "dispatching" }
  | { state: "replay"; result: StoredToolResult }
  | { state: "blocked"; status: ToolCallStatus }
  | { state: "missing" };

export function markToolCallDispatchingFenced(
  db: AgentDb,
  lease: AgentLease,
  toolCallId: string,
  now: Date = new Date(),
  validatedArgs?: unknown,
): DispatchDecision {
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const idempotencyKey = toolCallIdempotencyKey(lease.runId, toolCallId);
      const call = tx
        .select()
        .from(toolCalls)
        .where(eq(toolCalls.idempotencyKey, idempotencyKey))
        .get();
      if (!call) {
        return { state: "missing" as const };
      }
      if (call.status === "completed" || call.status === "failed") {
        if (call.resultJson) {
          return { state: "replay" as const, result: call.resultJson };
        }
        return { state: "blocked" as const, status: call.status };
      }
      if (call.status !== "pending") {
        return { state: "blocked" as const, status: call.status };
      }
      const validatedArgsRecord =
        typeof validatedArgs === "object" &&
        validatedArgs !== null &&
        !Array.isArray(validatedArgs)
          ? (validatedArgs as Record<string, unknown>)
          : null;
      const updated = tx
        .update(toolCalls)
        .set({
          status: "dispatching",
          ...(validatedArgsRecord ? { argumentsJson: validatedArgsRecord } : {}),
          startedAt: call.startedAt ?? now,
          updatedAt: now,
        })
        .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "pending")))
        .returning({ id: toolCalls.id })
        .get();
      if (!updated) {
        return { state: "blocked" as const, status: call.status };
      }
      return { state: "dispatching" as const };
    },
    now,
  );
}

function isErrorResult(result: StoredToolResult): boolean {
  return result.isError === true;
}

function firstResultText(result: StoredToolResult): string | null {
  const text = result.content
    .map((block) => block.text)
    .filter(Boolean)
    .join(" ");
  return text.length > 0 ? text : null;
}

export function finishToolCallFenced(
  db: AgentDb,
  lease: AgentLease,
  toolCallId: string,
  result: StoredToolResult,
  now: Date = new Date(),
): boolean {
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const idempotencyKey = toolCallIdempotencyKey(lease.runId, toolCallId);
      const call = tx
        .select()
        .from(toolCalls)
        .where(eq(toolCalls.idempotencyKey, idempotencyKey))
        .get();
      if (!call) {
        return false;
      }
      if (call.status !== "pending" && call.status !== "dispatching") {
        return false;
      }
      const isError = isErrorResult(result);
      const nextStatus: ToolCallStatus = isError ? "failed" : "completed";
      const updated = tx
        .update(toolCalls)
        .set({
          status: nextStatus,
          resultJson: result,
          errorMessage: isError ? firstResultText(result) : null,
          startedAt: call.startedAt ?? now,
          finishedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(toolCalls.id, call.id),
            inArray(toolCalls.status, ["pending", "dispatching"]),
          ),
        )
        .returning({ id: toolCalls.id, toolName: toolCalls.toolName })
        .get();
      if (!updated) {
        return false;
      }
      const errorMessage = isError ? firstResultText(result) : null;
      appendRunEventTx(
        tx,
        lease.runId,
        "tool.completed",
        {
          tool_call_id: toolCallId,
          tool_name: updated.toolName,
          is_error: isError,
          error_message: errorMessage,
        },
        now,
      );
      return true;
    },
    now,
  );
}
