import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  fauxToolCall,
} from "@/lib/ai";
import {
  agentJobs,
  agentRuns,
  toolCalls,
  usageLedger,
} from "@/lib/db/schema";
import { DEFAULT_AGENT_CONFIG, type AgentConfig } from "./config";
import { listRunEvents } from "./events";
import {
  claimNextJob,
  createAgentRun,
  createToolCallPendingFenced,
  finishToolCallFenced,
  markToolCallDispatchingFenced,
  saveCheckpointFenced,
} from "./store";
import { setupAgentDatabase, type AgentTestDatabase } from "./test-helpers";
import { getProjectSummaryTool } from "./tools/get-project-summary";
import { ToolRegistry, toolSuccessResult } from "./tools";
import type { AgentCheckpoint } from "./types";
import { runWorkerOnce } from "./worker";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-agent-worker-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
  vi.restoreAllMocks();
});

const T0 = new Date("2026-12-28T10:00:00.000Z");

function config(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return { ...DEFAULT_AGENT_CONFIG, ...overrides };
}

async function createRun(input = "请总结这个项目") {
  const projectId = await testDb.createTestProject("测试项目");
  const created = await createAgentRun(
    { projectId, input },
    { db: testDb.db, now: () => T0 },
  );
  return { ...created, projectId };
}

function toolCallRows(runId: string) {
  return testDb.db.select().from(toolCalls).where(eq(toolCalls.runId, runId)).all();
}

function usageRows(runId: string) {
  return testDb.db.select().from(usageLedger).where(eq(usageLedger.runId, runId)).all();
}

function getRun(runId: string) {
  return testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()!;
}

function getJob(runId: string) {
  return testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get()!;
}

