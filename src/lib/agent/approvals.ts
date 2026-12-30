import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Message } from "@/lib/ai";
import {
  agentJobs,
  agentRuns,
  approvals,
  toolCalls,
} from "@/lib/db/schema";
import { normalizeArgumentsRecord } from "./canonical";
import type { AgentDb, AgentTx } from "./db-tx";
import { appendRunEventTx } from "./events";
import { fencedWrite, LeaseLostError } from "./fencing";
import { updateRunStatusTx } from "./state";
import { toolErrorResult } from "./tools/registry";
import type {
  AgentCheckpoint,
  AgentLease,
  ApprovalStatus,
  StoredToolResult,
  ToolRiskLevel,
} from "./types";

export const APPROVAL_TTL_MS = 24 * 60 * 60 * 1000;
export const APPROVAL_UNCERTAIN_MESSAGE = "结果不确定，请人工核对。";

export type AgentApprovalRow = typeof approvals.$inferSelect;

export class ApprovalActionError extends Error {
  readonly code: "not_found" | "conflict";

  constructor(code: "not_found" | "conflict", message: string) {
    super(message);
    this.name = "ApprovalActionError";
    this.code = code;
  }
}

export type ApprovalView = {
  id: string;
  runId: string;
  toolCallId: string;
  modelToolCallId: string;
  toolName: string;
  riskLevel: ToolRiskLevel;
  status: ApprovalStatus;
  arguments: Record<string, unknown>;
  definitionFingerprint: string;
  expiresAt: Date;
  reason: string | null;
  decidedAt: Date | null;
  dispatchedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  uncertainAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  message: string | null;
};

export type RunStatusView = {
  id: string;
  projectId: string | null;
  status: string;
  permissionMode: string;
  errorKind: string | null;
  errorMessage: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  approvals: ApprovalView[];
};

export function modelToolCallIdOf(runId: string, idempotencyKey: string): string {
  const prefix = `${runId}:`;
  return idempotencyKey.startsWith(prefix) ? idempotencyKey.slice(prefix.length) : idempotencyKey;
}

function effectiveApprovalStatus(row: AgentApprovalRow, now: Date): ApprovalStatus {
  if (row.status === "pending" && row.expiresAt.getTime() <= now.getTime()) {
    return "expired";
  }
  return row.status;
}

function approvalMessage(row: AgentApprovalRow, status: ApprovalStatus): string | null {
  if (status === "uncertain") return APPROVAL_UNCERTAIN_MESSAGE;
  if (status === "rejected") return row.reason ? `用户拒绝：${row.reason}` : "用户拒绝。";
  if (status === "expired") return "审批已过期。";
  if (status === "cancelled") return row.reason ? `审批已取消：${row.reason}` : "审批已取消。";
  return null;
}

function toApprovalView(
  row: AgentApprovalRow,
  idempotencyKey: string,
  now: Date,
): ApprovalView {
  const status = effectiveApprovalStatus(row, now);
  return {
    id: row.id,
    runId: row.runId,
    toolCallId: row.toolCallId,
    modelToolCallId: modelToolCallIdOf(row.runId, idempotencyKey),
    toolName: row.toolName,
    riskLevel: row.riskLevel,
    status,
    arguments: row.argumentsJson,
    definitionFingerprint: row.definitionFingerprint,
    expiresAt: row.expiresAt,
    reason: row.reason,
    decidedAt: row.decidedAt,
    dispatchedAt: row.dispatchedAt,
    completedAt: row.completedAt,
    cancelledAt: row.cancelledAt,
    uncertainAt: row.uncertainAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    message: approvalMessage(row, status),
  };
}

