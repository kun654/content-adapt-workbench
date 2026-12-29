import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createFakeModelRuntime, fauxAssistantMessage, fauxToolCall } from "@/lib/ai";
import { DEFAULT_AGENT_CONFIG } from "@/lib/agent/config";
import { createAgentRun } from "@/lib/agent/store";
import { ToolRegistry } from "@/lib/agent/tools";
import { runWorkerOnce } from "@/lib/agent/worker";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import {
  buildTimeline,
  formatRunCost,
  getXrayRunDetail,
  listXrayRuns,
  parsePromptPlan,
  type XrayEventInput,
} from ".";
import { approveApproval } from "@/lib/agent/approvals";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-observability-xray-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date("2026-12-30T10:00:00.000Z");

function writeRegistry() {
  const registry = new ToolRegistry();
  registry.register({
    name: "write_note",
    description: "写笔记",
    riskLevel: "write",
    schema: z.object({ note: z.string().min(1) }),
    execute: ({ note }) => ({ saved: note }),
  });
  return registry;
}

describe("PromptPlan 快照解析", () => {
  it("只提取展示字段并脱敏，不保留原始 systemPrompt 与敏感值", () => {
    const plan = parsePromptPlan({
      version: 1,
      builtAt: T0.getTime(),
      systemPrompt: "完整系统提示：api_key=raw-secret",
      systemRules: "规则 Authorization: Bearer abcdef123456",
      projectSummary: "项目摘要 password=hunter2",
      stylePreferences: { revision: 3, text: "偏好 sk-abcdef123456" },
      injectedMemoryIds: ["m1"],
      injectedMemories: [
        { id: "m1", scope: "global", kind: "preference", source: "manual", sourceRef: "s1", content: "记忆正文不应出现" },
      ],
      skills: [{ slug: "s", name: "技能", version: 2, appliesTo: ["wechat"], tools: ["a"] }],
      dataSourceTools: ["mcp__x__search"],
      availableTools: [
        { name: "write_note", description: "写入 api_key=abc123", riskLevel: "write", proposalOnly: false },
      ],
      recentMessages: [{ role: "user", content: "最近消息 x-api-key: leak-me" }],
    });
    expect(plan).not.toBeNull();
    const serialized = JSON.stringify(plan);
    expect(serialized).not.toContain("raw-secret");
    expect(serialized).not.toContain("abcdef123456");
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("sk-abcdef123456");
    expect(serialized).not.toContain("记忆正文不应出现");
    expect(serialized).not.toContain("完整系统提示");
    expect(serialized).not.toContain("leak-me");
    expect(plan?.availableTools[0]).toMatchObject({ name: "write_note", riskLevel: "write" });
    expect(plan?.injectedMemories).toEqual([
      { id: "m1", scope: "global", kind: "preference", source: "manual", sourceRef: "s1" },
    ]);
    expect(plan?.builtAt?.toISOString()).toBe(T0.toISOString());
  });

  it("空对象或非对象返回 null", () => {
    expect(parsePromptPlan(null)).toBeNull();
    expect(parsePromptPlan({})).toBeNull();
  });
});

