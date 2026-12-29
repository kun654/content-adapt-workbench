import { describe, expect, it } from "vitest";
import {
  APPROVAL_STATUS_TRANSITIONS,
  canTransitionApprovalStatus,
  canTransitionRunStatus,
  canTransitionToolCallStatus,
  RUN_STATUS_TRANSITIONS,
  TOOL_CALL_STATUS_TRANSITIONS,
} from "./state";
import { AGENT_RUN_STATUSES, APPROVAL_STATUSES, TOOL_CALL_STATUSES } from "./types";

describe("运行状态机", () => {
  it("只允许预先定义的运行状态转移", () => {
    const allowed = new Set([
      "queued->running",
      "queued->failed",
      "running->done",
      "running->failed",
      "running->queued",
      "running->waiting_approval",
      "waiting_approval->running",
      "waiting_approval->failed",
      "running->paused",
      "waiting_approval->paused",
      "paused->queued",
      "paused->running",
      "paused->failed",
    ]);
    for (const from of AGENT_RUN_STATUSES) {
      for (const to of AGENT_RUN_STATUSES) {
        expect(canTransitionRunStatus(from, to), `${from}->${to}`).toBe(
          allowed.has(`${from}->${to}`),
        );
      }
    }
    expect(RUN_STATUS_TRANSITIONS.done).toEqual([]);
    expect(RUN_STATUS_TRANSITIONS.failed).toEqual([]);
  });

  it("终态不能再次迁移，缺少的状态转移一律拒绝", () => {
    expect(canTransitionRunStatus("done", "running")).toBe(false);
    expect(canTransitionRunStatus("failed", "queued")).toBe(false);
    expect(canTransitionRunStatus("queued", "done")).toBe(false);
    expect(canTransitionRunStatus("waiting_approval", "done")).toBe(false);
  });

  it("工具调用状态只允许单向流转", () => {
    const allowed = new Set([
      "pending->dispatching",
      "pending->failed",
      "pending->rejected",
      "dispatching->completed",
      "dispatching->failed",
      "dispatching->uncertain",
    ]);
    for (const from of TOOL_CALL_STATUSES) {
      for (const to of TOOL_CALL_STATUSES) {
        expect(canTransitionToolCallStatus(from, to), `${from}->${to}`).toBe(
          allowed.has(`${from}->${to}`),
        );
      }
    }
    expect(TOOL_CALL_STATUS_TRANSITIONS.completed).toEqual([]);
    expect(TOOL_CALL_STATUS_TRANSITIONS.uncertain).toEqual([]);
    expect(canTransitionToolCallStatus("uncertain", "completed")).toBe(false);
  });

  it("审批状态机只允许单向流转，终态不可再迁移且不能回到 pending", () => {
    const allowed = new Set([
      "pending->approved",
      "pending->rejected",
      "pending->expired",
      "pending->cancelled",
      "approved->dispatching",
      "approved->cancelled",
      "dispatching->completed",
      "dispatching->uncertain",
    ]);
    for (const from of APPROVAL_STATUSES) {
      for (const to of APPROVAL_STATUSES) {
        expect(canTransitionApprovalStatus(from, to), `${from}->${to}`).toBe(
          allowed.has(`${from}->${to}`),
        );
      }
    }
    for (const status of ["completed", "rejected", "expired", "cancelled", "uncertain"] as const) {
      expect(APPROVAL_STATUS_TRANSITIONS[status]).toEqual([]);
      expect(canTransitionApprovalStatus(status, "pending")).toBe(false);
    }
  });
});
