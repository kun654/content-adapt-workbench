import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDatabase } from "@/lib/db";
import {
  agentJobs,
  agentRuns,
  toolCalls,
  usageLedger,
} from "@/lib/db/schema";
import { listRunEvents } from "./events";
import {
  AgentStateError,
  updateRunStatusTx,
} from "./state";
import {
  AgentRunCreationError,
  claimNextJob,
  createAgentRun,
  createToolCallPendingFenced,
  finishToolCallFenced,
  markToolCallDispatchingFenced,
  recoverExpiredRuns,
  saveCheckpointFenced,
  toolCallIdempotencyKey,
} from "./store";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import type { AgentCheckpoint } from "./types";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-agent-store-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date("2026-12-28T10:00:00.000Z");

describe("创建运行", () => {
  it("校验输入并拒绝不存在的内容项目", async () => {
    const projectId = await testDb.createTestProject("内容项目");
    await expect(
      createAgentRun({ projectId, input: "   " }, { db: testDb.db }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      createAgentRun({ projectId, input: "x".repeat(11) }, { db: testDb.db, env: { AGENT_MAX_INPUT_CHARS: "10" } }),
    ).rejects.toBeInstanceOf(AgentRunCreationError);
    await expect(
      createAgentRun({ projectId: "missing", input: "你好" }, { db: testDb.db }),
    ).rejects.toMatchObject({ code: "project_not_found" });
    expect(testDb.db.select().from(agentRuns).all().length).toBe(0);
  });

  it("创建 queued 运行与任务，写初始事件与 PromptPlan", async () => {
    const projectId = await testDb.createTestProject("选题 A");
    const created = await createAgentRun(
      { projectId, input: "  请总结这个项目  " },
      { db: testDb.db, now: () => T0 },
    );
    expect(created.status).toBe("queued");
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, created.runId)).get();
    const job = testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, created.runId)).get();
    expect(run).toMatchObject({
      projectId,
      input: "请总结这个项目",
      status: "queued",
      strategy: "grounded_agent_loop",
      permissionMode: "ask",
      inputTokens: 0,
      outputTokens: 0,
      costMicros: 0,
    });
    expect(run?.promptPlanJson?.systemPrompt).toContain("选题 A");
    expect(run?.promptPlanJson?.systemPrompt).toContain("get_project_summary");
    expect(run?.promptPlanJson?.systemPrompt).toContain("save_master_draft");
    expect(run?.promptPlanJson?.availableTools).toEqual([
      expect.objectContaining({ name: "get_project_summary", riskLevel: "read" }),
      expect.objectContaining({ name: "save_master_draft", riskLevel: "write" }),
      expect.objectContaining({ name: "save_memory", riskLevel: "write" }),
      expect.objectContaining({ name: "update_memory", riskLevel: "write" }),
      expect.objectContaining({ name: "forget_memory", riskLevel: "write" }),
      expect.objectContaining({ name: "search_memories", riskLevel: "read" }),
      expect.objectContaining({ name: "update_style_preferences", riskLevel: "write" }),
      expect.objectContaining({ name: "generate_platform_variants", riskLevel: "write" }),
      expect.objectContaining({ name: "regenerate_platform_variant", riskLevel: "write" }),
      expect.objectContaining({ name: "update_variant", riskLevel: "write" }),
      expect.objectContaining({ name: "select_title", riskLevel: "write" }),
      expect.objectContaining({ name: "build_publish_pack", riskLevel: "write" }),
      expect.objectContaining({ name: "list_project_assets", riskLevel: "read" }),
      expect.objectContaining({ name: "check_platform_spec", riskLevel: "read" }),
      expect.objectContaining({ name: "check_compliance", riskLevel: "read" }),
      expect.objectContaining({ name: "schedule_publish", riskLevel: "write" }),
      expect.objectContaining({ name: "update_publish_receipt", riskLevel: "write" }),
      expect.objectContaining({ name: "update_project_status", riskLevel: "write" }),
      expect.objectContaining({ name: "list_schedule", riskLevel: "read" }),
      expect.objectContaining({ name: "get_traffic_summary", riskLevel: "read" }),
      expect.objectContaining({ name: "generate_weekly_report", riskLevel: "write" }),
      expect.objectContaining({ name: "list_inspiration_items", riskLevel: "read" }),
      expect.objectContaining({ name: "search_topic_leads", riskLevel: "external_read" }),
      expect.objectContaining({ name: "parse_public_work_link", riskLevel: "external_read" }),
      expect.objectContaining({ name: "save_inspiration_item", riskLevel: "write" }),
      expect.objectContaining({ name: "list_recent_comments", riskLevel: "read" }),
      expect.objectContaining({ name: "summarize_comments", riskLevel: "read" }),
      expect.objectContaining({ name: "get_project_review", riskLevel: "read" }),
    ]);
    expect(run?.promptPlanJson?.recentMessages).toEqual([
      { role: "user", content: "请总结这个项目" },
    ]);
    expect(run?.checkpointJson).toMatchObject({
      version: 1,
      step: 0,
      completedToolCalls: [],
      usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
    });
    expect(run?.checkpointJson?.messages).toEqual([
      expect.objectContaining({ role: "user", content: "请总结这个项目" }),
    ]);
    expect(job).toMatchObject({ status: "queued", attempts: 0, leaseOwner: null });

    const events = listRunEvents(testDb.db, created.runId);
    expect(events.map((event) => [event.seq, event.type])).toEqual([
      [1, "run.queued"],
      [2, "message.user"],
    ]);
    expect(events[0].payload).toMatchObject({
      project_id: projectId,
      strategy: "grounded_agent_loop",
      permission_mode: "ask",
    });
    expect(events[1].payload).toEqual({ content: "请总结这个项目" });
  });
  it("接受可选 skillIds 与 dataSourceIds：显式空数组不注入技能/MCP 工具，缺省保持自动", async () => {
    const projectId = await testDb.createTestProject("运行选项项目");
    await expect(
      createAgentRun(
        { projectId, input: "你好", skillIds: [""] },
        { db: testDb.db, now: () => T0 },
      ),
    ).rejects.toBeInstanceOf(AgentRunCreationError);
    await expect(
      createAgentRun(
        { projectId, input: "你好", dataSourceIds: Array.from({ length: 21 }, (_, i) => `s${i}`) },
        { db: testDb.db, now: () => T0 },
      ),
    ).rejects.toBeInstanceOf(AgentRunCreationError);

    const manual = await createAgentRun(
      { projectId, input: "请按技能回复", skillIds: [], dataSourceIds: [] },
      { db: testDb.db, now: () => T0 },
    );
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, manual.runId)).get();
    expect(run?.promptPlanJson?.skills).toEqual([]);
    expect(run?.promptPlanJson?.dataSourceTools).toEqual([]);
    expect(run?.promptPlanJson?.availableTools.some((tool) => tool.name.startsWith("mcp__"))).toBe(
      false,
    );
  });
});