describe("时间线构建", () => {
  it("包含消息、模型调用（两项延迟分开）、工具、审批、生命周期并跳过 delta", () => {
    const createdAt = new Date("2026-12-30T10:00:00.000Z");
    const events: XrayEventInput[] = [
      { id: "e1", seq: 1, type: "assistant.delta", payload: { delta: "流式片段" }, createdAt },
      { id: "e2", seq: 2, type: "message.user", payload: { content: "写笔记 Authorization: Bearer xyz123456" }, createdAt },
      { id: "e3", seq: 3, type: "run.queued", payload: { strategy: "grounded_agent_loop", permission_mode: "ask" }, createdAt },
      { id: "e4", seq: 4, type: "run.started", payload: { attempts: 1 }, createdAt },
      {
        id: "e5",
        seq: 5,
        type: "usage.recorded",
        payload: {
          provider: "openai",
          model: "gpt-x",
          prompt_tokens: 100,
          completion_tokens: 20,
          cost_micros: null,
          cost_status: "unpriced",
          admission_wait_ms: 35,
          provider_latency_ms: 420,
        },
        createdAt,
      },
      {
        id: "e6",
        seq: 6,
        type: "tool.started",
        payload: {
          tool_call_id: "call-1",
          tool_name: "write_note",
          arguments: { note: "参数正文", password: "hunter2", nested: { cookie: "session=abc" } },
        },
        createdAt,
      },
      {
        id: "e7",
        seq: 7,
        type: "tool.completed",
        payload: { tool_call_id: "call-1", tool_name: "write_note", is_error: false },
        createdAt,
      },
      {
        id: "e8",
        seq: 8,
        type: "approval.requested",
        payload: { approval_id: "ap-1", tool_name: "write_note", risk_level: "write", model_tool_call_id: "call-2", arguments: { note: "x" } },
        createdAt,
      },
      {
        id: "e9",
        seq: 9,
        type: "approval.approved",
        payload: { approval_id: "ap-1", tool_name: "write_note", risk_level: "write", model_tool_call_id: "call-2" },
        createdAt: new Date(createdAt.getTime() + 5000),
      },
      { id: "e10", seq: 10, type: "run.completed", payload: { steps: 2, completed_tool_calls: 1, usage: { input_tokens: 100, output_tokens: 20 } }, createdAt },
      { id: "e11", seq: 11, type: "custom.event", payload: {}, createdAt },
    ];
    const tools = [
      {
        id: "tc-1",
        modelToolCallId: "call-1",
        toolName: "write_note",
        riskLevel: "write",
        status: "completed",
        arguments: { note: "参数正文" },
        resultText: "结果正文 api_key=foo123",
        errorMessage: null,
        startedAt: createdAt,
        finishedAt: new Date(createdAt.getTime() + 120),
        durationMs: 120,
        createdAt,
      },
    ];
    const approvals = [
      {
        id: "ap-1",
        toolCallId: "tc-1",
        modelToolCallId: "call-2",
        toolName: "write_note",
        riskLevel: "write",
        status: "approved",
        arguments: { note: "x" },
        reason: null,
        message: null,
        expiresAt: new Date(createdAt.getTime() + 60_000),
        decidedAt: new Date(createdAt.getTime() + 5000),
        dispatchedAt: null,
        completedAt: null,
        cancelledAt: null,
        uncertainAt: null,
        durationMs: 5000,
        createdAt,
      },
    ];
    const items = buildTimeline({
      runId: "run-1",
      events,
      toolCalls: tools,
      approvalList: approvals,
      now: createdAt,
    });
    expect(items.map((item) => item.type)).not.toContain("assistant.delta");
    const model = items.find((item) => item.kind === "model")!;
    expect(model.usage).toMatchObject({
      provider: "openai",
      model: "gpt-x",
      admissionWaitMs: 35,
      providerLatencyMs: 420,
      costMicros: null,
      costStatus: "unpriced",
    });
    expect(model.durationMs).toBe(455);
    const tool = items.find((item) => item.type === "tool.completed")!;
    expect(tool).toMatchObject({
      kind: "tool",
      title: "工具完成 · write_note",
      status: "completed",
      durationMs: 120,
      riskLevel: "write",
      resultText: "结果正文 api_key: [已隐藏]",
    });
    const approvalApproved = items.find((item) => item.type === "approval.approved")!;
    expect(approvalApproved).toMatchObject({
      kind: "approval",
      status: "approved",
      durationMs: 5000,
      title: "审批决定：已批准 · write_note",
    });
    expect(approvalApproved.approval?.decidedAt?.toISOString()).toBe(
      new Date(createdAt.getTime() + 5000).toISOString(),
    );
    expect(items.find((item) => item.type === "message.user")?.text).not.toContain("xyz123456");
    const started = items.find((item) => item.type === "tool.started")!;
    expect(JSON.stringify(started.arguments)).not.toContain("hunter2");
    expect(JSON.stringify(started.arguments)).not.toContain("session=abc");
    expect(JSON.stringify(started.arguments)).toContain("[已隐藏]");
    expect(items.find((item) => item.type === "custom.event")?.title).toBe("custom.event");
    const cancelled = buildTimeline({
      runId: "run-cancel",
      events: [
        {
          id: "c1",
          seq: 1,
          type: "run.failed",
          payload: { error_kind: "cancelled", message: "用户已取消运行。" },
          createdAt,
        },
      ],
      toolCalls: [],
      approvalList: [],
    });
    expect(cancelled[0]).toMatchObject({
      title: "运行已取消",
      status: "cancelled",
      errorKind: "cancelled",
    });
  });
});