export function requestApprovalFenced(
  db: AgentDb,
  lease: AgentLease,
  input: {
    modelToolCallId: string;
    toolName: string;
    riskLevel: ToolRiskLevel;
    validatedArgs: unknown;
    definitionFingerprint: string;
    checkpoint: AgentCheckpoint;
    expiresAt?: Date;
    now?: Date;
  },
): AgentApprovalRow {
  const now = input.now ?? new Date();
  const expiresAt = input.expiresAt ?? new Date(now.getTime() + APPROVAL_TTL_MS);
  const normalizedArgs = normalizeArgumentsRecord(input.validatedArgs);
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const idempotencyKey = `${lease.runId}:${input.modelToolCallId}`;
      const call = tx
        .select()
        .from(toolCalls)
        .where(eq(toolCalls.idempotencyKey, idempotencyKey))
        .get();
      if (!call) {
        throw new Error("缺少工具调用记录，无法发起审批。");
      }
      const existing = tx
        .select()
        .from(approvals)
        .where(eq(approvals.toolCallId, call.id))
        .get();
      if (existing) {
        return existing;
      }
      if (call.status !== "pending") {
        throw new Error("工具调用状态不允许发起审批。");
      }
      tx.update(toolCalls)
        .set({
          argumentsJson: normalizedArgs,
          riskLevel: input.riskLevel,
          updatedAt: now,
        })
        .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "pending")))
        .run();
      const row = tx
        .insert(approvals)
        .values({
          id: randomUUID(),
          runId: lease.runId,
          toolCallId: call.id,
          toolName: input.toolName,
          riskLevel: input.riskLevel,
          argumentsJson: normalizedArgs,
          definitionFingerprint: input.definitionFingerprint,
          status: "pending",
          expiresAt,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();
      updateRunStatusTx(
        tx,
        lease.runId,
        "running",
        "waiting_approval",
        {
          leaseOwner: null,
          leaseExpiresAt: null,
          checkpointJson: input.checkpoint,
        },
        now,
      );
      const jobUpdated = tx
        .update(agentJobs)
        .set({
          status: "waiting",
          leaseOwner: null,
          leaseExpiresAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(agentJobs.id, lease.jobId),
            eq(agentJobs.status, "running"),
            eq(agentJobs.leaseOwner, lease.owner),
            eq(agentJobs.attempts, lease.attempts),
          ),
        )
        .run();
      if (jobUpdated.changes !== 1) {
        throw new LeaseLostError();
      }
      appendRunEventTx(
        tx,
        lease.runId,
        "approval.requested",
        {
          approval_id: row.id,
          tool_call_id: call.id,
          model_tool_call_id: input.modelToolCallId,
          tool_name: row.toolName,
          risk_level: row.riskLevel,
          arguments: normalizedArgs,
          definition_fingerprint: row.definitionFingerprint,
          expires_at: expiresAt.toISOString(),
        },
        now,
      );
      return row;
    },
    now,
  );
}

export function getRunStatusView(
  db: AgentDb,
  runId: string,
  now: Date = new Date(),
): RunStatusView | null {
  const run = db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
  if (!run) return null;
  const rows = db
    .select({ approval: approvals, idempotencyKey: toolCalls.idempotencyKey })
    .from(approvals)
    .innerJoin(toolCalls, eq(approvals.toolCallId, toolCalls.id))
    .where(eq(approvals.runId, runId))
    .orderBy(asc(approvals.createdAt), asc(approvals.id))
    .all();
  return {
    id: run.id,
    projectId: run.projectId,
    status: run.status,
    permissionMode: run.permissionMode,
    errorKind: run.errorKind,
    errorMessage: run.errorMessage,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    approvals: rows.map((row) => toApprovalView(row.approval, row.idempotencyKey, now)),
  };
}

export function listApprovalsForRun(
  db: AgentDb,
  runId: string,
  now: Date = new Date(),
): ApprovalView[] {
  return getRunStatusView(db, runId, now)?.approvals ?? [];
}

