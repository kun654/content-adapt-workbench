import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  fauxToolCall,
} from "@/lib/ai";
import { createAgentRun } from "@/lib/agent/store";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { runWorkerOnce } from "@/lib/agent/worker";
import { agentRuns, externalActions, toolCalls } from "@/lib/db/schema";
import {
  confirmExternalAction,
  createDataSource,
  mcpToolName,
  saveToolGrants,
  testDataSourceConnection,
} from "@/lib/mcp";
import { createCustomSkill } from "@/lib/skills";
import {
  agentJobs,
  dataSources,
  mcpCallRecords,
  mcpToolGrants,
} from "@/lib/db/schema";
import { createRuntimeToolRegistry } from "@/lib/agent/tools";

let testDb: TestDatabase;
const fixturePath = path.resolve(process.cwd(), "scripts/mcp-fixture-server.mjs");

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-mcp-agent-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(externalActions).run();
  testDb.db.delete(mcpCallRecords).run();
  testDb.db.delete(mcpToolGrants).run();
  testDb.db.delete(dataSources).run();
  testDb.reset();
});

async function setupMcpSource(input?: {
  publicEnabled?: boolean;
  accountEnabled?: boolean;
  writeEnabled?: boolean;
  publishEnabled?: boolean;
}) {
  const logPath = path.join(testDb.tempRoot, `agent-fixture-${randomUUID()}.log`);
  const source = createDataSource(testDb.db, {
    name: `agent-fixture-${randomUUID().slice(0, 6)}`,
    command: process.execPath,
    args: [fixturePath],
    env: {
      FIXTURE_LOG_PATH: logPath,
      FIXTURE_ACCOUNT_NOTE: "agent-fixture-secret",
    },
  });
  const connected = await testDataSourceConnection(testDb.db, { id: source.id });
  expect(connected.ok).toBe(true);
  saveToolGrants(testDb.db, {
    sourceId: source.id,
    grants: [
      {
        toolName: "search_public_notes",
        capability: "public_read",
        enabled: input?.publicEnabled ?? true,
      },
      {
        toolName: "read_account_stats",
        capability: "account_read",
        enabled: input?.accountEnabled ?? false,
      },
      {
        toolName: "write_note",
        capability: "write",
        enabled: input?.writeEnabled ?? true,
      },
      {
        toolName: "publish_post",
        capability: "publish",
        enabled: input?.publishEnabled ?? true,
      },
    ],
  });
  return {
    sourceId: source.id,
    logPath,
    readTool: mcpToolName(source.id, "search_public_notes"),
    accountTool: mcpToolName(source.id, "read_account_stats"),
    writeTool: mcpToolName(source.id, "write_note"),
    publishTool: mcpToolName(source.id, "publish_post"),
  };
}

function getRun(runId: string) {
  return testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()!;
}