describe("Worker 基础流程", () => {
  it("队列为空返回 idle", async () => {
    const runtime = createFakeModelRuntime();
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-idle",
      clock: () => T0,
    });
    expect(outcome).toEqual({ kind: "idle" });
    expect(runtime.callCount).toBe(0);
  });

  it("正常完成一次文本运行：状态完成、检查点与用量落账、事件按序追加", async () => {
    const { runId, jobId } = await createRun();
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("这是最终的项目摘要回复。")],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-normal",
      clock: () => T0,
    });
    expect(outcome).toEqual({
      kind: "completed",
      runId,
      jobId,
    });
    const run = getRun(runId);
    expect(run).toMatchObject({
      status: "done",
      model: "fake-model",
      errorKind: null,
      errorMessage: null,
      leaseOwner: null,
      leaseExpiresAt: null,
    });
    expect(run.finishedAt?.getTime()).toBe(T0.getTime());
    expect(run.inputTokens + run.outputTokens).toBeGreaterThan(0);
    expect(run.checkpointJson).toMatchObject({
      version: 1,
      step: 1,
      completedToolCalls: [],
    });
    expect(run.checkpointJson?.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    const finalAssistant = run.checkpointJson?.messages.at(-1);
    expect(finalAssistant?.role).toBe("assistant");
    expect(JSON.stringify(finalAssistant)).toContain("这是最终的项目摘要回复。");
    expect(getJob(runId)).toMatchObject({
      id: jobId,
      status: "done",
      attempts: 1,
      leaseOwner: null,
      leaseExpiresAt: null,
    });
    const ledger = usageRows(runId);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      provider: "fake",
      model: "fake-model",
      runId,
    });
    expect(ledger[0].promptTokens + ledger[0].completionTokens).toBeGreaterThan(0);
    expect(ledger[0].promptTokens).toBe(run.inputTokens);
    expect(ledger[0].completionTokens).toBe(run.outputTokens);

    const events = listRunEvents(testDb.db, runId);
    const nonDeltaTypes = events
      .filter((event) => event.type !== "assistant.delta")
      .map((event) => event.type);
    expect(nonDeltaTypes).toEqual([
      "run.queued",
      "message.user",
      "run.started",
      "usage.recorded",
      "assistant.message",
      "run.completed",
    ]);
    expect(events.some((event) => event.type === "assistant.delta")).toBe(true);
    expect(events.at(-1)?.payload).toMatchObject({
      steps: 1,
      completed_tool_calls: 0,
      model: "fake-model",
    });
  });

  it("工具调用成功：执行 get_project_summary，保存检查点，不重复调用", async () => {
    const { runId } = await createRun();
    const projectId = getRun(runId).projectId;
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("已根据工具结果完成总结。"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-tool",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");
    expect(runtime.callCount).toBe(2);
    const run = getRun(runId);
    expect(run.status).toBe("done");
    expect(run.checkpointJson?.step).toBe(2);
    expect(run.checkpointJson?.completedToolCalls).toEqual(["call-1"]);
    expect(run.checkpointJson?.messages.map((message) => message.role)).toEqual([
      "user",
      "assistant",
      "toolResult",
      "assistant",
    ]);
    const calls = toolCallRows(runId);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      toolName: "get_project_summary",
      riskLevel: "read",
      status: "completed",
      errorMessage: null,
    });
    expect(JSON.stringify(calls[0].resultJson)).toContain("测试项目");
    const events = listRunEvents(testDb.db, runId);
    expect(
      events.filter((event) => event.type !== "assistant.delta").map((event) => event.type),
    ).toEqual([
      "run.queued",
      "message.user",
      "run.started",
      "usage.recorded",
      "assistant.message",
      "tool.started",
      "tool.completed",
      "usage.recorded",
      "assistant.message",
      "run.completed",
    ]);
    expect(events.find((event) => event.type === "assistant.delta")).toBeDefined();
    expect(events.find((event) => event.type === "tool.completed")?.payload).toMatchObject({
      tool_call_id: "call-1",
      tool_name: "get_project_summary",
      is_error: false,
    });
  });

  it("工具参数校验失败时把统一错误结果回传给模型，运行仍可完成", async () => {
    const { runId } = await createRun();
    let secondContextText = "";
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(fauxToolCall("get_project_summary", {}, { id: "call-bad" }), {
          stopReason: "toolUse",
        }),
        (context) => {
          secondContextText = JSON.stringify(context);
          return fauxAssistantMessage("工具参数不合法，已向用户说明。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-validation",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");
    expect(secondContextText).toContain("validation_error");
    const calls = toolCallRows(runId);
    expect(calls).toHaveLength(1);
    expect(calls[0].status).toBe("failed");
    expect(calls[0].errorMessage).toContain("validation_error");
    expect(JSON.stringify(calls[0].resultJson)).toContain("validation_error");
    const events = listRunEvents(testDb.db, runId);
    expect(events.find((event) => event.type === "tool.completed")?.payload).toMatchObject({
      is_error: true,
    });
    expect(getRun(runId).checkpointJson?.completedToolCalls).toEqual(["call-bad"]);
    expect(getRun(runId).status).toBe("done");
  });

  it("越权访问其他项目被拒绝并把错误结果回传给模型", async () => {
    const { runId } = await createRun();
    const otherProjectId = await testDb.createTestProject("其他项目");
    let secondContextText = "";
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId: otherProjectId }, { id: "call-other" }),
          { stopReason: "toolUse" },
        ),
        (context) => {
          secondContextText = JSON.stringify(context);
          return fauxAssistantMessage("只能查看当前项目，已说明原因。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-scope",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");
    expect(secondContextText).toContain("project_out_of_scope");
    const calls = toolCallRows(runId);
    expect(calls).toHaveLength(1);
    expect(calls[0].status).toBe("failed");
    expect(JSON.stringify(calls[0].resultJson)).toContain("project_out_of_scope");
    expect(JSON.stringify(calls[0].resultJson)).not.toContain("其他项目");
  });

  it("模型错误按类型写入运行记录并发出 run.failed", async () => {
    const { runId } = await createRun();
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage("", {
          stopReason: "error",
          errorMessage: "Rate limit exceeded (429)",
        }),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-error",
      clock: () => T0,
    });
    expect(outcome).toMatchObject({
      kind: "failed",
      errorKind: "rate_limit",
    });
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("rate_limit");
    expect(run.errorMessage).toContain("模型服务限流");
    expect(run.finishedAt?.getTime()).toBe(T0.getTime());
    expect(getJob(runId).status).toBe("done");
    expect(usageRows(runId)).toHaveLength(0);
    const events = listRunEvents(testDb.db, runId);
    expect(events.at(-1)?.type).toBe("run.failed");
    expect(events.at(-1)?.payload).toMatchObject({ error_kind: "rate_limit" });
  });
});

