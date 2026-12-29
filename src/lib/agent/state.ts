import { and, eq } from "drizzle-orm";
import { agentRuns } from "@/lib/db/schema";
import type { AgentTx } from "./db-tx";
import type { AgentRunStatus, ApprovalStatus, ToolCallStatus } from "./types";

export type AgentRunRow = typeof agentRuns.$inferSelect;

export const RUN_STATUS_TRANSITIONS: Record<AgentRunStatus, readonly AgentRunStatus[]> = {
  queued: ["running", "failed"],
  running: ["done", "failed", "waiting_approval", "paused", "queued"],
  waiting_approval: ["running", "failed", "paused"],
  paused: ["running", "queued", "failed"],
  done: [],
  failed: [],
};

export const TOOL_CALL_STATUS_TRANSITIONS: Record<ToolCallStatus, readonly ToolCallStatus[]> = {
  pending: ["dispatching", "failed", "rejected"],
  dispatching: ["completed", "failed", "uncertain"],
  completed: [],
  failed: [],
  rejected: [],
  uncertain: [],
};

export const APPROVAL_STATUS_TRANSITIONS: Record<ApprovalStatus, readonly ApprovalStatus[]> = {
  pending: ["approved", "rejected", "expired", "cancelled"],
  approved: ["dispatching", "cancelled"],
  dispatching: ["completed", "uncertain"],
  completed: [],
  rejected: [],
  expired: [],
  cancelled: [],
  uncertain: [],
};

export class AgentStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentStateError";
  }
}

export function canTransitionRunStatus(from: AgentRunStatus, to: AgentRunStatus): boolean {
  return RUN_STATUS_TRANSITIONS[from].includes(to);
}

export function canTransitionToolCallStatus(from: ToolCallStatus, to: ToolCallStatus): boolean {
  return TOOL_CALL_STATUS_TRANSITIONS[from].includes(to);
}

export function canTransitionApprovalStatus(from: ApprovalStatus, to: ApprovalStatus): boolean {
  return APPROVAL_STATUS_TRANSITIONS[from].includes(to);
}

export function updateRunStatusTx(
  tx: AgentTx,
  runId: string,
  from: AgentRunStatus,
  to: AgentRunStatus,
  patch: Partial<Omit<AgentRunRow, "id" | "status">>,
  now: Date,
): AgentRunRow {
  if (!canTransitionRunStatus(from, to)) {
    throw new AgentStateError(`非法运行状态转移：${from} → ${to}`);
  }
  const updated = tx
    .update(agentRuns)
    .set({ ...patch, status: to, updatedAt: now })
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, from)))
    .returning()
    .get();
  if (!updated) {
    throw new AgentStateError(`运行状态已变化，无法从 ${from} 迁移到 ${to}。`);
  }
  return updated;
}
