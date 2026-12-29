import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { GET as chatRoute } from "@/app/api/projects/[projectId]/chat/route";
import { createFakeModelRuntime, fauxAssistantMessage, fauxText, fauxToolCall } from "@/lib/ai";
import { agentJobs, agentWorkers, approvals, toolCalls } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/service";
import { approveApproval, cancelRun, rejectApproval } from "./approvals";
import { getProjectChatState } from "./chat";
import { DEFAULT_AGENT_CONFIG, type AgentConfig } from "./config";
import { listRunEvents } from "./events";
import { createAgentRun } from "./store";
import { setupAgentDatabase, type AgentTestDatabase } from "./test-helpers";
import { createDefaultToolRegistry } from "./tools";
import { touchWorkerHeartbeat } from "./worker-heartbeat";
import { runWorkerOnce } from "./worker";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-agent-chat-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
  testDb.db.delete(agentWorkers).run();
});

const T0 = new Date("2026-12-28T10:00:00.000Z");

function config(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return { ...DEFAULT_AGENT_CONFIG, ...overrides };
}

function draftToolRuntime(
  projectId: string,
  options: { title?: string; body?: string; callId?: string } = {},
) {
  return createFakeModelRuntime({
    responses: [
      fauxAssistantMessage(
        [
          fauxText("好的，我来整理母稿。"),
          fauxToolCall(
            "save_master_draft",
            {
              projectId,
              title: options.title ?? "早起的三件事",
              body: options.body ?? "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。",
            },
            { id: options.callId ?? "call-save-draft" },
          ),
        ],
        { stopReason: "toolUse" },
      ),
    ],
  });
}

function chatRequest(projectId: string): Promise<Response> {
  return chatRoute(new Request(`http://127.0.0.1/api/projects/${projectId}/chat`), {
    params: Promise.resolve({ projectId }),
  });
}

