import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { createFakeModelRuntime, fauxAssistantMessage, fauxToolCall } from "@/lib/ai";
import { agentJobs, agentRuns, approvals, toolCalls } from "@/lib/db/schema";
import {
  APPROVAL_TTL_MS,
  ApprovalActionError,
  approveApproval,
  cancelApprovedApprovalFenced,
  cancelRun,
  claimApprovalDispatchFenced,
  completeApprovalFenced,
  executeSnapshotTool,
  getRunStatusView,
  rejectApproval,
} from "./approvals";
import { DEFAULT_AGENT_CONFIG, type AgentConfig } from "./config";
import { listRunEvents } from "./events";
import { LeaseLostError } from "./fencing";
import {
  appendEventFenced,
  claimNextJob,
  createAgentRun,
  recoverExpiredRuns,
  saveCheckpointFenced,
} from "./store";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { ToolRegistry, toolSuccessResult } from "./tools";
import type { AgentPermissionMode } from "./types";
import { runWorkerOnce } from "./worker";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-agent-hitl-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date("2026-12-28T10:00:00.000Z");

function config(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return { ...DEFAULT_AGENT_CONFIG, ...overrides };
}

type ExecutionLog = Array<{ name: string; args: Record<string, unknown> }>;

function createRegistry(log: ExecutionLog): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register({
    name: "write_note",
    description: "保存笔记",
    riskLevel: "write",
    schema: z.object({
      note: z.string().min(1),
      count: z.number().int().optional(),
    }),
    execute: async (input) => {
      log.push({ name: "write_note", args: input as Record<string, unknown> });
      return { saved: true, ...input };
    },
  });
  registry.register({
    name: "draft_copy",
    description: "生成草稿",
    riskLevel: "draft",
    schema: z.object({ text: z.string() }),
    execute: async (input) => {
      log.push({ name: "draft_copy", args: input as Record<string, unknown> });
      return { draft: input.text };
    },
  });
  registry.register({
    name: "delete_all",
    description: "删除全部内容",
    riskLevel: "irreversible",
    schema: z.object({ confirm: z.boolean() }),
    execute: async (input) => {
      log.push({ name: "delete_all", args: input as Record<string, unknown> });
      return { deleted: true };
    },
  });
  registry.register({
    name: "write_style",
    description: "修改显式风格偏好",
    riskLevel: "write",
    alwaysRequiresApproval: true,
    schema: z.object({ tone: z.string() }),
    execute: async (input) => {
      log.push({ name: "write_style", args: input as Record<string, unknown> });
      return { tone: input.tone };
    },
  });
  return registry;
}

function createChangedRegistry(log: ExecutionLog): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register({
    name: "write_note",
    description: "保存笔记",
    riskLevel: "write",
    schema: z.object({
      note: z.string().min(1),
      count: z.number().int().optional(),
      tag: z.string(),
    }),
    execute: async (input) => {
      log.push({ name: "write_note", args: input as Record<string, unknown> });
      return { saved: true, ...input };
    },
  });
  return registry;
}

async function createRun(mode: AgentPermissionMode = "ask") {
  const projectId = await testDb.createTestProject("权限测试项目");
  const created = await createAgentRun(
    { projectId, input: "请处理这个项目", permissionMode: mode },
    { db: testDb.db, now: () => T0 },
  );
  return { ...created, projectId };
}

function getRun(runId: string) {
  return testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()!;
}

function getJob(runId: string) {
  return testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get()!;
}

function approvalRows(runId: string) {
  return testDb.db.select().from(approvals).where(eq(approvals.runId, runId)).all();
}

function toolCallRows(runId: string) {
  return testDb.db.select().from(toolCalls).where(eq(toolCalls.runId, runId)).all();
}

function finalRuntime(text = "已处理完成。") {
  return createFakeModelRuntime({ responses: [fauxAssistantMessage(text)] });
}