function expireApprovalTx(
  tx: AgentTx,
  approval: AgentApprovalRow,
  runId: string,
  now: Date,
): boolean {
  const expired = tx
    .update(approvals)
    .set({ status: "expired", updatedAt: now })
    .where(and(eq(approvals.id, approval.id), eq(approvals.status, "pending")))
    .returning({ id: approvals.id })
    .get();
  if (!expired) return false;
  const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
  if (call && call.status === "pending") {
    tx.update(toolCalls)
      .set({
        status: "failed",
        errorMessage: "审批已过期，工具未执行。",
        finishedAt: now,
        updatedAt: now,
      })
      .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "pending")))
      .run();
  }
  const run = tx.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
  if (run && run.status === "waiting_approval") {
    updateRunStatusTx(
      tx,
      runId,
      "waiting_approval",
      "failed",
      {
        errorKind: "cancelled",
        errorMessage: "审批已过期，运行已结束。",
        finishedAt: now,
        leaseOwner: null,
        leaseExpiresAt: null,
      },
      now,
    );
  }
  tx.update(agentJobs)
    .set({ status: "done", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
    .where(eq(agentJobs.runId, runId))
    .run();
  appendRunEventTx(
    tx,
    runId,
    "approval.expired",
    {
      approval_id: approval.id,
      tool_call_id: approval.toolCallId,
      model_tool_call_id: call ? modelToolCallIdOf(runId, call.idempotencyKey) : null,
      tool_name: approval.toolName,
      risk_level: approval.riskLevel,
    },
    now,
  );
  appendRunEventTx(
    tx,
    runId,
    "run.failed",
    { error_kind: "cancelled", message: "审批已过期，运行已结束。" },
    now,
  );
  return true;
}

function loadApprovalTx(tx: AgentTx, approvalId: string, runId: string): AgentApprovalRow {
  const approval = tx
    .select()
    .from(approvals)
    .where(and(eq(approvals.id, approvalId), eq(approvals.runId, runId)))
    .get();
  if (!approval) {
    throw new ApprovalActionError("not_found", "审批不存在。");
  }
  return approval;
}

function checkPendingConflict(approval: AgentApprovalRow): void {
  if (approval.status !== "pending") {
    throw new ApprovalActionError(
      "conflict",
      `审批当前状态为 ${approval.status}，无法再次处理。`,
    );
  }
}

export function approveApproval(
  db: AgentDb,
  input: { runId: string; approvalId: string; now?: Date },
): RunStatusView {
  const now = input.now ?? new Date();
  const outcome = db.transaction(
    (tx): { error?: ApprovalActionError } => {
      const approval = loadApprovalTx(tx, input.approvalId, input.runId);
      checkPendingConflict(approval);
      if (approval.expiresAt.getTime() <= now.getTime()) {
        const run = tx.select().from(agentRuns).where(eq(agentRuns.id, input.runId)).get();
        if (run?.status === "waiting_approval") {
          expireApprovalTx(tx, approval, input.runId, now);
          return { error: new ApprovalActionError("conflict", "审批已过期，无法批准。") };
        }
        throw new ApprovalActionError("conflict", "运行状态不允许批准该审批。");
      }
      const run = tx.select().from(agentRuns).where(eq(agentRuns.id, input.runId)).get();
      if (!run || run.status !== "waiting_approval") {
        throw new ApprovalActionError("conflict", "运行不在等待审批状态。");
      }
      const updated = tx
        .update(approvals)
        .set({ status: "approved", decidedAt: now, updatedAt: now })
        .where(and(eq(approvals.id, approval.id), eq(approvals.status, "pending")))
        .returning({ id: approvals.id })
        .get();
      if (!updated) {
        throw new ApprovalActionError("conflict", "审批状态已变化。");
      }
      updateRunStatusTx(
        tx,
        input.runId,
        "waiting_approval",
        "running",
        { leaseOwner: null, leaseExpiresAt: null },
        now,
      );
      const jobUpdated = tx
        .update(agentJobs)
        .set({ status: "queued", availableAt: now, leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
        .where(and(eq(agentJobs.runId, input.runId), eq(agentJobs.status, "waiting")))
        .run();
      if (jobUpdated.changes !== 1) {
        throw new ApprovalActionError("conflict", "任务状态不允许批准该审批。");
      }
      const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
      appendRunEventTx(
        tx,
        input.runId,
        "approval.approved",
        {
          approval_id: approval.id,
          tool_call_id: approval.toolCallId,
          model_tool_call_id: call ? modelToolCallIdOf(input.runId, call.idempotencyKey) : null,
          tool_name: approval.toolName,
          risk_level: approval.riskLevel,
        },
        now,
      );
      return {};
    },
    { behavior: "immediate" },
  );
  if (outcome.error) {
    throw outcome.error;
  }
  const view = getRunStatusView(db, input.runId, now);
  if (!view) {
    throw new ApprovalActionError("not_found", "运行不存在。");
  }
  return view;
}

export function rejectApproval(
  db: AgentDb,
  input: { runId: string; approvalId: string; reason?: string; now?: Date },
): RunStatusView {
  const now = input.now ?? new Date();
  const reason = input.reason?.trim() || null;
  const outcome = db.transaction(
    (tx): { error?: ApprovalActionError } => {
      const approval = loadApprovalTx(tx, input.approvalId, input.runId);
      checkPendingConflict(approval);
      if (approval.expiresAt.getTime() <= now.getTime()) {
        const run = tx.select().from(agentRuns).where(eq(agentRuns.id, input.runId)).get();
        if (run?.status === "waiting_approval") {
          expireApprovalTx(tx, approval, input.runId, now);
          return { error: new ApprovalActionError("conflict", "审批已过期，无法拒绝。") };
        }
        throw new ApprovalActionError("conflict", "运行状态不允许拒绝该审批。");
      }
      const run = tx.select().from(agentRuns).where(eq(agentRuns.id, input.runId)).get();
      if (!run || run.status !== "waiting_approval") {
        throw new ApprovalActionError("conflict", "运行不在等待审批状态。");
      }
      const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
      if (!call || call.status !== "pending") {
        throw new ApprovalActionError("conflict", "工具调用状态不允许拒绝。");
      }
      const rejectionText = reason ? `用户拒绝，原因/备注：${reason}` : "用户拒绝。";
      const rejectionResult = toolErrorResult("user_rejected", rejectionText);
      const updated = tx
        .update(approvals)
        .set({
          status: "rejected",
          decidedAt: now,
          reason,
          updatedAt: now,
        })
        .where(and(eq(approvals.id, approval.id), eq(approvals.status, "pending")))
        .returning({ id: approvals.id })
        .get();
      if (!updated) {
        throw new ApprovalActionError("conflict", "审批状态已变化。");
      }
      const callUpdated = tx
        .update(toolCalls)
        .set({
          status: "rejected",
          resultJson: rejectionResult,
          errorMessage: rejectionText,
          finishedAt: now,
          updatedAt: now,
        })
        .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "pending")))
        .run();
      if (callUpdated.changes !== 1) {
        throw new ApprovalActionError("conflict", "工具调用状态已变化。");
      }
      const modelToolCallId = modelToolCallIdOf(input.runId, call.idempotencyKey);
      const checkpoint = run.checkpointJson;
      if (!checkpoint) {
        throw new ApprovalActionError("conflict", "运行缺少检查点，无法回传拒绝结果。");
      }
      const toolResultMessage = {
        role: "toolResult",
        toolCallId: modelToolCallId,
        toolName: approval.toolName,
        content: rejectionResult.content,
        details: rejectionResult.details,
        isError: true,
        timestamp: now.getTime(),
      } as Message;
      const messages = checkpoint.messages.filter(
        (message) =>
          !(message.role === "toolResult" && message.toolCallId === modelToolCallId),
      );
      messages.push(toolResultMessage);
      const completedToolCalls = checkpoint.completedToolCalls.includes(modelToolCallId)
        ? checkpoint.completedToolCalls
        : [...checkpoint.completedToolCalls, modelToolCallId];
      const updatedCheckpoint: AgentCheckpoint = {
        ...checkpoint,
        messages,
        completedToolCalls,
      };
      updateRunStatusTx(
        tx,
        input.runId,
        "waiting_approval",
        "running",
        {
          leaseOwner: null,
          leaseExpiresAt: null,
          checkpointJson: updatedCheckpoint,
        },
        now,
      );
      const jobUpdated = tx
        .update(agentJobs)
        .set({ status: "queued", availableAt: now, leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
        .where(and(eq(agentJobs.runId, input.runId), eq(agentJobs.status, "waiting")))
        .run();
      if (jobUpdated.changes !== 1) {
        throw new ApprovalActionError("conflict", "任务状态不允许拒绝该审批。");
      }
      appendRunEventTx(
        tx,
        input.runId,
        "approval.rejected",
        {
          approval_id: approval.id,
          tool_call_id: approval.toolCallId,
          model_tool_call_id: modelToolCallId,
          tool_name: approval.toolName,
          risk_level: approval.riskLevel,
          reason,
        },
        now,
      );
      appendRunEventTx(
        tx,
        input.runId,
        "tool.completed",
        {
          tool_call_id: modelToolCallId,
          tool_name: approval.toolName,
          is_error: true,
          rejected: true,
          approval_id: approval.id,
          error_message: rejectionText,
        },
        now,
      );
      return {};
    },
    { behavior: "immediate" },
  );
  if (outcome.error) {
    throw outcome.error;
  }
  const view = getRunStatusView(db, input.runId, now);
  if (!view) {
    throw new ApprovalActionError("not_found", "运行不存在。");
  }
  return view;
}

export function cancelRun(
  db: AgentDb,
  input: { runId: string; now?: Date },
): RunStatusView {
  const now = input.now ?? new Date();
  db.transaction(
    (tx) => {
      const run = tx.select().from(agentRuns).where(eq(agentRuns.id, input.runId)).get();
      if (!run) {
        throw new ApprovalActionError("not_found", "运行不存在。");
      }
      const rows = tx
        .select({ approval: approvals, call: toolCalls })
        .from(approvals)
        .innerJoin(toolCalls, eq(approvals.toolCallId, toolCalls.id))
        .where(eq(approvals.runId, input.runId))
        .all();
      if (rows.some((row) => row.approval.status === "dispatching")) {
        throw new ApprovalActionError("conflict", "工具调用已派发，无法取消运行。");
      }
      if (run.status !== "queued" && run.status !== "waiting_approval" && run.status !== "running" && run.status !== "paused") {
        throw new ApprovalActionError("conflict", "当前运行状态无法取消。");
      }
      let expiredHandled = false;
      for (const row of rows) {
        if (row.approval.status === "pending" && row.approval.expiresAt.getTime() <= now.getTime()) {
          if (expireApprovalTx(tx, row.approval, input.runId, now)) {
            expiredHandled = true;
          }
          continue;
        }
        if (row.approval.status !== "pending" && row.approval.status !== "approved") {
          continue;
        }
        const updated = tx
          .update(approvals)
          .set({
            status: "cancelled",
            cancelledAt: now,
            reason: "运行已取消。",
            updatedAt: now,
          })
          .where(
            and(
              eq(approvals.id, row.approval.id),
              inArray(approvals.status, ["pending", "approved"]),
            ),
          )
          .returning({ id: approvals.id })
          .get();
        if (!updated) continue;
        if (row.call.status === "pending") {
          tx.update(toolCalls)
            .set({
              status: "failed",
              errorMessage: "运行已取消，工具未执行。",
              finishedAt: now,
              updatedAt: now,
            })
            .where(and(eq(toolCalls.id, row.call.id), eq(toolCalls.status, "pending")))
            .run();
        }
        appendRunEventTx(
          tx,
          input.runId,
          "approval.cancelled",
          {
            approval_id: row.approval.id,
            tool_call_id: row.approval.toolCallId,
            model_tool_call_id: modelToolCallIdOf(input.runId, row.call.idempotencyKey),
            tool_name: row.approval.toolName,
            risk_level: row.approval.riskLevel,
            reason: "运行已取消。",
          },
          now,
        );
      }
      if (expiredHandled) {
        return;
      }
      updateRunStatusTx(
        tx,
        input.runId,
        run.status,
        "failed",
        {
          errorKind: "cancelled",
          errorMessage: "用户已取消运行。",
          finishedAt: now,
          leaseOwner: null,
          leaseExpiresAt: null,
        },
        now,
      );
      tx.update(agentJobs)
        .set({ status: "done", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
        .where(eq(agentJobs.runId, input.runId))
        .run();
      appendRunEventTx(
        tx,
        input.runId,
        "run.failed",
        { error_kind: "cancelled", message: "用户已取消运行。" },
        now,
      );
    },
    { behavior: "immediate" },
  );
  const view = getRunStatusView(db, input.runId, now);
  if (!view) {
    throw new ApprovalActionError("not_found", "运行不存在。");
  }
  return view;
}

export function findApprovedApproval(db: AgentDb, runId: string): AgentApprovalRow | null {
  return (
    db
      .select()
      .from(approvals)
      .where(and(eq(approvals.runId, runId), eq(approvals.status, "approved")))
      .orderBy(asc(approvals.createdAt), asc(approvals.id))
      .limit(1)
      .get() ?? null
  );
}

export function cancelApprovedApprovalFenced(
  db: AgentDb,
  lease: AgentLease,
  input: { approvalId: string; reason: string; now?: Date },
): boolean {
  const now = input.now ?? new Date();
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const approval = tx.select().from(approvals).where(eq(approvals.id, input.approvalId)).get();
      if (!approval || approval.status !== "approved") {
        return false;
      }
      const updated = tx
        .update(approvals)
        .set({
          status: "cancelled",
          cancelledAt: now,
          reason: input.reason,
          updatedAt: now,
        })
        .where(and(eq(approvals.id, approval.id), eq(approvals.status, "approved")))
        .returning({ id: approvals.id })
        .get();
      if (!updated) return false;
      const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
      if (call && call.status === "pending") {
        tx.update(toolCalls)
          .set({
            status: "failed",
            errorMessage: input.reason,
            finishedAt: now,
            updatedAt: now,
          })
          .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "pending")))
          .run();
      }
      updateRunStatusTx(
        tx,
        lease.runId,
        "running",
        "failed",
        {
          errorKind: "tool_error",
          errorMessage: input.reason,
          finishedAt: now,
          leaseOwner: null,
          leaseExpiresAt: null,
        },
        now,
      );
      tx.update(agentJobs)
        .set({ status: "done", leaseOwner: null, leaseExpiresAt: null, updatedAt: now })
        .where(eq(agentJobs.id, lease.jobId))
        .run();
      appendRunEventTx(
        tx,
        lease.runId,
        "approval.cancelled",
        {
          approval_id: approval.id,
          tool_call_id: approval.toolCallId,
          model_tool_call_id: call ? modelToolCallIdOf(lease.runId, call.idempotencyKey) : null,
          tool_name: approval.toolName,
          risk_level: approval.riskLevel,
          reason: input.reason,
        },
        now,
      );
      appendRunEventTx(
        tx,
        lease.runId,
        "run.failed",
        { error_kind: "tool_error", message: input.reason },
        now,
      );
      return true;
    },
    now,
  );
}