describe("任务认领与状态机", () => {
  it("队列为空返回 null；认领后 running 且 attempts 递增；第二次认领失败", async () => {
    expect(
      claimNextJob(testDb.db, { owner: "worker-a", leaseMs: 10_000, now: T0 }),
    ).toBeNull();

    const projectId = await testDb.createTestProject();
    const { runId } = await createAgentRun(
      { projectId, input: "开始" },
      { db: testDb.db, now: () => T0 },
    );
    const claimed = claimNextJob(testDb.db, {
      owner: "worker-a",
      leaseMs: 10_000,
      now: T0,
    });
    expect(claimed).not.toBeNull();
    expect(claimed!.lease).toMatchObject({ runId, owner: "worker-a", attempts: 1 });
    expect(claimed!.job).toMatchObject({
      status: "running",
      leaseOwner: "worker-a",
      attempts: 1,
    });
    expect(claimed!.job.leaseExpiresAt?.getTime()).toBe(T0.getTime() + 10_000);
    expect(claimed!.run).toMatchObject({
      status: "running",
      leaseOwner: "worker-a",
      startedAt: T0,
    });
    expect(
      claimNextJob(testDb.db, { owner: "worker-b", leaseMs: 10_000, now: T0 }),
    ).toBeNull();
    const events = listRunEvents(testDb.db, runId);
    expect(events.at(-1)).toMatchObject({
      type: "run.started",
      payload: { lease_owner: "worker-a", attempts: 1 },
    });
    expect(events.map((event) => event.seq)).toEqual([1, 2, 3]);
  });

  it("两个数据库连接认领同一任务只有一个成功", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createAgentRun(
      { projectId, input: "并发认领" },
      { db: testDb.db, now: () => T0 },
    );
    const second = openDatabase(testDb.dbPath);
    try {
      const firstClaim = claimNextJob(testDb.db, {
        owner: "worker-1",
        leaseMs: 10_000,
        now: T0,
      });
      const secondClaim = claimNextJob(second.db, {
        owner: "worker-2",
        leaseMs: 10_000,
        now: T0,
      });
      expect(firstClaim?.lease.owner).toBe("worker-1");
      expect(secondClaim).toBeNull();
      const job = testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get();
      expect(job).toMatchObject({ status: "running", attempts: 1, leaseOwner: "worker-1" });
    } finally {
      second.sqlite.close();
    }
  });

  it("状态只能按允许的转移变化，冲突时不改库", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createAgentRun(
      { projectId, input: "状态机" },
      { db: testDb.db, now: () => T0 },
    );
    expect(() =>
      testDb.db.transaction((tx) => {
        updateRunStatusTx(tx, runId, "queued", "done", {}, T0);
      }),
    ).toThrow(AgentStateError);
    expect(() =>
      testDb.db.transaction((tx) => {
        updateRunStatusTx(tx, runId, "running", "queued", {}, T0);
      }),
    ).toThrow(AgentStateError);
    expect(
      testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()?.status,
    ).toBe("queued");

    const updated = testDb.db.transaction((tx) =>
      updateRunStatusTx(tx, runId, "queued", "running", { leaseOwner: "w" }, T0),
    );
    expect(updated.status).toBe("running");
    expect(() =>
      testDb.db.transaction((tx) => {
        updateRunStatusTx(tx, runId, "queued", "running", {}, T0);
      }),
    ).toThrow("运行状态已变化");
  });
});