async function pauseWriteRun(options: {
  mode?: AgentPermissionMode;
  toolName?: string;
  args?: Record<string, unknown>;
  modelCallId?: string;
} = {}) {
  const mode = options.mode ?? "ask";
  const toolName = options.toolName ?? "write_note";
  const args = options.args ?? { note: "原始内容", count: 2 };
  const modelCallId = options.modelCallId ?? "call-write-1";
  const { runId, projectId } = await createRun(mode);
  const log: ExecutionLog = [];
  const registry = createRegistry(log);
  const runtime = createFakeModelRuntime({
    responses: [
      fauxAssistantMessage(
        fauxToolCall(toolName, args as Parameters<typeof fauxToolCall>[1], { id: modelCallId }),
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage("已处理完成。"),
    ],
  });
  const outcome = await runWorkerOnce({
    db: testDb.db,
    runtime,
    registry,
    config: config(),
    owner: "worker-1",
    clock: () => T0,
  });
  return { runId, projectId, log, registry, runtime, outcome, modelCallId };
}

describe("权限模式与审批暂停", () => {
  it("Ask 模式下 write 工具暂停运行、保存审批快照与事件，不执行工具", async () => {
    const { runId, log, registry, runtime, outcome } = await pauseWriteRun();
    expect(outcome.kind).toBe("waiting_approval");
    expect(log).toHaveLength(0);
    expect(runtime.callCount).toBe(1);

    const run = getRun(runId);
    expect(run.permissionMode).toBe("ask");
    expect(run.status).toBe("waiting_approval");
    expect(run.leaseOwner).toBeNull();
    expect(run.checkpointJson?.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(run.checkpointJson?.completedToolCalls).toEqual([]);
    const job = getJob(runId);
    expect(job).toMatchObject({
      status: "waiting",
      attempts: 1,
      leaseOwner: null,
      leaseExpiresAt: null,
    });

    const rows = approvalRows(runId);
    expect(rows).toHaveLength(1);
    const approval = rows[0];
    expect(approval).toMatchObject({
      runId,
      toolName: "write_note",
      riskLevel: "write",
      status: "pending",
      argumentsJson: { count: 2, note: "原始内容" },
      definitionFingerprint: registry.getFingerprint("write_note"),
      expiresAt: new Date(T0.getTime() + APPROVAL_TTL_MS),
      decidedAt: null,
      dispatchedAt: null,
      completedAt: null,
      cancelledAt: null,
      uncertainAt: null,
    });
    expect(JSON.stringify(approval.argumentsJson)).toBe('{"count":2,"note":"原始内容"}');
    const call = toolCallRows(runId)[0];
    expect(call).toMatchObject({
      id: approval.toolCallId,
      toolName: "write_note",
      riskLevel: "write",
      status: "pending",
      argumentsJson: { count: 2, note: "原始内容" },
    });
    const events = listRunEvents(testDb.db, runId);
    expect(events.map((event) => event.type)).not.toContain("tool.completed");
    const requested = events.find((event) => event.type === "approval.requested");
    expect(requested?.payload).toMatchObject({
      approval_id: approval.id,
      tool_call_id: approval.toolCallId,
      model_tool_call_id: "call-write-1",
      tool_name: "write_note",
      risk_level: "write",
      arguments: { count: 2, note: "原始内容" },
      definition_fingerprint: registry.getFingerprint("write_note"),
    });
    // 暂停不阻塞 Worker 处理其他任务：可认领其他排队的运行。
    const other = await createRun("ask");
    const runtimeOther = finalRuntime("另一个运行已完成。");
    const otherOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: runtimeOther,
      registry,
      config: config(),
      owner: "worker-1",
      clock: () => new Date(T0.getTime() + 1000),
    });
    expect(otherOutcome.kind).toBe("completed");
    expect(other.runId).not.toBe(runId);
  });

  it("批准后 Worker 用审批快照执行一次，结果/检查点/完成状态同事务落库并继续回复", async () => {
    const { runId, projectId, log, registry, modelCallId } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    const approvedAt = new Date(T0.getTime() + 1000);
    const view = approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: approvedAt,
    });
    expect(view.status).toBe("running");
    expect(view.approvals[0]).toMatchObject({
      status: "approved",
      decidedAt: approvedAt,
    });
    expect(getJob(runId)).toMatchObject({ status: "queued", availableAt: approvedAt });

    let resumedContext = "";
    const resumeRuntime = createFakeModelRuntime({
      responses: [
        (context: unknown) => {
          resumedContext = JSON.stringify(context);
          return fauxAssistantMessage("根据写入结果完成回复。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: resumeRuntime,
      registry,
      config: config(),
      owner: "worker-2",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome.kind).toBe("completed");
    expect(log).toEqual([{ name: "write_note", args: { note: "原始内容", count: 2 } }]);
    expect(resumeRuntime.callCount).toBe(1);
    expect(resumedContext).toContain("原始内容");

    const run = getRun(runId);
    expect(run.status).toBe("done");
    expect(run.checkpointJson?.completedToolCalls).toEqual([modelCallId]);
    const toolResultMessage = run.checkpointJson?.messages.find(
      (message) => message.role === "toolResult",
    );
    expect(toolResultMessage).toMatchObject({
      role: "toolResult",
      toolCallId: modelCallId,
      toolName: "write_note",
      isError: false,
    });
    const finishedApproval = approvalRows(runId)[0];
    expect(finishedApproval).toMatchObject({
      status: "completed",
      decidedAt: approvedAt,
      dispatchedAt: new Date(T0.getTime() + 2000),
      completedAt: new Date(T0.getTime() + 2000),
    });
    expect(toolCallRows(runId)[0]).toMatchObject({
      status: "completed",
      riskLevel: "write",
      idempotencyKey: `${runId}:${modelCallId}`,
    });
    expect(JSON.parse(toolCallRows(runId)[0].resultJson!.content[0].text)).toMatchObject({
      ok: true,
      data: { saved: true, note: "原始内容" },
    });
    expect(getJob(runId)).toMatchObject({ status: "done", attempts: 2 });
    const events = listRunEvents(testDb.db, runId);
    const types = events.map((event) => event.type);
    expect(types).toEqual(
      expect.arrayContaining([
        "approval.requested",
        "approval.approved",
        "approval.dispatched",
        "approval.completed",
        "tool.completed",
        "run.completed",
      ]),
    );
    expect(types.indexOf("approval.approved")).toBeLessThan(types.indexOf("approval.dispatched"));
    expect(types.indexOf("approval.dispatched")).toBeLessThan(types.indexOf("approval.completed"));
    expect(types.indexOf("approval.completed")).toBeLessThan(types.indexOf("run.completed"));

    // 重复批准冲突；重复投递 Worker 不再执行工具。
    expect(() =>
      approveApproval(testDb.db, {
        runId,
        approvalId: approval.id,
        now: new Date(T0.getTime() + 3000),
      }),
    ).toThrow(ApprovalActionError);
    const idle = await runWorkerOnce({
      db: testDb.db,
      runtime: resumeRuntime,
      registry,
      config: config(),
      owner: "worker-3",
      clock: () => new Date(T0.getTime() + 3000),
    });
    expect(idle).toEqual({ kind: "idle" });
    expect(log).toHaveLength(1);
    expect(approvalRows(runId)).toHaveLength(1);
    expect(projectId).toBeTruthy();
  });

  it("恢复执行只使用审批快照中的工具名与参数，忽略检查点里被改动的模型参数", async () => {
    const { runId, log, registry } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const run = getRun(runId);
    const checkpoint = run.checkpointJson!;
    const tampered = {
      ...checkpoint,
      messages: checkpoint.messages.map((message) => {
        if (message.role !== "assistant") return message;
        return {
          ...message,
          content: message.content.map((block) =>
            block.type === "toolCall"
              ? { ...block, arguments: { note: "被篡改的参数", count: 999 } }
              : block,
          ),
        };
      }),
    };
    testDb.db
      .update(agentRuns)
      .set({ checkpointJson: tampered })
      .where(eq(agentRuns.id, runId))
      .run();
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry,
      config: config(),
      owner: "worker-2",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome.kind).toBe("completed");
    expect(log).toEqual([{ name: "write_note", args: { note: "原始内容", count: 2 } }]);
  });

  it("拒绝审批后把拒绝原因作为工具结果回传给 Agent，继续循环且不执行工具", async () => {
    const { runId, log, registry, modelCallId } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    const rejectedAt = new Date(T0.getTime() + 1000);
    const view = rejectApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      reason: "措辞需要调整",
      now: rejectedAt,
    });
    expect(view.approvals[0]).toMatchObject({
      status: "rejected",
      reason: "措辞需要调整",
      decidedAt: rejectedAt,
    });
    const checkpoint = getRun(runId).checkpointJson!;
    const rejectionMessage = checkpoint.messages.find(
      (message) => message.role === "toolResult",
    );
    expect(rejectionMessage).toMatchObject({
      role: "toolResult",
      toolCallId: modelCallId,
      isError: true,
    });
    expect(JSON.stringify(rejectionMessage)).toContain("用户拒绝，原因/备注：措辞需要调整");
    expect(toolCallRows(runId)[0].status).toBe("rejected");
    expect(getRun(runId).status).toBe("running");
    expect(getJob(runId).status).toBe("queued");

    let followUpContext = "";
    const runtime = createFakeModelRuntime({
      responses: [
        (context: unknown) => {
          followUpContext = JSON.stringify(context);
          return fauxAssistantMessage("好的，我调整方案后不写入。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config(),
      owner: "worker-2",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome.kind).toBe("completed");
    expect(log).toHaveLength(0);
    expect(runtime.callCount).toBe(1);
    expect(followUpContext).toContain("用户拒绝，原因/备注：措辞需要调整");
    expect(getRun(runId).status).toBe("done");
    expect(approvalRows(runId)[0].status).toBe("rejected");
    // 已拒绝的审批不能再次批准或拒绝。
    expect(() =>
      approveApproval(testDb.db, {
        runId,
        approvalId: approval.id,
        now: new Date(T0.getTime() + 3000),
      }),
    ).toThrow(ApprovalActionError);
  });

  it("Explore 直接拦截 write 工具并返回拒绝原因，不创建审批", async () => {
    const { runId } = await createRun("explore");
    const log: ExecutionLog = [];
    const registry = createRegistry(log);
    let context = "";
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_note", { note: "不应执行" }, { id: "call-explore" }),
          { stopReason: "toolUse" },
        ),
        (ctx: unknown) => {
          context = JSON.stringify(ctx);
          return fauxAssistantMessage("已被告知无权限，结束。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config(),
      owner: "worker-1",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");
    expect(log).toHaveLength(0);
    expect(approvalRows(runId)).toHaveLength(0);
    const call = toolCallRows(runId)[0];
    expect(call.status).toBe("failed");
    expect(call.errorMessage).toContain("Explore");
    expect(context).toContain("Explore");
    expect(listRunEvents(testDb.db, runId).some((event) => event.type === "approval.requested")).toBe(
      false,
    );
  });

  it("Auto 模式自动放行 write，但 irreversible 仍需审批", async () => {
    const autoWrite = await createRun("auto");
    const log: ExecutionLog = [];
    const registry = createRegistry(log);
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_note", { note: "自动写入" }, { id: "call-auto-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("自动写入完成。"),
      ],
    });
    const firstOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config(),
      owner: "worker-1",
      clock: () => T0,
    });
    expect(firstOutcome.kind).toBe("completed");
    expect(log).toEqual([{ name: "write_note", args: { note: "自动写入" } }]);
    expect(approvalRows(autoWrite.runId)).toHaveLength(0);

    const autoDelete = await pauseWriteRun({
      mode: "auto",
      toolName: "delete_all",
      args: { confirm: true },
      modelCallId: "call-delete-1",
    });
    expect(autoDelete.outcome.kind).toBe("waiting_approval");
    expect(autoDelete.log).toHaveLength(0);
    const approval = approvalRows(autoDelete.runId)[0];
    expect(approval).toMatchObject({
      toolName: "delete_all",
      riskLevel: "irreversible",
      status: "pending",
    });
    approveApproval(testDb.db, {
      runId: autoDelete.runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const secondOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry: autoDelete.registry,
      config: config(),
      owner: "worker-2",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(secondOutcome.kind).toBe("completed");
    expect(autoDelete.log).toEqual([{ name: "delete_all", args: { confirm: true } }]);
    expect(approvalRows(autoDelete.runId)[0].status).toBe("completed");
  });

  it("alwaysRequiresApproval 的 write 工具在 Ask/Auto 都需审批，Explore 拒绝", async () => {
    for (const mode of ["ask", "auto"] as const) {
      const { runId, log, outcome, registry } = await pauseWriteRun({
        mode,
        toolName: "write_style",
        args: { tone: "克制" },
        modelCallId: `call-style-${mode}`,
      });
      expect(outcome.kind).toBe("waiting_approval");
      expect(approvalRows(runId)).toHaveLength(1);
      expect(log).toHaveLength(0);
      const approval = approvalRows(runId)[0];
      approveApproval(testDb.db, {
        runId,
        approvalId: approval.id,
        now: new Date(T0.getTime() + 1000),
      });
      const resumeOutcome = await runWorkerOnce({
        db: testDb.db,
        runtime: finalRuntime(),
        registry,
        config: config(),
        owner: `worker-resume-${mode}`,
        clock: () => new Date(T0.getTime() + 2000),
      });
      expect(resumeOutcome.kind).toBe("completed");
      expect(log).toEqual([{ name: "write_style", args: { tone: "克制" } }]);
    }

    const exploreRun = await createRun("explore");
    const log: ExecutionLog = [];
    const registry = createRegistry(log);
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_style", { tone: "克制" }, { id: "call-style-explore" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("已结束。"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config(),
      owner: "worker-explore",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");
    expect(log).toHaveLength(0);
    expect(approvalRows(exploreRun.runId)).toHaveLength(0);
  });
});

describe("审批过期、取消、竞态与定义校验", () => {
  it("待审批过期后不能批准：记录 expired、运行失败、工具不执行", async () => {
    const { runId, log, registry } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    const afterExpiry = new Date(approval.expiresAt.getTime() + 1);
    expect(getRunStatusView(testDb.db, runId, afterExpiry)?.approvals[0].status).toBe("expired");
    expect(() =>
      approveApproval(testDb.db, {
        runId,
        approvalId: approval.id,
        now: afterExpiry,
      }),
    ).toThrow("审批已过期");
    expect(approvalRows(runId)[0].status).toBe("expired");
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("cancelled");
    expect(run.errorMessage).toContain("过期");
    expect(toolCallRows(runId)[0].status).toBe("failed");
    expect(getJob(runId).status).toBe("done");
    const events = listRunEvents(testDb.db, runId);
    expect(events.some((event) => event.type === "approval.expired")).toBe(true);
    expect(events.at(-1)?.type).toBe("run.failed");
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry,
      config: config(),
      owner: "worker-after-expiry",
      clock: () => afterExpiry,
    });
    expect(outcome).toEqual({ kind: "idle" });
    expect(log).toHaveLength(0);
    // 已过期后拒绝同样冲突且不执行。
    expect(() =>
      rejectApproval(testDb.db, {
        runId,
        approvalId: approval.id,
        now: afterExpiry,
      }),
    ).toThrow(ApprovalActionError);
    expect(log).toHaveLength(0);
  });

  it("取消已过期但尚未处理的待审批：按过期处理，不执行工具", async () => {
    const { runId, log, registry } = await pauseWriteRun({ modelCallId: "call-cancel-expired" });
    const approval = approvalRows(runId)[0];
    const afterExpiry = new Date(approval.expiresAt.getTime() + 1);
    const view = cancelRun(testDb.db, { runId, now: afterExpiry });
    expect(view.status).toBe("failed");
    expect(view.errorMessage).toContain("过期");
    expect(view.approvals[0].status).toBe("expired");
    expect(getJob(runId).status).toBe("done");
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry,
      config: config(),
      owner: "worker-cancel-expired",
      clock: () => afterExpiry,
    });
    expect(outcome).toEqual({ kind: "idle" });
    expect(log).toHaveLength(0);
  });

  it("批准后恢复前审批过期：Worker 取消审批并失败运行，不执行工具", async () => {
    const { runId, log, registry } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const afterExpiry = new Date(approval.expiresAt.getTime() + 10_000);
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry,
      config: config(),
      owner: "worker-resume-expired",
      clock: () => afterExpiry,
    });
    expect(outcome).toMatchObject({
      kind: "failed",
      errorKind: "tool_error",
      message: expect.stringContaining("过期"),
    });
    expect(log).toHaveLength(0);
    expect(approvalRows(runId)[0].status).toBe("cancelled");
    expect(getRun(runId).status).toBe("failed");
    expect(getRun(runId).errorMessage).toContain("过期");
    expect(toolCallRows(runId)[0].status).toBe("failed");
  });

  it("取消运行会取消 pending 与未 dispatch 的 approved 审批；已取消/已拒绝不能批准", async () => {
    const pending = await pauseWriteRun();
    const pendingApproval = approvalRows(pending.runId)[0];
    const cancelledView = cancelRun(testDb.db, {
      runId: pending.runId,
      now: new Date(T0.getTime() + 1000),
    });
    expect(cancelledView.status).toBe("failed");
    expect(cancelledView.errorKind).toBe("cancelled");
    expect(cancelledView.approvals[0]).toMatchObject({
      status: "cancelled",
      cancelledAt: new Date(T0.getTime() + 1000),
    });
    expect(toolCallRows(pending.runId)[0].status).toBe("failed");
    expect(() =>
      approveApproval(testDb.db, {
        runId: pending.runId,
        approvalId: pendingApproval.id,
        now: new Date(T0.getTime() + 2000),
      }),
    ).toThrow(ApprovalActionError);
    expect(pending.log).toHaveLength(0);

    const approved = await pauseWriteRun({ modelCallId: "call-cancel-approved" });
    const approvedRow = approvalRows(approved.runId)[0];
    approveApproval(testDb.db, {
      runId: approved.runId,
      approvalId: approvedRow.id,
      now: new Date(T0.getTime() + 1000),
    });
    const view = cancelRun(testDb.db, {
      runId: approved.runId,
      now: new Date(T0.getTime() + 1500),
    });
    expect(view.approvals[0].status).toBe("cancelled");
    expect(view.status).toBe("failed");
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry: approved.registry,
      config: config(),
      owner: "worker-cancelled",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome).toEqual({ kind: "idle" });
    expect(approved.log).toHaveLength(0);
  });

  it("取消与批准按事务顺序只有一个赢家", async () => {
    // 批准先赢：随后取消会取消「尚未写 dispatch 标记的 approved」，工具不执行。
    const approveFirst = await pauseWriteRun({ modelCallId: "call-race-1" });
    const approval1 = approvalRows(approveFirst.runId)[0];
    expect(
      approveApproval(testDb.db, {
        runId: approveFirst.runId,
        approvalId: approval1.id,
        now: new Date(T0.getTime() + 1000),
      }).approvals[0].status,
    ).toBe("approved");
    expect(
      cancelRun(testDb.db, {
        runId: approveFirst.runId,
        now: new Date(T0.getTime() + 1100),
      }).approvals[0].status,
    ).toBe("cancelled");
    expect(() =>
      approveApproval(testDb.db, {
        runId: approveFirst.runId,
        approvalId: approval1.id,
        now: new Date(T0.getTime() + 1200),
      }),
    ).toThrow(ApprovalActionError);

    // 取消先赢：批准冲突。
    const cancelFirst = await pauseWriteRun({ modelCallId: "call-race-2" });
    const approval2 = approvalRows(cancelFirst.runId)[0];
    cancelRun(testDb.db, {
      runId: cancelFirst.runId,
      now: new Date(T0.getTime() + 1000),
    });
    expect(() =>
      approveApproval(testDb.db, {
        runId: cancelFirst.runId,
        approvalId: approval2.id,
        now: new Date(T0.getTime() + 1100),
      }),
    ).toThrow(ApprovalActionError);
    expect(approvalRows(cancelFirst.runId)[0].status).toBe("cancelled");
  });

  it("已写 dispatch 标记后取消不阻止执行，结果照常记录", async () => {
    const { runId, registry, log, modelCallId } = await pauseWriteRun({
      modelCallId: "call-dispatch-cancel",
    });
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const claimed = claimNextJob(testDb.db, {
      owner: "worker-old",
      leaseMs: 30_000,
      now: new Date(T0.getTime() + 1000),
    })!;
    expect(claimed.lease.attempts).toBe(2);
    const dispatch = claimApprovalDispatchFenced(
      testDb.db,
      claimed.lease,
      approval.id,
      new Date(T0.getTime() + 1500),
    );
    expect(dispatch.state).toBe("dispatching");
    expect(() =>
      cancelRun(testDb.db, {
        runId,
        now: new Date(T0.getTime() + 1600),
      }),
    ).toThrow(ApprovalActionError);
    expect(approvalRows(runId)[0].status).toBe("dispatching");
    if (dispatch.state !== "dispatching") throw new Error("unreachable");
    const result = await executeSnapshotTool(registry, {
      approval: dispatch.approval,
      modelToolCallId: modelCallId,
      projectId: getRun(runId).projectId ?? "",
    });
    const checkpoint = completeApprovalFenced(testDb.db, claimed.lease, {
      approvalId: approval.id,
      modelToolCallId: modelCallId,
      result,
      now: new Date(T0.getTime() + 1700),
    });
    expect(checkpoint).not.toBeNull();
    expect(log).toEqual([{ name: "write_note", args: { note: "原始内容", count: 2 } }]);
    expect(approvalRows(runId)[0].status).toBe("completed");
    expect(toolCallRows(runId)[0].status).toBe("completed");
    expect(toolCallRows(runId)[0].resultJson).not.toBeNull();
  });

  it("工具定义指纹变化时拒绝 dispatch，审批 cancelled、运行明确失败且不执行", async () => {
    const { runId, log, registry } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const changedLog: ExecutionLog = [];
    const changedRegistry = createChangedRegistry(changedLog);
    expect(changedRegistry.getFingerprint("write_note")).not.toBe(
      registry.getFingerprint("write_note"),
    );
    const runtime = finalRuntime();
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry: changedRegistry,
      config: config(),
      owner: "worker-changed",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome).toMatchObject({
      kind: "failed",
      errorKind: "tool_error",
      message: expect.stringContaining("指纹"),
    });
    expect(runtime.callCount).toBe(0);
    expect(log).toHaveLength(0);
    expect(changedLog).toHaveLength(0);
    expect(approvalRows(runId)[0].status).toBe("cancelled");
    expect(getRun(runId).status).toBe("failed");
    expect(getRun(runId).errorMessage).toContain("指纹");
    expect(getRun(runId).leaseOwner).toBeNull();
    expect(toolCallRows(runId)[0].status).toBe("failed");
    const events = listRunEvents(testDb.db, runId);
    expect(events.some((event) => event.type === "approval.cancelled")).toBe(true);
    expect(events.at(-1)?.type).toBe("run.failed");
  });

  it("审批记录不存在、跨运行或重复处理返回可区分错误且无副作用", async () => {
    const { runId } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    const other = await createRun();
    expect(() =>
      approveApproval(testDb.db, { runId: other.runId, approvalId: approval.id }),
    ).toThrow(ApprovalActionError);
    try {
      approveApproval(testDb.db, { runId: other.runId, approvalId: approval.id });
    } catch (error) {
      expect(error).toMatchObject({ code: "not_found" });
    }
    expect(() =>
      approveApproval(testDb.db, { runId, approvalId: "missing-approval" }),
    ).toThrow(ApprovalActionError);
    const before = listRunEvents(testDb.db, runId).length;
    try {
      approveApproval(testDb.db, { runId, approvalId: "missing-approval" });
    } catch (error) {
      expect(error).toMatchObject({ code: "not_found" });
    }
    expect(listRunEvents(testDb.db, runId)).toHaveLength(before);
  });
});