export type ApprovalDispatchClaim =
  | { state: "dispatching"; approval: AgentApprovalRow; call: typeof toolCalls.$inferSelect }
  | { state: "blocked"; approval: AgentApprovalRow | null };

export function claimApprovalDispatchFenced(
  db: AgentDb,
  lease: AgentLease,
  approvalId: string,
  now: Date = new Date(),
): ApprovalDispatchClaim {
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const approval = tx.select().from(approvals).where(eq(approvals.id, approvalId)).get();
      if (!approval || approval.status !== "approved") {
        return { state: "blocked" as const, approval: approval ?? null };
      }
      const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
      if (!call || call.status !== "pending") {
        return { state: "blocked" as const, approval };
      }
      const updatedApproval = tx
        .update(approvals)
        .set({ status: "dispatching", dispatchedAt: now, updatedAt: now })
        .where(and(eq(approvals.id, approval.id), eq(approvals.status, "approved")))
        .returning()
        .get();
      if (!updatedApproval) {
        return { state: "blocked" as const, approval };
      }
      const callUpdated = tx
        .update(toolCalls)
        .set({
          status: "dispatching",
          argumentsJson: approval.argumentsJson,
          riskLevel: approval.riskLevel,
          startedAt: call.startedAt ?? now,
          updatedAt: now,
        })
        .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "pending")))
        .returning()
        .get();
      if (!callUpdated) {
        throw new Error("审批 dispatch 抢占失败。");
      }
      appendRunEventTx(
        tx,
        lease.runId,
        "approval.dispatched",
        {
          approval_id: approval.id,
          tool_call_id: call.id,
          model_tool_call_id: modelToolCallIdOf(lease.runId, call.idempotencyKey),
          tool_name: approval.toolName,
          risk_level: approval.riskLevel,
        },
        now,
      );
      return {
        state: "dispatching" as const,
        approval: updatedApproval,
        call: callUpdated,
      };
    },
    now,
  );
}

