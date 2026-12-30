import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { GET as defaultChatRoute } from "@/app/api/chat/route";
import { createFakeModelRuntime, fauxAssistantMessage, fauxText, fauxToolCall } from "@/lib/ai";
import { agentRuns, approvals, memoryEntries } from "@/lib/db/schema";
import { createManualMemory, listMemoryEntries } from "@/lib/memory/entries";
import { buildMemoryPromptContext } from "@/lib/memory/prompt-injection";
import { getXrayRunDetail, listXrayRuns } from "@/lib/observability";
import { approveApproval, getRunStatusView } from "./approvals";
import { getDefaultChatState, getProjectChatState } from "./chat";
import { DEFAULT_AGENT_CONFIG, type AgentConfig } from "./config";
import { listRunEvents } from "./events";
import { buildPromptPlan, AGENT_SYSTEM_RULES } from "./prompt-plan";
import { createAgentRun } from "./store";
import { createConversationToolRegistry } from "./tools";
import { runWorkerOnce } from "./worker";
import { setupTestDatabase, type TestDatabase } from "@/test/database";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-agent-default-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
  testDb.db.delete(approvals).run();
  testDb.db.delete(agentRuns).run();
  testDb.db.delete(memoryEntries).run();
});

const T0 = new Date("2026-12-30T10:00:00.000Z");

function config(overrides: Partial<AgentConfig> = {}): AgentConfig {
  return { ...DEFAULT_AGENT_CONFIG, ...overrides };
}

type ToolPayload = {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
};

function parsePayload(result: { details: unknown }): ToolPayload {
  return result.details as ToolPayload;
}

describe("默认会话创建与 PromptPlan", () => {
  it("缺省或 null projectId 创建无项目运行，不注册项目业务工具", async () => {
    const created = await createAgentRun(
      { input: "你好，聊聊选题思路", permissionMode: "ask" },
      { db: testDb.db, now: () => T0 },
    );
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, created.runId)).get();
    expect(run).toMatchObject({ projectId: null, input: "你好，聊聊选题思路" });
    const plan = run?.promptPlanJson;
    expect(plan?.projectSummary).toContain("默认会话");
    expect(plan?.systemPrompt).toContain("默认会话");
    expect(plan?.systemPrompt).not.toContain("## 当前项目");
    expect(plan?.systemRules).toContain(AGENT_SYSTEM_RULES);
    expect(plan?.availableTools.map((tool) => tool.name)).toEqual([
      "save_memory",
      "update_memory",
      "forget_memory",
      "search_memories",
      "update_style_preferences",
    ]);
    const queued = listRunEvents(testDb.db, created.runId).find(
      (event) => event.type === "run.queued",
    );
    expect(queued?.payload).toMatchObject({ project_id: null });

    const explicitNull = await createAgentRun(
      { projectId: null, input: "第二条默认消息" },
      { db: testDb.db, now: () => T0 },
    );
    const second = testDb.db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, explicitNull.runId))
      .get();
    expect(second?.projectId).toBeNull();
  });

  it("buildPromptPlan 支持无项目并声明不能修改项目数据", () => {
    const plan = buildPromptPlan({
      project: null,
      tools: [],
      messages: [],
      now: T0.getTime(),
    });
    expect(plan.projectSummary).toBe("默认会话（未绑定任何内容项目）。");
    expect(plan.systemPrompt).toContain("## 当前会话");
    expect(plan.systemPrompt).toContain("不要调用或声称已修改项目");
  });
});

describe("默认会话记忆与工具作用域", () => {
  it("拒绝项目级记忆写入/检索/修改，只检索全局记忆且 Prompt 只注入全局记忆", async () => {
    const projectId = await testDb.createTestProject("项目 A");
    const globalMemory = await createManualMemory(
      {
        scope: "global",
        kind: "fact",
        content: "默认会话全局记忆关键词",
        idempotency_key: "global-1",
      },
      { db: testDb.db, now: T0 },
    );
    const projectMemory = await createManualMemory(
      {
        scope: "project",
        projectId,
        kind: "fact",
        content: "项目专属记忆关键词",
        idempotency_key: "project-1",
      },
      { db: testDb.db, now: T0 },
    );
    expect(globalMemory.ok && projectMemory.ok).toBe(true);
    const projectMemoryId =
      projectMemory.ok && projectMemory.entry ? projectMemory.entry.id : "";

    const registry = createConversationToolRegistry();
    const context = { runId: "run-default", projectId: "", toolCallId: "call-1" };

    const saveProject = await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId,
        kind: "fact",
        content: "默认会话不应写入项目记忆",
        idempotency_key: "default-save-project",
      },
      context,
    );
    expect(parsePayload(saveProject)).toMatchObject({
      ok: false,
      error: { code: "validation_error" },
    });

    const saveGlobal = await registry.executeRegistered(
      "save_memory",
      {
        scope: "global",
        kind: "decision",
        content: "默认会话可以保存全局记忆",
        idempotency_key: "default-save-global",
      },
      context,
    );
    expect(parsePayload(saveGlobal)).toMatchObject({ ok: true });

    const searchProject = await registry.executeRegistered(
      "search_memories",
      { query: "记忆", scope: "project" },
      context,
    );
    expect(parsePayload(searchProject)).toMatchObject({
      ok: false,
      error: { code: "validation_error" },
    });

    const searchDefault = await registry.executeRegistered(
      "search_memories",
      { query: "记忆关键词" },
      context,
    );
    const searchPayload = parsePayload(searchDefault);
    expect(searchPayload.ok).toBe(true);
    const memories = searchPayload.data?.memories as Array<{ content: string; scope: string }>;
    expect(memories.every((memory) => memory.scope === "global")).toBe(true);
    expect(memories.some((memory) => memory.content.includes("默认会话全局记忆关键词"))).toBe(
      true,
    );
    expect(memories.some((memory) => memory.content.includes("项目专属记忆关键词"))).toBe(
      false,
    );

    const forgetProject = await registry.executeRegistered(
      "forget_memory",
      {
        memoryId: projectMemoryId,
        expectedRevision: 1,
        idempotency_key: "default-forget-project",
      },
      context,
    );
    expect(parsePayload(forgetProject)).toMatchObject({
      ok: false,
      error: { code: "project_out_of_scope" },
    });

    const promptContext = await buildMemoryPromptContext({
      query: "记忆关键词",
      now: T0,
      db: testDb.db,
    });
    expect(promptContext.memoriesText).toContain("默认会话全局记忆关键词");
    expect(promptContext.memoriesText).not.toContain("项目专属记忆关键词");
  });
});