describe("业务错误结果与缺失工具", () => {
  it("工具返回业务错误时审批仍置 completed，tool_call 置 failed 并把错误结果回传", async () => {
    const { runId } = await createRun("ask");
    const registry = new ToolRegistry();
    registry.register({
      name: "write_note",
      description: "保存笔记",
      riskLevel: "write",
      schema: z.object({ note: z.string().min(1) }),
      execute: () => {
        throw new Error("存储空间已满");
      },
    });
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_note", { note: "会失败" }, { id: "call-fail-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("写入失败，已告知用户。"),
      ],
    });
    expect(
      (
        await runWorkerOnce({
          db: testDb.db,
          runtime,
          registry,
          config: config(),
          owner: "worker-1",
          clock: () => T0,
        })
      ).kind,
    ).toBe("waiting_approval");
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    let resumedContext = "";
    const resumeRuntime = createFakeModelRuntime({
      responses: [
        (context: unknown) => {
          resumedContext = JSON.stringify(context);
          return fauxAssistantMessage("写入失败，已告知用户。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: resumeRuntime,
      registry,
      config: config(),
      owner: "worker-2",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome.kind).toBe("completed");
    expect(approvalRows(runId)[0].status).toBe("completed");
    expect(toolCallRows(runId)[0].status).toBe("failed");
    expect(toolCallRows(runId)[0].resultJson?.isError).toBe(true);
    expect(resumedContext).toContain("存储空间已满");
    expect(getRun(runId).status).toBe("done");
  });

  it("恢复时工具已不存在：审批 cancelled、运行以明确原因失败且不执行", async () => {
    const { runId, log } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: finalRuntime(),
      registry: new ToolRegistry(),
      config: config(),
      owner: "worker-missing-tool",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(outcome).toMatchObject({
      kind: "failed",
      errorKind: "tool_error",
      message: expect.stringContaining("已不存在"),
    });
    expect(log).toHaveLength(0);
    expect(approvalRows(runId)[0].status).toBe("cancelled");
    expect(getRun(runId).status).toBe("failed");
    expect(getRun(runId).errorMessage).toContain("已不存在");
  });
});

describe("崩溃恢复、租约过期与 fencing", () => {
  it("dispatch 前租约过期：恢复写 run.requeued，新 Worker 写 run.resumed 后按快照只执行一次", async () => {
    const { runId, log, registry, modelCallId } = await pauseWriteRun();
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const oldClaim = claimNextJob(testDb.db, {
      owner: "worker-dead",
      leaseMs: 1_000,
      now: new Date(T0.getTime() + 1000),
    })!;
    expect(oldClaim.lease.attempts).toBe(2);

    const runtime = finalRuntime("接管后完成。");
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config(),
      owner: "worker-rescuer",
      clock: () => new Date(T0.getTime() + 3000),
    });
    expect(outcome.kind).toBe("completed");
    expect(log).toEqual([{ name: "write_note", args: { note: "原始内容", count: 2 } }]);
    expect(runtime.callCount).toBe(1);
    const run = getRun(runId);
    expect(run.status).toBe("done");
    expect(run.checkpointJson?.completedToolCalls).toEqual([modelCallId]);
    expect(approvalRows(runId)[0].status).toBe("completed");
    expect(getJob(runId)).toMatchObject({ status: "done", attempts: 3 });
    const events = listRunEvents(testDb.db, runId);
    const types = events.map((event) => event.type);
    expect(types).toContain("run.requeued");
    expect(types).toContain("run.resumed");
    expect(types).toContain("approval.dispatched");
    expect(types).toContain("approval.completed");
    const requeuedIndex = types.indexOf("run.requeued");
    expect(types.lastIndexOf("run.resumed")).toBeGreaterThan(requeuedIndex);
    expect(types.indexOf("approval.dispatched")).toBeGreaterThan(requeuedIndex);
    expect(types.indexOf("approval.completed")).toBeGreaterThan(
      types.indexOf("approval.dispatched"),
    );
    expect(
      events.find((event) => event.type === "run.requeued")?.payload,
    ).toMatchObject({ reason: "lease_expired", previous_lease_owner: "worker-dead" });
    expect(events.filter((event) => event.type === "approval.dispatched")).toHaveLength(1);
    expect(events.filter((event) => event.type === "approval.completed")).toHaveLength(1);
  });

  it("dispatch 标记后崩溃/租约过期不重试：approval 与 tool_call 置 uncertain，写 approval.uncertain 与 run.failed，不写 run.requeued", async () => {
    const { runId, registry, log, modelCallId } = await pauseWriteRun({
      modelCallId: "call-crash-after-dispatch",
    });
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const oldClaim = claimNextJob(testDb.db, {
      owner: "worker-dead",
      leaseMs: 1_000,
      now: new Date(T0.getTime() + 1000),
    })!;
    const dispatch = claimApprovalDispatchFenced(
      testDb.db,
      oldClaim.lease,
      approval.id,
      new Date(T0.getTime() + 1100),
    );
    expect(dispatch.state).toBe("dispatching");
    if (dispatch.state !== "dispatching") throw new Error("unreachable");
    // 模拟副作用已经发生但 Worker 在提交结果前崩溃。
    const result = await executeSnapshotTool(registry, {
      approval: dispatch.approval,
      modelToolCallId: modelCallId,
      projectId: getRun(runId).projectId ?? "",
    });
    expect(result.isError).toBeUndefined();
    expect(log).toHaveLength(1);

    const recoveryTime = new Date(T0.getTime() + 3000);
    const recovery = recoverExpiredRuns(testDb.db, { now: recoveryTime });
    expect(recovery).toEqual({ requeued: 0, uncertain: 1 });
    const failedRun = getRun(runId);
    expect(failedRun.status).toBe("failed");
    expect(failedRun.errorKind).toBe("uncertain");
    expect(failedRun.errorMessage).toBe("结果不确定，请人工核对。");
    expect(failedRun.leaseOwner).toBeNull();
    expect(approvalRows(runId)[0]).toMatchObject({
      status: "uncertain",
      uncertainAt: recoveryTime,
    });
    expect(toolCallRows(runId)[0]).toMatchObject({
      status: "uncertain",
      errorMessage: "结果不确定，请人工核对。",
    });
    expect(getJob(runId).status).toBe("done");
    const events = listRunEvents(testDb.db, runId);
    expect(events.some((event) => event.type === "run.requeued")).toBe(false);
    const uncertainEvent = events.find((event) => event.type === "approval.uncertain");
    expect(uncertainEvent?.payload).toMatchObject({
      approval_id: approval.id,
      tool_call_id: approval.toolCallId,
      model_tool_call_id: modelCallId,
      tool_name: "write_note",
      message: "结果不确定，请人工核对。",
    });
    expect(events.find((event) => event.type === "run.failed")?.payload).toMatchObject({
      error_kind: "uncertain",
      message: "结果不确定，请人工核对。",
    });
    const view = getRunStatusView(testDb.db, runId, recoveryTime);
    expect(view?.approvals[0]).toMatchObject({
      status: "uncertain",
      message: "结果不确定，请人工核对。",
    });

    // 新 Worker 不会重新入队或执行；旧 Worker 迟到的提交被 fencing 拒绝且数据库无变化。
    const newWorkerRuntime = finalRuntime();
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime: newWorkerRuntime,
      registry,
      config: config(),
      owner: "worker-rescuer",
      clock: () => recoveryTime,
    });
    expect(outcome).toEqual({ kind: "idle" });
    expect(newWorkerRuntime.callCount).toBe(0);
    expect(log).toHaveLength(1);

    const before = {
      run: getRun(runId),
      approval: approvalRows(runId)[0],
      call: toolCallRows(runId)[0],
      events: listRunEvents(testDb.db, runId),
      job: getJob(runId),
    };
    expect(() =>
      claimApprovalDispatchFenced(testDb.db, oldClaim.lease, approval.id, recoveryTime),
    ).toThrow(LeaseLostError);
    expect(() =>
      completeApprovalFenced(testDb.db, oldClaim.lease, {
        approvalId: approval.id,
        modelToolCallId: modelCallId,
        result,
        now: recoveryTime,
      }),
    ).toThrow(LeaseLostError);
    expect(() =>
      saveCheckpointFenced(testDb.db, oldClaim.lease, failedRun.checkpointJson!, recoveryTime),
    ).toThrow(LeaseLostError);
    expect(() =>
      appendEventFenced(testDb.db, oldClaim.lease, "approval.completed", {}, recoveryTime),
    ).toThrow(LeaseLostError);
    expect(() =>
      cancelApprovedApprovalFenced(testDb.db, oldClaim.lease, {
        approvalId: approval.id,
        reason: "迟到写入",
        now: recoveryTime,
      }),
    ).toThrow(LeaseLostError);
    expect(getRun(runId)).toEqual(before.run);
    expect(approvalRows(runId)[0]).toEqual(before.approval);
    expect(toolCallRows(runId)[0]).toEqual(before.call);
    expect(listRunEvents(testDb.db, runId)).toEqual(before.events);
    expect(getJob(runId)).toEqual(before.job);
  });

  it("旧 Worker 在租约被接管后写 dispatch 标记、结果、检查点、审批状态与事件均被 fencing 拒绝", async () => {
    const { runId, registry, modelCallId } = await pauseWriteRun({
      modelCallId: "call-fencing-old",
    });
    const approval = approvalRows(runId)[0];
    approveApproval(testDb.db, {
      runId,
      approvalId: approval.id,
      now: new Date(T0.getTime() + 1000),
    });
    const oldClaim = claimNextJob(testDb.db, {
      owner: "worker-old",
      leaseMs: 1_000,
      now: new Date(T0.getTime() + 1000),
    })!;
    const recoveryTime = new Date(T0.getTime() + 3000);
    expect(recoverExpiredRuns(testDb.db, { now: recoveryTime })).toEqual({
      requeued: 1,
      uncertain: 0,
    });
    const newClaim = claimNextJob(testDb.db, {
      owner: "worker-new",
      leaseMs: 30_000,
      now: recoveryTime,
    })!;
    expect(newClaim.lease.attempts).toBe(3);
    const before = {
      run: getRun(runId),
      approval: approvalRows(runId)[0],
      call: toolCallRows(runId)[0],
      events: listRunEvents(testDb.db, runId),
      job: getJob(runId),
    };
    expect(before.approval.status).toBe("approved");
    expect(before.call.status).toBe("pending");

    expect(() =>
      claimApprovalDispatchFenced(testDb.db, oldClaim.lease, approval.id, recoveryTime),
    ).toThrow(LeaseLostError);
    expect(() =>
      completeApprovalFenced(testDb.db, oldClaim.lease, {
        approvalId: approval.id,
        modelToolCallId: modelCallId,
        result: toolSuccessResult({ stale: true }),
        now: recoveryTime,
      }),
    ).toThrow(LeaseLostError);
    expect(() =>
      cancelApprovedApprovalFenced(testDb.db, oldClaim.lease, {
        approvalId: approval.id,
        reason: "stale",
        now: recoveryTime,
      }),
    ).toThrow(LeaseLostError);
    expect(() =>
      saveCheckpointFenced(testDb.db, oldClaim.lease, before.run.checkpointJson!, recoveryTime),
    ).toThrow(LeaseLostError);
    expect(() =>
      appendEventFenced(testDb.db, oldClaim.lease, "approval.dispatched", {}, recoveryTime),
    ).toThrow(LeaseLostError);

    expect(getRun(runId)).toEqual(before.run);
    expect(approvalRows(runId)[0]).toEqual(before.approval);
    expect(toolCallRows(runId)[0]).toEqual(before.call);
    expect(listRunEvents(testDb.db, runId)).toEqual(before.events);
    expect(getJob(runId)).toEqual(before.job);
    // 新 Worker 根据租约按快照只执行一次。
    const dispatch = claimApprovalDispatchFenced(
      testDb.db,
      newClaim.lease,
      approval.id,
      recoveryTime,
    );
    expect(dispatch.state).toBe("dispatching");
    if (dispatch.state !== "dispatching") throw new Error("unreachable");
    const result = await executeSnapshotTool(registry, {
      approval: dispatch.approval,
      modelToolCallId: modelCallId,
      projectId: getRun(runId).projectId ?? "",
    });
    expect(
      completeApprovalFenced(testDb.db, newClaim.lease, {
        approvalId: approval.id,
        modelToolCallId: modelCallId,
        result,
        now: recoveryTime,
      }),
    ).not.toBeNull();
    expect(approvalRows(runId)[0].status).toBe("completed");
  });
});