describe("项目对话投影与 save_master_draft 全链路", () => {
  it("Ask 模式：暂停生成待审批卡片，批准后更新母稿并保留消息、工具步骤与审批账本", async () => {
    const projectId = await testDb.createTestProject("原始标题");
    const created = await createAgentRun(
      { projectId, input: "请写一篇关于早起的母稿", permissionMode: "ask" },
      { db: testDb.db, now: () => T0 },
    );
    const pauseOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: draftToolRuntime(projectId),
      registry: createDefaultToolRegistry(),
      config: config(),
      owner: "worker-chat-ask",
      clock: () => T0,
    });
    expect(pauseOutcome.kind).toBe("waiting_approval");
    expect(await getProject(projectId)).toMatchObject({
      title: "原始标题",
      body: "这是项目正文内容。",
    });

    const paused = await getProjectChatState(projectId, {
      db: testDb.db,
      now: T0,
      env: { MODEL_PROVIDER: "fake" },
    });
    expect(paused).not.toBeNull();
    expect(paused?.model.valid).toBe(true);
    expect(paused?.runs).toHaveLength(1);
    const pausedRun = paused!.runs[0]!;
    expect(pausedRun).toMatchObject({
      id: created.runId,
      status: "waiting_approval",
      permissionMode: "ask",
    });
    expect(pausedRun.messages.map((message) => [message.role, message.content])).toEqual([
      ["user", "请写一篇关于早起的母稿"],
      ["assistant", "好的，我来整理母稿。"],
    ]);
    expect(pausedRun.toolSteps[0]).toMatchObject({
      name: "save_master_draft",
      status: "waiting_approval",
    });
    expect(pausedRun.approvals).toHaveLength(1);
    expect(pausedRun.approvals[0]).toMatchObject({
      status: "pending",
      toolName: "save_master_draft",
      arguments: {
        projectId,
        title: "早起的三件事",
        body: "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。",
      },
    });
    expect(pausedRun.lastEventSeq).toBeGreaterThan(0);

    approveApproval(testDb.db, {
      runId: created.runId,
      approvalId: pausedRun.approvals[0]!.id,
      now: new Date(T0.getTime() + 1000),
    });
    const resumeOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: createFakeModelRuntime({
        responses: [fauxAssistantMessage("已保存为母稿。")],
      }),
      registry: createDefaultToolRegistry(),
      config: config(),
      owner: "worker-chat-ask-resume",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(resumeOutcome.kind).toBe("completed");
    expect(await getProject(projectId)).toMatchObject({
      title: "早起的三件事",
      body: "第一，早睡。\n第二，少看手机。\n第三，固定起床时间。",
    });

    const done = await getProjectChatState(projectId, {
      db: testDb.db,
      now: new Date(T0.getTime() + 3000),
      env: { MODEL_PROVIDER: "fake" },
    });
    const doneRun = done!.runs[0]!;
    expect(doneRun.status).toBe("done");
    expect(doneRun.approvals[0]?.status).toBe("completed");
    expect(doneRun.toolSteps[0]).toMatchObject({
      status: "completed",
      resultSummary: "已更新母稿「早起的三件事」",
    });
    expect(doneRun.messages.at(-1)).toMatchObject({
      role: "assistant",
      content: "已保存为母稿。",
    });
    expect(doneRun.lastEventSeq).toBeGreaterThan(pausedRun.lastEventSeq);

    const call = testDb.db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.runId, created.runId))
      .get();
    expect(call).toMatchObject({
      toolName: "save_master_draft",
      riskLevel: "write",
      status: "completed",
    });
    expect(call?.resultJson).not.toBeNull();
    const approvalRow = testDb.db
      .select()
      .from(approvals)
      .where(eq(approvals.runId, created.runId))
      .get();
    expect(approvalRow?.status).toBe("completed");
    const eventTypes = listRunEvents(testDb.db, created.runId).map((event) => event.type);
    expect(eventTypes).toEqual(
      expect.arrayContaining([
        "message.user",
        "assistant.delta",
        "assistant.message",
        "tool.started",
        "approval.requested",
        "approval.approved",
        "approval.dispatched",
        "approval.completed",
        "tool.completed",
        "run.completed",
      ]),
    );
  });

  it("Ask 模式拒绝：审批 rejected、母稿不变，Agent 收到拒绝结果后继续完成", async () => {
    const projectId = await testDb.createTestProject("保留标题");
    const created = await createAgentRun(
      { projectId, input: "帮我改写母稿", permissionMode: "ask" },
      { db: testDb.db, now: () => T0 },
    );
    const pauseOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: draftToolRuntime(projectId, {
        title: "不应采用",
        body: "不应写入",
        callId: "call-reject",
      }),
      registry: createDefaultToolRegistry(),
      config: config(),
      owner: "worker-chat-reject",
      clock: () => T0,
    });
    expect(pauseOutcome.kind).toBe("waiting_approval");
    const paused = await getProjectChatState(projectId, {
      db: testDb.db,
      now: T0,
      env: { MODEL_PROVIDER: "fake" },
    });
    const approvalId = paused!.runs[0]!.approvals[0]!.id;
    const rejected = rejectApproval(testDb.db, {
      runId: created.runId,
      approvalId,
      reason: "先不改",
      now: new Date(T0.getTime() + 1000),
    });
    expect(rejected.status).toBe("running");
    expect(rejected.approvals[0]).toMatchObject({
      status: "rejected",
      reason: "先不改",
      message: "用户拒绝：先不改",
    });

    const resumeOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: createFakeModelRuntime({
        responses: [fauxAssistantMessage("已取消保存，母稿保持不变。")],
      }),
      registry: createDefaultToolRegistry(),
      config: config(),
      owner: "worker-chat-reject-resume",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(resumeOutcome.kind).toBe("completed");
    expect(await getProject(projectId)).toMatchObject({
      title: "保留标题",
      body: "这是项目正文内容。",
    });
    const done = await getProjectChatState(projectId, {
      db: testDb.db,
      now: new Date(T0.getTime() + 3000),
      env: { MODEL_PROVIDER: "fake" },
    });
    const run = done!.runs[0]!;
    expect(run.status).toBe("done");
    expect(run.approvals[0]).toMatchObject({
      status: "rejected",
      reason: "先不改",
      message: "用户拒绝：先不改",
    });
    expect(run.toolSteps[0]).toMatchObject({ status: "rejected" });
    expect(run.toolSteps[0]?.resultSummary).toContain("用户拒绝");
    expect(run.messages.at(-1)?.content).toBe("已取消保存，母稿保持不变。");
    const call = testDb.db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.runId, created.runId))
      .get();
    expect(call?.status).toBe("rejected");
  });

  it("Explore 模式：工具被拒绝并给出中文提示，不建审批、不修改母稿", async () => {
    const projectId = await testDb.createTestProject("Explore 项目");
    const created = await createAgentRun(
      { projectId, input: "请修订母稿", permissionMode: "explore" },
      { db: testDb.db, now: () => T0 },
    );
    const runtime = draftToolRuntime(projectId, {
      title: "不应采用",
      body: "不应写入",
      callId: "call-explore",
    });
    runtime.appendResponses([
      fauxAssistantMessage("当前为 Explore 只读模式，不能保存母稿；母稿未修改。"),
    ]);
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry: createDefaultToolRegistry(),
      config: config(),
      owner: "worker-chat-explore",
      clock: () => T0,
    });
    expect(outcome.kind).toBe("completed");
    expect(await getProject(projectId)).toMatchObject({
      title: "Explore 项目",
      body: "这是项目正文内容。",
    });
    expect(
      testDb.db.select().from(approvals).where(eq(approvals.runId, created.runId)).all(),
    ).toHaveLength(0);
    const state = await getProjectChatState(projectId, {
      db: testDb.db,
      now: T0,
      env: { MODEL_PROVIDER: "fake" },
    });
    const run = state!.runs[0]!;
    expect(run.status).toBe("done");
    expect(run.approvals).toHaveLength(0);
    expect(run.toolSteps[0]).toMatchObject({
      name: "save_master_draft",
      status: "failed",
    });
    expect(run.toolSteps[0]?.resultSummary).toContain("Explore 只读模式");
    expect(run.messages.at(-1)?.content).toContain("Explore 只读模式");
    const completedEvent = listRunEvents(testDb.db, created.runId).find(
      (event) => event.type === "tool.completed",
    );
    expect(completedEvent?.payload).toMatchObject({
      tool_name: "save_master_draft",
      is_error: true,
      error_message: expect.stringContaining("Explore 只读模式"),
    });
  });

  it("Auto 模式：写工具自动执行，无需审批并更新母稿", async () => {
    const projectId = await testDb.createTestProject("Auto 项目");
    const created = await createAgentRun(
      { projectId, input: "请直接改写母稿", permissionMode: "auto" },
      { db: testDb.db, now: () => T0 },
    );
    const autoRuntime = draftToolRuntime(projectId, {
      title: "自动保存标题",
      body: "自动保存正文",
      callId: "call-auto-2",
    });
    autoRuntime.appendResponses([fauxAssistantMessage("已保存为母稿。")]);
    const completeOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: autoRuntime,
      registry: createDefaultToolRegistry(),
      config: config(),
      owner: "worker-chat-auto-2",
      clock: () => T0,
    });
    expect(completeOutcome.kind).toBe("completed");
    expect(await getProject(projectId)).toMatchObject({
      title: "自动保存标题",
      body: "自动保存正文",
    });
    expect(
      testDb.db.select().from(approvals).where(eq(approvals.runId, created.runId)).all(),
    ).toHaveLength(0);
    const state = await getProjectChatState(projectId, {
      db: testDb.db,
      now: T0,
      env: { MODEL_PROVIDER: "fake" },
    });
    expect(state!.runs[0]).toMatchObject({ status: "done", permissionMode: "auto" });
    expect(state!.runs[0]!.approvals).toHaveLength(0);
    expect(state!.runs[0]!.toolSteps[0]).toMatchObject({
      status: "completed",
      resultSummary: "已更新母稿「自动保存标题」",
    });
  });

  it("取消排队中的运行：状态停止、任务结束且不写工具副作用", async () => {
    const projectId = await testDb.createTestProject("排队取消项目");
    const created = await createAgentRun(
      { projectId, input: "排队中取消", permissionMode: "ask" },
      { db: testDb.db, now: () => T0 },
    );
    const view = cancelRun(testDb.db, { runId: created.runId, now: T0 });
    expect(view).toMatchObject({
      status: "failed",
      errorKind: "cancelled",
      errorMessage: "用户已取消运行。",
    });
    const job = testDb.db
      .select()
      .from(agentJobs)
      .where(eq(agentJobs.runId, created.runId))
      .get();
    expect(job?.status).toBe("done");
    const events = listRunEvents(testDb.db, created.runId);
    expect(events.at(-1)?.type).toBe("run.failed");
    expect(events.at(-1)?.payload).toMatchObject({ error_kind: "cancelled" });
    expect(
      testDb.db.select().from(toolCalls).where(eq(toolCalls.runId, created.runId)).all(),
    ).toHaveLength(0);
    expect(await getProject(projectId)).toMatchObject({ title: "排队取消项目" });
  });
});