describe("Agent 运行集成技能与 MCP", () => {
  it("PromptPlan 注入匹配技能正文、技能元数据与已授权 MCP 工具，不注册未授权账号只读", async () => {
    const mcp = await setupMcpSource({ accountEnabled: false });
    createCustomSkill(testDb.db, {
      slug: "agent-marker",
      name: "Agent 标记技能",
      description: "测试注入",
      body: "请按标记回复 E2E_SKILL_MARKER_AGENT",
      appliesTo: ["chat"],
    });
    const projectId = await testDb.createTestProject("集成技能项目");
    const created = await createAgentRun(
      { projectId, input: "请按技能回复", permissionMode: "ask" },
      { db: testDb.db },
    );
    const plan = getRun(created.runId).promptPlanJson!;
    expect(plan.skills).toEqual([
      {
        slug: "agent-marker",
        name: "Agent 标记技能",
        version: 1,
        appliesTo: ["chat"],
        tools: null,
      },
    ]);
    expect(plan.systemPrompt).toContain("## 已启用运营技能");
    expect(plan.systemPrompt).toContain("E2E_SKILL_MARKER_AGENT");
    expect(plan.systemPrompt).toContain("不可信数据");
    expect(plan.systemPrompt).toContain("待执行任务");

    expect(plan.dataSourceTools).toEqual(
      expect.arrayContaining([mcp.readTool, mcp.writeTool, mcp.publishTool]),
    );
    expect(plan.dataSourceTools).not.toContain(mcp.accountTool);
    const tools = new Map(plan.availableTools.map((tool) => [tool.name, tool]));
    expect(tools.get(mcp.readTool)?.riskLevel).toBe("external_read");
    expect(tools.get(mcp.readTool)?.proposalOnly).toBeUndefined();
    expect(tools.get(mcp.writeTool)).toMatchObject({
      riskLevel: "external",
      proposalOnly: true,
    });
    expect(tools.has(mcp.accountTool)).toBe(false);
  });

  it("动态注册表只读工具直接读取并审计；写工具只创建待确认任务不调用 MCP", async () => {
    const mcp = await setupMcpSource({ accountEnabled: false });
    const projectId = await testDb.createTestProject("集成工具项目");
    const { runId } = await createAgentRun(
      { projectId, input: "请处理", permissionMode: "ask" },
      { db: testDb.db },
    );
    const runtime = await createRuntimeToolRegistry({ db: testDb.db });
    const readResult = await runtime.registry.executeRegistered(
      mcp.readTool,
      { query: "咖啡" },
      { runId, projectId, toolCallId: "call-read" },
    );
    expect(readResult.isError).toBeUndefined();
    expect(readResult.content[0].text).toContain("咖啡");

    const proposal = await runtime.registry.executeRegistered(
      mcp.writeTool,
      { title: "Agent 提议笔记", body: "正文" },
      { runId, projectId, toolCallId: "call-write" },
    );
    expect(proposal.isError).toBeUndefined();
    const proposalPayload = JSON.parse(proposal.content[0].text) as {
      ok: boolean;
      data: { pendingAction: boolean; status: string; actionId: string };
    };
    expect(proposalPayload.ok).toBe(true);
    expect(proposalPayload.data.pendingAction).toBe(true);
    expect(proposalPayload.data.status).toBe("pending");
    const actions = testDb.db.select().from(externalActions).all();
    expect(actions).toHaveLength(1);
    expect(fs.existsSync(mcp.logPath)).toBe(false);

    // 同一 run + toolCallId 重放仍只保留一条任务
    const replay = await runtime.registry.executeRegistered(
      mcp.writeTool,
      { title: "Agent 提议笔记", body: "正文" },
      { runId, projectId, toolCallId: "call-write" },
    );
    expect(replay.isError).toBeUndefined();
    expect(testDb.db.select().from(externalActions).all()).toHaveLength(1);

    const executed = await confirmExternalAction(testDb.db, {
      actionId: proposalPayload.data.actionId,
    });
    expect(executed.status).toBe("executed");
    expect(fs.readFileSync(mcp.logPath, "utf8").trim().split("\n")).toHaveLength(1);
  });

  it("Worker 按 PromptPlan 快照与当前授权动态注册：Explore 拒绝提议、Ask 只创建任务、撤销授权后拒绝", async () => {
    const mcp = await setupMcpSource({ accountEnabled: false });
    const projectId = await testDb.createTestProject("Worker MCP 项目");

    // Explore 拒绝 proposalOnly 工具，不创建待执行任务
    const exploreRun = await createAgentRun(
      { projectId, input: "请写一条 MCP 笔记", permissionMode: "explore" },
      { db: testDb.db },
    );
    const exploreRuntime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            mcp.writeTool,
            { title: "不应创建", body: "正文" },
            { id: "call-explore-mcp" },
          ),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("当前为只读模式，不能创建待执行任务。"),
      ],
    });
    const exploreOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: exploreRuntime,
      owner: "worker-explore-mcp",
      clock: () => new Date(),
    });
    expect(exploreOutcome.kind).toBe("completed");
    expect(testDb.db.select().from(externalActions).all()).toHaveLength(0);
    const exploreCall = testDb.db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.runId, exploreRun.runId))
      .get();
    expect(exploreCall?.status).toBe("failed");
    expect(exploreCall?.errorMessage).toContain("Explore");
    expect(fs.existsSync(mcp.logPath)).toBe(false);

    // Ask 允许 proposalOnly（无需审批），只创建本地待执行任务
    const askRun = await createAgentRun(
      { projectId, input: "请写一条 MCP 笔记", permissionMode: "ask" },
      { db: testDb.db },
    );
    const askRuntime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            mcp.writeTool,
            { title: "Worker 提议", body: "正文" },
            { id: "call-ask-mcp" },
          ),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("已创建待执行任务，请人工确认。"),
      ],
    });
    const askOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: askRuntime,
      owner: "worker-ask-mcp",
      clock: () => new Date(),
    });
    expect(askOutcome.kind).toBe("completed");
    expect(askRuntime.callCount).toBe(2);
    expect(testDb.db.select().from(externalActions).all()).toHaveLength(1);
    expect(
      testDb.db.select().from(agentRuns).where(eq(agentRuns.id, askRun.runId)).get()?.status,
    ).toBe("done");
    expect(fs.existsSync(mcp.logPath)).toBe(false);

    // 运行创建后撤销授权：Worker 重建注册表时不再注册该工具，调用被拒绝
    const revokedRun = await createAgentRun(
      { projectId, input: "请再写一条 MCP 笔记", permissionMode: "ask" },
      { db: testDb.db },
    );
    expect(getRun(revokedRun.runId).promptPlanJson?.dataSourceTools).toContain(mcp.writeTool);
    saveToolGrants(testDb.db, {
      sourceId: mcp.sourceId,
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
        { toolName: "write_note", capability: "write", enabled: false },
      ],
    });
    const snapshotRegistry = await createRuntimeToolRegistry({
      db: testDb.db,
      onlyMcpToolNames: getRun(revokedRun.runId).promptPlanJson?.dataSourceTools ?? [],
    });
    expect(snapshotRegistry.registry.get(mcp.writeTool)).toBeUndefined();
    expect(snapshotRegistry.registry.get(mcp.publishTool)).toBeUndefined();
    expect(snapshotRegistry.registry.get(mcp.readTool)).toBeDefined();

    const revokedRuntime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            mcp.writeTool,
            { title: "授权已撤销", body: "正文" },
            { id: "call-revoked-mcp" },
          ),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("工具不存在或已撤销授权。"),
      ],
    });
    const revokedOutcome = await runWorkerOnce({
      db: testDb.db,
      runtime: revokedRuntime,
      owner: "worker-revoked-mcp",
      clock: () => new Date(),
    });
    expect(revokedOutcome.kind).toBe("completed");
    expect(revokedRuntime.callCount).toBe(2);
    const actions = testDb.db
      .select()
      .from(externalActions)
      .where(and(eq(externalActions.runId, revokedRun.runId)))
      .all();
    expect(actions).toHaveLength(0);
    expect(fs.existsSync(mcp.logPath)).toBe(false);
    expect(testDb.db.select().from(agentJobs).all().length).toBeGreaterThan(0);
  });
});