describe("租约过期恢复", () => {
  it("无 dispatching 时任务与运行回到 queued，写 run.requeued，重新认领写 run.resumed", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createAgentRun(
      { projectId, input: "恢复测试" },
      { db: testDb.db, now: () => T0 },
    );
    const first = claimNextJob(testDb.db, {
      owner: "worker-a",
      leaseMs: 10_000,
      now: T0,
    })!;
    const checkpoint: AgentCheckpoint = {
      version: 1,
      step: 1,
      messages: [{ role: "user", content: "恢复测试", timestamp: T0.getTime() }],
      completedToolCalls: ["call-1"],
      usage: { inputTokens: 3, outputTokens: 4, costMicros: 0 },
    };
    saveCheckpointFenced(testDb.db, first.lease, checkpoint, T0);

    const beforeExpiry = new Date(T0.getTime() + 9_999);
    expect(recoverExpiredRuns(testDb.db, { now: beforeExpiry })).toEqual({
      requeued: 0,
      uncertain: 0,
    });

    const expiredAt = new Date(T0.getTime() + 10_001);
    expect(recoverExpiredRuns(testDb.db, { now: expiredAt })).toEqual({
      requeued: 1,
      uncertain: 0,
    });
    const job = testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get();
    expect(job).toMatchObject({
      status: "queued",
      attempts: 1,
      leaseOwner: null,
      leaseExpiresAt: null,
    });
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
    expect(run).toMatchObject({
      status: "queued",
      leaseOwner: null,
      leaseExpiresAt: null,
      checkpointJson: checkpoint,
    });

    const eventsAfterRecovery = listRunEvents(testDb.db, runId);
    const requeuedEvent = eventsAfterRecovery.at(-1)!;
    expect(requeuedEvent.type).toBe("run.requeued");
    expect(requeuedEvent.payload).toEqual({
      reason: "lease_expired",
      previous_lease_owner: "worker-a",
      previous_attempts: 1,
      checkpoint_step: 1,
    });

    const second = claimNextJob(testDb.db, {
      owner: "worker-b",
      leaseMs: 10_000,
      now: expiredAt,
    });
    expect(second?.lease).toMatchObject({ owner: "worker-b", attempts: 2 });
    expect(second?.run.status).toBe("running");
    const finalEvents = listRunEvents(testDb.db, runId);
    const resumedEvent = finalEvents.at(-1)!;
    expect(resumedEvent.type).toBe("run.resumed");
    expect(resumedEvent.payload).toEqual({
      from_step: 1,
      skipped_completed_tool_calls: 1,
      lease_owner: "worker-b",
      attempts: 2,
    });
    const seqs = finalEvents.map((event) => event.seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(seqs).size).toBe(seqs.length);
  });

  it("存在 dispatching 工具调用时标记 uncertain 并使运行失败，不写 run.requeued", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createAgentRun(
      { projectId, input: "不确定恢复" },
      { db: testDb.db, now: () => T0 },
    );
    const claimed = claimNextJob(testDb.db, {
      owner: "worker-a",
      leaseMs: 10_000,
      now: T0,
    })!;
    createToolCallPendingFenced(testDb.db, claimed.lease, {
      toolCallId: "call-side-effect",
      toolName: "get_project_summary",
      riskLevel: "write",
      arguments: { projectId },
    }, T0);
    const dispatch = markToolCallDispatchingFenced(
      testDb.db,
      claimed.lease,
      "call-side-effect",
      T0,
      { projectId },
    );
    expect(dispatch.state).toBe("dispatching");

    const expiredAt = new Date(T0.getTime() + 10_001);
    expect(recoverExpiredRuns(testDb.db, { now: expiredAt })).toEqual({
      requeued: 0,
      uncertain: 1,
    });
    expect(recoverExpiredRuns(testDb.db, { now: expiredAt })).toEqual({
      requeued: 0,
      uncertain: 0,
    });
    const job = testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get();
    expect(job).toMatchObject({ status: "done", attempts: 1 });
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
    expect(run).toMatchObject({
      status: "failed",
      errorKind: "uncertain",
      errorMessage: "结果不确定，请人工核对。",
      leaseOwner: null,
      leaseExpiresAt: null,
    });
    expect(run?.finishedAt?.getTime()).toBe(expiredAt.getTime());
    const call = testDb.db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.idempotencyKey, toolCallIdempotencyKey(runId, "call-side-effect")))
      .get();
    expect(call).toMatchObject({
      status: "uncertain",
      errorMessage: "结果不确定，请人工核对。",
    });
    expect(call?.finishedAt?.getTime()).toBe(expiredAt.getTime());

    const events = listRunEvents(testDb.db, runId);
    expect(events.some((event) => event.type === "run.requeued")).toBe(false);
    const uncertainEvent = events.find((event) => event.type === "approval.uncertain");
    expect(uncertainEvent?.payload).toEqual({
      tool_call_id: call?.id,
      model_tool_call_id: "call-side-effect",
      tool_name: "get_project_summary",
      message: "结果不确定，请人工核对。",
    });
    const failedEvent = events.at(-1);
    expect(failedEvent?.type).toBe("run.failed");
    expect(failedEvent?.payload).toEqual({
      error_kind: "uncertain",
      message: "结果不确定，请人工核对。",
    });
    expect(events.map((event) => event.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(
      claimNextJob(testDb.db, { owner: "worker-b", leaseMs: 10_000, now: expiredAt }),
    ).toBeNull();
  });

  it("已完成工具调用可幂等回放，不会再次执行", async () => {
    const projectId = await testDb.createTestProject();
    const { runId } = await createAgentRun(
      { projectId, input: "幂等回放" },
      { db: testDb.db, now: () => T0 },
    );
    const claimed = claimNextJob(testDb.db, {
      owner: "worker-a",
      leaseMs: 10_000,
      now: T0,
    })!;
    createToolCallPendingFenced(testDb.db, claimed.lease, {
      toolCallId: "call-1",
      toolName: "get_project_summary",
      riskLevel: "read",
      arguments: { projectId },
    }, T0);
    expect(
      markToolCallDispatchingFenced(testDb.db, claimed.lease, "call-1", T0).state,
    ).toBe("dispatching");
    const result = {
      content: [{ type: "text" as const, text: '{"ok":true,"data":{"id":"p"}}' }],
      details: { ok: true, data: { id: "p" } },
    };
    expect(finishToolCallFenced(testDb.db, claimed.lease, "call-1", result, T0)).toBe(true);
    expect(finishToolCallFenced(testDb.db, claimed.lease, "call-1", result, T0)).toBe(false);

    const replay = markToolCallDispatchingFenced(testDb.db, claimed.lease, "call-1", T0);
    expect(replay).toEqual({ state: "replay", result });
    const call = testDb.db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.idempotencyKey, toolCallIdempotencyKey(runId, "call-1")))
      .get();
    expect(call).toMatchObject({ status: "completed", resultJson: result, errorMessage: null });
    const events = listRunEvents(testDb.db, runId);
    expect(events.filter((event) => event.type === "tool.completed")).toHaveLength(1);
    expect(testDb.db.select().from(usageLedger).all().length).toBe(0);
    expect(events.some((event) => event.type === "tool.started")).toBe(true);
  });
});