describe("Worker 预算与保护", () => {
  it("墙钟超时中止运行并记录 timeout", async () => {
    const { runId } = await createRun();
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("超时测试内容".repeat(40))],
      tokensPerSecond: 1,
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config({ wallTimeoutMs: 40 }),
      owner: "worker-timeout",
      clock: () => T0,
    });
    expect(outcome).toMatchObject({ kind: "failed", errorKind: "timeout" });
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("timeout");
    expect(run.errorMessage).toContain("超时");
    expect(listRunEvents(testDb.db, runId).at(-1)?.type).toBe("run.failed");
  });

  it("超过最大步数中止在发起下一次模型请求之前", async () => {
    const { runId } = await createRun();
    const projectId = getRun(runId).projectId;
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("不会请求到这里"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config({ maxSteps: 1 }),
      owner: "worker-steps",
      clock: () => T0,
    });
    expect(outcome).toMatchObject({ kind: "failed", errorKind: "budget_exceeded" });
    expect(runtime.callCount).toBe(1);
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("budget_exceeded");
    expect(run.errorMessage).toContain("最大步数");
    expect(toolCallRows(runId)[0].status).toBe("completed");
  });

  it("超过最大工具调用数时拒绝并中止运行", async () => {
    const { runId } = await createRun();
    const projectId = getRun(runId).projectId;
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-2" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("不会完成"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config({ maxToolCalls: 1 }),
      owner: "worker-max-tools",
      clock: () => T0,
    });
    expect(outcome).toMatchObject({ kind: "failed", errorKind: "budget_exceeded" });
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("budget_exceeded");
    expect(run.errorMessage).toContain("最大工具调用数");
    const calls = toolCallRows(runId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    expect(calls).toHaveLength(2);
    expect(calls.map((call) => call.status).sort()).toEqual(["completed", "failed"]);
    const events = listRunEvents(testDb.db, runId);
    expect(events.some((event) => event.type === "run.failed")).toBe(true);
  });

  it("超过单次运行 token 上限时中止并保留用量账本", async () => {
    const { runId } = await createRun();
    const runtime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("这是一段会产生用量的回复内容。")],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config({ maxRunTokens: 1 }),
      owner: "worker-tokens",
      clock: () => T0,
    });
    expect(outcome).toMatchObject({ kind: "failed", errorKind: "budget_exceeded" });
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("budget_exceeded");
    expect(run.errorMessage).toContain("token");
    expect(run.inputTokens + run.outputTokens).toBeGreaterThan(1);
    expect(usageRows(runId)).toHaveLength(1);
  });

  it("连续重复相同工具与参数达到阈值时无进展中止", async () => {
    const { runId } = await createRun();
    const projectId = getRun(runId).projectId;
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-2" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-3" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("不会到这里"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config({ noProgressThreshold: 3 }),
      owner: "worker-no-progress",
      clock: () => T0,
    });
    expect(outcome).toMatchObject({ kind: "failed", errorKind: "no_progress" });
    const run = getRun(runId);
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("no_progress");
    expect(run.errorMessage).toContain("重复");
    const calls = toolCallRows(runId);
    expect(calls).toHaveLength(3);
    expect(calls.map((call) => call.status).sort()).toEqual(["completed", "completed", "failed"]);
    expect(listRunEvents(testDb.db, runId).at(-1)?.type).toBe("run.failed");
  });
});