describe("项目对话接口与降级状态", () => {
  it("项目不存在返回 404；存在时返回最近运行、模型摘要与 Worker 可用性", async () => {
    const missing = await chatRequest("missing-project");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "内容项目不存在。" });

    const projectId = await testDb.createTestProject("接口项目");
    const run = await createAgentRun(
      { projectId, input: "接口测试消息", permissionMode: "explore" },
      { db: testDb.db },
    );
    touchWorkerHeartbeat(testDb.db, "worker-api-test");
    const response = await chatRequest(projectId);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as Awaited<
      ReturnType<typeof getProjectChatState>
    >;
    expect(body).toMatchObject({
      projectId,
      model: { valid: true },
      worker: { available: true, message: null },
    });
    expect(body?.runs[0]).toMatchObject({
      id: run.runId,
      input: "接口测试消息",
      permissionMode: "explore",
    });
    expect(body?.runs[0]?.messages[0]).toMatchObject({
      role: "user",
      content: "接口测试消息",
    });
  });

  it("模型未配置时返回中文配置错误；Worker 心跳过期后标记不可用", async () => {
    const projectId = await testDb.createTestProject("降级项目");
    const invalidModel = await getProjectChatState(projectId, {
      db: testDb.db,
      env: { MODEL_PROVIDER: "openai-compatible" },
      now: T0,
    });
    expect(invalidModel?.model.valid).toBe(false);
    expect(invalidModel?.model.error).toContain("缺少环境变量");
    expect(invalidModel?.model.error).toContain("OPENAI_BASE_URL");
    expect(invalidModel?.worker.available).toBe(false);
    expect(invalidModel?.worker.message).toContain("Worker 未启动");

    touchWorkerHeartbeat(testDb.db, "worker-stale", T0);
    const alive = await getProjectChatState(projectId, {
      db: testDb.db,
      env: { MODEL_PROVIDER: "fake" },
      now: new Date(T0.getTime() + 1000),
    });
    expect(alive?.worker.available).toBe(true);
    expect(alive?.model.valid).toBe(true);
    const stale = await getProjectChatState(projectId, {
      db: testDb.db,
      env: { MODEL_PROVIDER: "fake" },
      now: new Date(T0.getTime() + 31_000),
    });
    expect(stale?.worker.available).toBe(false);
  });
});