describe("默认会话 Worker、审批与状态投影", () => {
  it("Worker 用会话级注册表完成运行，全局 save_memory 审批通过后落库", async () => {
    const created = await createAgentRun(
      { input: "请记住我喜欢口语化表达", permissionMode: "ask" },
      { db: testDb.db, now: () => T0 },
    );
    let firstPrompt = "";
    const runtime = createFakeModelRuntime({
      responses: [
        (context) => {
          firstPrompt = JSON.stringify(context);
          return fauxAssistantMessage(
            [
              fauxText("好的，我来记住。"),
              fauxToolCall(
                "save_memory",
                {
                  scope: "global",
                  kind: "decision",
                  content: "用户喜欢口语化表达",
                  idempotency_key: "default-memory-1",
                },
                { id: "call-memory-1" },
              ),
            ],
            { stopReason: "toolUse" },
          );
        },
      ],
    });
    const paused = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: config(),
      owner: "worker-default-ask",
      clock: () => T0,
    });
    expect(paused.kind).toBe("waiting_approval");
    expect(firstPrompt).toContain("save_memory");
    expect(firstPrompt).not.toContain("get_project_summary");
    expect(firstPrompt).toContain("默认会话");

    const approvalRow = testDb.db
      .select()
      .from(approvals)
      .where(eq(approvals.runId, created.runId))
      .get()!;
    expect(approvalRow.toolName).toBe("save_memory");
    const statusView = getRunStatusView(testDb.db, created.runId, T0);
    expect(statusView?.projectId).toBeNull();

    approveApproval(testDb.db, {
      runId: created.runId,
      approvalId: approvalRow.id,
      now: new Date(T0.getTime() + 1000),
    });
    const resumed = await runWorkerOnce({
      db: testDb.db,
      runtime: createFakeModelRuntime({
        responses: [fauxAssistantMessage("已记住你喜欢口语化表达。")],
      }),
      config: config(),
      owner: "worker-default-ask-resume",
      clock: () => new Date(T0.getTime() + 2000),
    });
    expect(resumed.kind).toBe("completed");

    const entries = await listMemoryEntries({}, { db: testDb.db });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      scope: "global",
      projectId: null,
      source: "agent",
      content: "用户喜欢口语化表达",
    });
  });

  it("默认会话状态接口只返回无项目运行且无项目自动记忆，不影响项目会话", async () => {
    const projectId = await testDb.createTestProject("项目 B");
    const projectRun = await createAgentRun(
      { projectId, input: "项目消息" },
      { db: testDb.db, now: () => T0 },
    );
    const defaultRun = await createAgentRun(
      { input: "默认消息" },
      { db: testDb.db, now: () => new Date(T0.getTime() + 1000) },
    );

    const state = await getDefaultChatState({ db: testDb.db, now: T0 });
    expect(state.projectId).toBeNull();
    expect(state.runs.map((run) => run.id)).toEqual([defaultRun.runId]);
    expect(state.runs[0]?.messages[0]).toMatchObject({ role: "user", content: "默认消息" });
    expect(state.memories).toEqual([]);

    const response = await defaultChatRoute();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ projectId: null });

    const projectState = await getProjectChatState(projectId, { db: testDb.db, now: T0 });
    expect(projectState?.runs.map((run) => run.id)).toEqual([projectRun.runId]);

    const xrayRuns = listXrayRuns(testDb.db, { now: T0 });
    const defaultSummary = xrayRuns.find((run) => run.id === defaultRun.runId);
    expect(defaultSummary).toMatchObject({ projectId: null, projectTitle: null });
    const detail = getXrayRunDetail(testDb.db, defaultRun.runId, { now: T0 });
    expect(detail?.run).toMatchObject({ projectId: null, projectTitle: null });
  });
});