describe("Worker 租约丢失与恢复", () => {
  it("运行中租约被接管后旧 Worker 立即停止写入并返回 lease_lost", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { runId } = await createRun();
    const projectId = getRun(runId).projectId;
    const registry = new ToolRegistry();
    registry.register({
      ...getProjectSummaryTool,
      execute: async (input, context) => {
        const result = await getProjectSummaryTool.execute(input, context);
        testDb.db
          .update(agentJobs)
          .set({ leaseOwner: "worker-takeover", attempts: 2 })
          .where(eq(agentJobs.runId, runId))
          .run();
        return result;
      },
    });
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("旧 Worker 不应写入此回复"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config(),
      owner: "worker-old",
      clock: () => T0,
    });
    expect(outcome).toEqual({ kind: "lease_lost", runId, jobId: getJob(runId).id });
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain("API_KEY");
    const run = getRun(runId);
    expect(run.status).toBe("running");
    expect(run.leaseOwner).toBe("worker-old");
    expect(run.checkpointJson?.completedToolCalls).toEqual([]);
    expect(run.finishedAt).toBeNull();
    const calls = toolCallRows(runId);
    expect(calls).toHaveLength(1);
    expect(calls[0].status).toBe("dispatching");
    const events = listRunEvents(testDb.db, runId);
    expect(
      events.filter((event) => event.type !== "assistant.delta").map((event) => event.type),
    ).toEqual([
      "run.queued",
      "message.user",
      "run.started",
      "usage.recorded",
      "assistant.message",
      "tool.started",
    ]);
  });

  it("优雅停机把运行重新入队，重启后从检查点续跑且不重复执行已完成工具", async () => {
    const { runId } = await createRun();
    const projectId = getRun(runId).projectId;
    const controller = new AbortController();
    let executions = 0;
    const registry = new ToolRegistry();
    registry.register({
      ...getProjectSummaryTool,
      execute: async (input, context) => {
        executions += 1;
        const result = await getProjectSummaryTool.execute(input, context);
        controller.abort();
        return result;
      },
    });
    const firstRuntime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("get_project_summary", { projectId }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
      ],
    });
    const firstOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: firstRuntime,
      registry,
      config: config(),
      owner: "worker-1",
      clock: () => T0,
      shutdownSignal: controller.signal,
    });
    expect(firstOutcome).toEqual({
      kind: "requeued",
      runId,
      jobId: getJob(runId).id,
      reason: "worker_shutdown",
    });
    expect(executions).toBe(1);
    const requeuedRun = getRun(runId);
    expect(requeuedRun.status).toBe("queued");
    expect(requeuedRun.leaseOwner).toBeNull();
    expect(requeuedRun.checkpointJson?.completedToolCalls).toEqual(["call-1"]);
    expect(getJob(runId)).toMatchObject({
      status: "queued",
      attempts: 1,
      leaseOwner: null,
      leaseExpiresAt: null,
    });
    expect(toolCallRows(runId)[0].status).toBe("completed");
    const requeuedEvents = listRunEvents(testDb.db, runId);
    expect(requeuedEvents.at(-1)?.type).toBe("run.requeued");
    expect(requeuedEvents.at(-1)?.payload).toMatchObject({
      reason: "worker_shutdown",
      previous_lease_owner: "worker-1",
      previous_attempts: 1,
      checkpoint_step: 1,
    });

    const secondRuntime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("恢复后直接给出的最终答复。")],
    });
    const secondOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: secondRuntime,
      registry,
      config: config(),
      owner: "worker-2",
      clock: () => T0,
    });
    expect(secondOutcome.kind).toBe("completed");
    expect(executions).toBe(1);
    expect(toolCallRows(runId)).toHaveLength(1);
    expect(secondRuntime.callCount).toBe(1);
    const run = getRun(runId);
    expect(run.status).toBe("done");
    expect(run.checkpointJson?.completedToolCalls).toEqual(["call-1"]);
    expect(run.checkpointJson?.step).toBe(2);
    expect(JSON.stringify(run.checkpointJson?.messages.at(-1))).toContain(
      "恢复后直接给出的最终答复。",
    );
    expect(getJob(runId)).toMatchObject({ status: "done", attempts: 2 });
    const events = listRunEvents(testDb.db, runId);
    const resumed = events.find((event) => event.type === "run.resumed");
    expect(resumed?.payload).toEqual({
      from_step: 1,
      skipped_completed_tool_calls: 1,
      lease_owner: "worker-2",
      attempts: 2,
    });
    expect(events.filter((event) => event.type === "tool.started")).toHaveLength(1);
    expect(events.at(-1)?.type).toBe("run.completed");
    const seqs = events.map((event) => event.seq);
    expect(seqs).toEqual(seqs.map((_, index) => index + 1));
  });

  it("回收过期租约后由新 Worker 从检查点恢复并跳过已完成工具调用", async () => {
    const { runId, jobId } = await createRun();
    const projectId = getRun(runId).projectId;
    const stale = claimNextJob(testDb.db, {
      owner: "worker-dead",
      leaseMs: 10_000,
      now: T0,
    })!;
    expect(stale.lease.jobId).toBe(jobId);
    createToolCallPendingFenced(testDb.db, stale.lease, {
      toolCallId: "call-done",
      toolName: "get_project_summary",
      riskLevel: "read",
      arguments: { projectId },
    }, T0);
    markToolCallDispatchingFenced(testDb.db, stale.lease, "call-done", T0, { projectId });
    const storedDetails = { id: projectId, title: "测试项目" };
    const storedResult = toolSuccessResult(storedDetails);
    finishToolCallFenced(testDb.db, stale.lease, "call-done", storedResult, T0);
    const assistant = fauxAssistantMessage(
      fauxToolCall("get_project_summary", { projectId }, { id: "call-done" }),
      { stopReason: "toolUse" },
    );
    const checkpoint: AgentCheckpoint = {
      version: 1,
      step: 1,
      messages: [
        { role: "user", content: "请总结这个项目", timestamp: T0.getTime() },
        assistant,
        {
          role: "toolResult",
          toolCallId: "call-done",
          toolName: "get_project_summary",
          content: storedResult.content,
          details: storedDetails,
          isError: false,
          timestamp: T0.getTime(),
        },
      ],
      completedToolCalls: ["call-done"],
      usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
    };
    saveCheckpointFenced(testDb.db, stale.lease, checkpoint, T0);

    let executions = 0;
    const registry = new ToolRegistry();
    registry.register({
      ...getProjectSummaryTool,
      execute: async (input, context) => {
        executions += 1;
        return getProjectSummaryTool.execute(input, context);
      },
    });
    let resumedContextText = "";
    const runtime = createFakeModelRuntime({
      responses: [
        (context) => {
          resumedContextText = JSON.stringify(context);
          return fauxAssistantMessage("已从检查点恢复并完成。");
        },
      ],
    });
    const recoveryTime = new Date(T0.getTime() + 10_001);
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: config({ leaseMs: 30_000 }),
      owner: "worker-rescuer",
      clock: () => recoveryTime,
    });
    expect(outcome).toEqual({ kind: "completed", runId, jobId });
    expect(executions).toBe(0);
    expect(runtime.callCount).toBe(1);
    expect(resumedContextText).toContain("测试项目");
    expect(toolCallRows(runId)).toHaveLength(1);
    expect(getJob(runId)).toMatchObject({ status: "done", attempts: 2 });
    const events = listRunEvents(testDb.db, runId);
    expect(events.find((event) => event.type === "run.requeued")?.payload).toEqual({
      reason: "lease_expired",
      previous_lease_owner: "worker-dead",
      previous_attempts: 1,
      checkpoint_step: 1,
    });
    expect(events.find((event) => event.type === "run.resumed")?.payload).toEqual({
      from_step: 1,
      skipped_completed_tool_calls: 1,
      lease_owner: "worker-rescuer",
      attempts: 2,
    });
    expect(events.at(-1)?.type).toBe("run.completed");
  });
});