describe("X-Ray 列表与详情集成", () => {
  it("列表按创建时间倒序并支持状态/项目筛选；详情聚合审批、用量、PromptPlan 与未定价统计", async () => {
    const projectA = await testDb.createTestProject("项目 A");
    const projectB = await testDb.createTestProject("项目 B");
    const runA = await createAgentRun(
      { projectId: projectA, input: "给 A 写笔记", permissionMode: "ask" },
      { db: testDb.db, now: () => T0, env: {} },
    );
    const runB = await createAgentRun(
      { projectId: projectB, input: "给 B 写一段总结" },
      { db: testDb.db, now: () => new Date(T0.getTime() + 60_000), env: {} },
    );

    const runtimeA = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_note", { note: "X-Ray 笔记" }, { id: "call-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("全部完成。"),
      ],
    });
    const first = await runWorkerOnce({
      db: testDb.db,
      runtime: runtimeA,
      registry: writeRegistry(),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-xray",
      clock: () => T0,
      logger: { log: () => {}, debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    });
    expect(first.kind).toBe("waiting_approval");
    const { approvals } = await import("@/lib/db/schema");
    const rows = testDb.db.select().from(approvals).all();
    expect(rows).toHaveLength(1);
    approveApproval(testDb.db, { runId: runA.runId, approvalId: rows[0].id, now: T0 });
    const second = await runWorkerOnce({
      db: testDb.db,
      runtime: runtimeA,
      registry: writeRegistry(),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-xray",
      clock: () => new Date(T0.getTime() + 1000),
      logger: { log: () => {}, debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    });
    expect(second.kind).toBe("completed");

    const detail = getXrayRunDetail(testDb.db, runA.runId, { env: {}, now: T0 });
    expect(detail).not.toBeNull();
    expect(detail!.run.status).toBe("done");
    expect(detail!.run.projectTitle).toBe("项目 A");
    expect(detail!.usage).toHaveLength(2);
    expect(detail!.usage.every((row) => row.costStatus === "unpriced" && row.costMicros === null)).toBe(true);
    expect(detail!.run.unpricedCalls).toBe(2);
    expect(detail!.run.pricedCalls).toBe(0);
    expect(detail!.run.costMicros).toBe(0);
    expect(formatRunCost(detail!.run)).toBe("未定价（2 次调用）");
    expect(detail!.run.totalTokens).toBeGreaterThan(0);
    expect(detail!.timeline.map((item) => item.kind)).toEqual(
      expect.arrayContaining(["message", "model", "tool", "approval", "lifecycle"]),
    );
    expect(detail!.timeline.some((item) => item.type === "usage.recorded")).toBe(true);
    expect(detail!.approvalList).toHaveLength(1);
    expect(detail!.approvalList[0].decidedAt).not.toBeNull();
    expect(detail!.promptPlan).not.toBeNull();
    expect(detail!.budget.unpricedWarning).toContain("2 次未定价调用");

    const all = listXrayRuns(testDb.db, { now: T0 });
    expect(all.map((run) => run.id)).toEqual([runB.runId, runA.runId]);
    expect(listXrayRuns(testDb.db, { filter: { status: "done" }, now: T0 }).map((r) => r.id)).toEqual([
      runA.runId,
    ]);
    expect(listXrayRuns(testDb.db, { filter: { projectId: projectB }, now: T0 }).map((r) => r.id)).toEqual([
      runB.runId,
    ]);
    expect(listXrayRuns(testDb.db, { filter: { status: "queued", projectId: projectB }, now: T0 })).toHaveLength(1);
    expect(getXrayRunDetail(testDb.db, "missing", { env: {}, now: T0 })).toBeNull();
  });
});