function isErrorResult(result: StoredToolResult): boolean {
  return result.isError === true;
}

function resultText(result: StoredToolResult): string | null {
  const text = result.content
    .map((block) => block.text)
    .filter(Boolean)
    .join(" ");
  return text.length > 0 ? text : null;
}

export function completeApprovalFenced(
  db: AgentDb,
  lease: AgentLease,
  input: {
    approvalId: string;
    modelToolCallId: string;
    result: StoredToolResult;
    now?: Date;
  },
): AgentCheckpoint | null {
  const now = input.now ?? new Date();
  return fencedWrite(
    db,
    lease,
    (tx) => {
      const approval = tx.select().from(approvals).where(eq(approvals.id, input.approvalId)).get();
      if (!approval || approval.status !== "dispatching") {
        return null;
      }
      const call = tx.select().from(toolCalls).where(eq(toolCalls.id, approval.toolCallId)).get();
      if (!call) return null;
      const isError = isErrorResult(input.result);
      const approvalUpdated = tx
        .update(approvals)
        .set({ status: "completed", completedAt: now, updatedAt: now })
        .where(and(eq(approvals.id, approval.id), eq(approvals.status, "dispatching")))
        .returning({ id: approvals.id })
        .get();
      if (!approvalUpdated) return null;
      const callUpdated = tx
        .update(toolCalls)
        .set({
          status: isError ? "failed" : "completed",
          resultJson: input.result,
          errorMessage: isError ? resultText(input.result) : null,
          startedAt: call.startedAt ?? now,
          finishedAt: now,
          updatedAt: now,
        })
        .where(and(eq(toolCalls.id, call.id), eq(toolCalls.status, "dispatching")))
        .returning({ id: toolCalls.id })
        .get();
      if (!callUpdated) {
        throw new Error("工具调用结果提交失败。");
      }
      const run = tx.select().from(agentRuns).where(eq(agentRuns.id, lease.runId)).get();
      const checkpoint = run?.checkpointJson;
      if (!run || !checkpoint) {
        throw new Error("运行缺少检查点，无法提交工具结果。");
      }
      const toolResultMessage = {
        role: "toolResult",
        toolCallId: input.modelToolCallId,
        toolName: approval.toolName,
        content: input.result.content,
        details: input.result.details ?? null,
        isError,
        timestamp: now.getTime(),
      } as Message;
      const messages = checkpoint.messages.filter(
        (message) =>
          !(message.role === "toolResult" && message.toolCallId === input.modelToolCallId),
      );
      messages.push(toolResultMessage);
      const completedToolCalls = checkpoint.completedToolCalls.includes(input.modelToolCallId)
        ? checkpoint.completedToolCalls
        : [...checkpoint.completedToolCalls, input.modelToolCallId];
      const updatedCheckpoint: AgentCheckpoint = {
        ...checkpoint,
        messages,
        completedToolCalls,
      };
      const runUpdated = tx
        .update(agentRuns)
        .set({ checkpointJson: updatedCheckpoint, updatedAt: now })
        .where(eq(agentRuns.id, lease.runId))
        .run();
      if (runUpdated.changes !== 1) {
        throw new LeaseLostError();
      }
      appendRunEventTx(
        tx,
        lease.runId,
        "approval.completed",
        {
          approval_id: approval.id,
          tool_call_id: call.id,
          model_tool_call_id: input.modelToolCallId,
          tool_name: approval.toolName,
          risk_level: approval.riskLevel,
          is_error: isError,
        },
        now,
      );
      appendRunEventTx(
        tx,
        lease.runId,
        "tool.completed",
        {
          tool_call_id: input.modelToolCallId,
          tool_name: approval.toolName,
          is_error: isError,
          approval_id: approval.id,
          error_message: isError ? resultText(input.result) : null,
        },
        now,
      );
      return updatedCheckpoint;
    },
    now,
  );
}

export function executeSnapshotTool(
  registry: {
    executeRegistered: (
      name: string,
      rawArgs: unknown,
      context: { runId: string; projectId: string; toolCallId: string },
    ) => Promise<StoredToolResult>;
  },
  input: {
    approval: AgentApprovalRow;
    modelToolCallId: string;
    projectId: string;
  },
): Promise<StoredToolResult> {
  return registry.executeRegistered(input.approval.toolName, input.approval.argumentsJson, {
    runId: input.approval.runId,
    projectId: input.projectId,
    toolCallId: input.modelToolCallId,
  });
}

