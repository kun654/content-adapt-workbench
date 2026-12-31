import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  dataSources,
  externalActions,
  mcpCallRecords,
  mcpToolGrants,
} from "@/lib/db/schema";
import { createAgentRun } from "@/lib/agent/store";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import {
  EXTERNAL_ACTION_TTL_MS,
  McpServiceError,
  callMcpReadTool,
  confirmExternalAction,
  createDataSource,
  deleteDataSource,
  listActiveMcpTools,
  listDataSources,
  listExternalActions,
  proposeExternalAction,
  redactMcpMessage,
  rejectExternalAction,
  saveToolGrants,
  setDataSourceEnabled,
  suggestCapability,
  testDataSourceConnection,
  updateDataSource,
  validateMcpConfig,
} from "./index";

let testDb: TestDatabase;
const fixturePath = path.resolve(process.cwd(), "scripts/mcp-fixture-server.mjs");

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-mcp-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(externalActions).run();
  testDb.db.delete(mcpCallRecords).run();
  testDb.db.delete(mcpToolGrants).run();
  testDb.db.delete(dataSources).run();
});

const SECRET = "fixture-super-secret-value";

function fixtureConfig(extraEnv: Record<string, string> = {}) {
  const logPath = path.join(testDb.tempRoot, `fixture-${randomUUID()}.log`);
  return {
    name: `fixture-${randomUUID().slice(0, 6)}`,
    command: process.execPath,
    args: [fixturePath],
    env: {
      FIXTURE_LOG_PATH: logPath,
      FIXTURE_ACCOUNT_NOTE: SECRET,
      ...extraEnv,
    },
    logPath,
  };
}

async function createConnectedFixture(input?: {
  name?: string;
  extraEnv?: Record<string, string>;
  grants?: Array<{ toolName: string; capability: string; enabled: boolean }>;
}) {
  const config = fixtureConfig(input?.extraEnv);
  const created = createDataSource(testDb.db, {
    name: input?.name ?? config.name,
    command: config.command,
    args: config.args,
    env: config.env,
  });
  const testResult = await testDataSourceConnection(testDb.db, { id: created.id });
  expect(testResult.ok).toBe(true);
  if (input?.grants) {
    saveToolGrants(testDb.db, { sourceId: created.id, grants: input.grants });
  }
  return { sourceId: created.id, logPath: config.logPath, config };
}

function callRecordRows() {
  return testDb.db.select().from(mcpCallRecords).all();
}

describe("MCP 配置与公开视图", () => {
  it("校验配置并只暴露 env 键名，不泄露 env 值；编辑名称保留原 env", () => {
    expect(() =>
      validateMcpConfig({ transport: "stdio", command: "", args: [], env: {} }),
    ).toThrow(/启动命令/);
    expect(() =>
      validateMcpConfig({
        transport: "stdio",
        command: "node",
        args: [],
        env: { NODE_OPTIONS: "--require=x" },
      }),
    ).toThrow(/NODE_OPTIONS/);
    expect(() =>
      validateMcpConfig({
        transport: "http",
        command: "node",
        args: [],
        env: {},
      }),
    ).toThrow(/stdio/);

    const created = createDataSource(testDb.db, {
      name: "secret-source",
      command: process.execPath,
      args: [fixturePath],
      env: { API_TOKEN: SECRET, OTHER_KEY: "another-value" },
    });
    expect(created.envKeys).toEqual(["API_TOKEN", "OTHER_KEY"]);
    expect(JSON.stringify(created)).not.toContain(SECRET);
    expect(JSON.stringify(listDataSources(testDb.db))).not.toContain(SECRET);

    const renamed = updateDataSource(testDb.db, {
      id: created.id,
      name: "renamed-source",
    });
    expect(renamed.name).toBe("renamed-source");
    expect(renamed.envKeys).toEqual(["API_TOKEN", "OTHER_KEY"]);
    expect(JSON.stringify(renamed)).not.toContain(SECRET);

    // 编辑时 env 留空（不传 env）保持原值，原值未被回显
    updateDataSource(testDb.db, {
      id: created.id,
      command: process.execPath,
      args: [fixturePath],
    });
    const storedAfterBlank = testDb.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.id, created.id))
      .get()!;
    expect(storedAfterBlank.configJson.env).toEqual({
      API_TOKEN: SECRET,
      OTHER_KEY: "another-value",
    });
    updateDataSource(testDb.db, {
      id: created.id,
      env: { API_TOKEN: "replaced-value" },
    });
    const storedAfterReplace = testDb.db
      .select()
      .from(dataSources)
      .where(eq(dataSources.id, created.id))
      .get()!;
    expect(storedAfterReplace.configJson.env).toEqual({ API_TOKEN: "replaced-value" });
    expect(JSON.stringify(updateDataSource(testDb.db, { id: created.id }))).not.toContain(
      "replaced-value",
    );

    expect(() =>
      createDataSource(testDb.db, {
        name: "renamed-source",
        command: process.execPath,
        args: [],
        env: {},
      }),
    ).toThrow(/已存在/);
  });

  it("用途说明与启用状态持久化，删除数据源会清理授权与调用记录", () => {
    const config = fixtureConfig();
    const created = createDataSource(testDb.db, {
      name: "desc-source",
      description: "读取本地笔记",
      command: config.command,
      args: config.args,
      env: config.env,
    });
    expect(created.description).toBe("读取本地笔记");
    expect(created.enabled).toBe(true);
    expect(() =>
      updateDataSource(testDb.db, { id: created.id, description: "长".repeat(301) }),
    ).toThrow(/用途说明/);

    const updated = updateDataSource(testDb.db, {
      id: created.id,
      description: "更新后的说明",
      enabled: false,
    });
    expect(updated.description).toBe("更新后的说明");
    expect(updated.enabled).toBe(false);
    expect(updated.status).toBe("disabled");

    testDb.db.insert(mcpToolGrants).values({
      id: randomUUID(),
      sourceId: created.id,
      toolName: "search_public_notes",
      capability: "public_read",
      enabled: true,
    }).run();
    testDb.db.insert(mcpCallRecords).values({
      id: randomUUID(),
      sourceId: created.id,
      toolName: "search_public_notes",
      capability: "public_read",
      status: "ok",
    }).run();

    const removed = deleteDataSource(testDb.db, { id: created.id });
    expect(removed.name).toBe("desc-source");
    expect(testDb.db.select().from(dataSources).where(eq(dataSources.id, created.id)).get()).toBeUndefined();
    expect(testDb.db.select().from(mcpToolGrants).all()).toHaveLength(0);
    expect(testDb.db.select().from(mcpCallRecords).all()).toHaveLength(0);
    expect(() => deleteDataSource(testDb.db, { id: created.id })).toThrow(McpServiceError);
  });

  it("错误消息脱敏并截断", () => {
    const text = redactMcpMessage(`boom ${SECRET}`, { env: { TOKEN: SECRET } }, 20);
    expect(text).not.toContain(SECRET);
    expect(text.length).toBeLessThanOrEqual(30);
  });
});

describe("MCP 测试连接与工具缓存", () => {
  it("列出工具并保存分类建议；连接失败脱敏并记录错误", async () => {
    const connected = await createConnectedFixture();
    const source = listDataSources(testDb.db).find((item) => item.id === connected.sourceId)!;
    expect(source.status).toBe("connected");
    expect(source.tools.map((tool) => tool.name).sort()).toEqual([
      "publish_post",
      "read_account_stats",
      "search_public_notes",
      "write_note",
    ]);
    expect(JSON.stringify(source)).not.toContain(SECRET);
    expect(source.envKeys).toEqual(["FIXTURE_ACCOUNT_NOTE", "FIXTURE_LOG_PATH"]);

    const byName = new Map(source.tools.map((tool) => [tool.name, tool]));
    expect(suggestCapability(byName.get("search_public_notes")!)).toBe("public_read");
    expect(suggestCapability(byName.get("read_account_stats")!)).toBe("account_read");
    expect(suggestCapability(byName.get("write_note")!)).toBe("write");
    expect(suggestCapability(byName.get("publish_post")!)).toBe("publish");

    const bad = createDataSource(testDb.db, {
      name: "bad-source",
      command: "definitely-missing-mcp-command-xyz",
      args: [],
      env: { TOKEN: SECRET },
    });
    const failed = await testDataSourceConnection(testDb.db, { id: bad.id });
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.message).not.toContain(SECRET);
    }
    const badSource = listDataSources(testDb.db).find((item) => item.id === bad.id)!;
    expect(badSource.status).toBe("error");
    expect(badSource.lastError).toBeTruthy();
    expect(badSource.lastError).not.toContain(SECRET);

    // 修改配置会清空工具缓存与旧授权
    saveToolGrants(testDb.db, {
      sourceId: connected.sourceId,
      grants: [{ toolName: "search_public_notes", capability: "public_read", enabled: true }],
    });
    const updated = updateDataSource(testDb.db, {
      id: connected.sourceId,
      args: [fixturePath, "--changed"],
    });
    expect(updated.tools).toEqual([]);
    expect(updated.grants).toEqual([]);
    expect(updated.status).toBe("untested");
  });
});

describe("MCP 只读调用授权、审计与限流", () => {
  it("公开只读默认放行需保存授权；账号只读未开启拒绝、开启后可用；非法参数不调用 MCP", async () => {
    const { sourceId } = await createConnectedFixture({
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
        { toolName: "read_account_stats", capability: "account_read", enabled: false },
      ],
    });

    const ok = await callMcpReadTool(testDb.db, {
      sourceId,
      toolName: "search_public_notes",
      args: { query: "咖啡" },
    });
    expect(ok.isError).toBe(false);
    expect(ok.text).toContain("咖啡");
    expect(ok.truncated).toBe(false);
    expect(callRecordRows().at(-1)).toMatchObject({
      toolName: "search_public_notes",
      capability: "public_read",
      status: "ok",
    });

    // 子进程不继承工作台环境变量（仅安全默认环境 + 配置 env）
    const previousLeak = process.env.WORKBENCH_LEAK_TEST;
    const previousKey = process.env.OPENAI_API_KEY;
    process.env.WORKBENCH_LEAK_TEST = "should-not-leak";
    process.env.OPENAI_API_KEY = "workbench-model-key-should-not-leak";
    try {
      const leakCheck = await callMcpReadTool(testDb.db, {
        sourceId,
        toolName: "search_public_notes",
        args: { query: "__leak_check__" },
      });
      expect(leakCheck.text).toContain('"hasWorkbenchLeakEnv":false');
      expect(leakCheck.text).toContain('"hasModelApiKeyEnv":false');
    } finally {
      if (previousLeak === undefined) delete process.env.WORKBENCH_LEAK_TEST;
      else process.env.WORKBENCH_LEAK_TEST = previousLeak;
      if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previousKey;
    }

    await expect(
      callMcpReadTool(testDb.db, {
        sourceId,
        toolName: "read_account_stats",
        args: {},
      }),
    ).rejects.toMatchObject({ code: "not_granted" });

    await expect(
      callMcpReadTool(testDb.db, {
        sourceId,
        toolName: "search_public_notes",
        args: { query: 123 },
      }),
    ).rejects.toMatchObject({ code: "validation_error" });
    const countBefore = callRecordRows().length;

    saveToolGrants(testDb.db, {
      sourceId,
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
        { toolName: "read_account_stats", capability: "account_read", enabled: true },
      ],
    });
    const account = await callMcpReadTool(testDb.db, {
      sourceId,
      toolName: "read_account_stats",
      args: {},
    });
    expect(account.text).toContain('"envConfigured":true');
    expect(account.text).not.toContain(SECRET);
    expect(callRecordRows().length).toBe(countBefore + 1);

    // 未授权为只读能力的写工具不能直接调用
    await expect(
      callMcpReadTool(testDb.db, {
        sourceId,
        toolName: "write_note",
        args: { title: "a", body: "b" },
      }),
    ).rejects.toMatchObject({ code: "not_granted" });

    // 停用数据源后拒绝调用
    setDataSourceEnabled(testDb.db, { id: sourceId, enabled: false });
    await expect(
      callMcpReadTool(testDb.db, {
        sourceId,
        toolName: "search_public_notes",
        args: { query: "咖啡" },
      }),
    ).rejects.toMatchObject({ code: "disabled" });
  });

  it("持久化滑动窗口限流：公开 60/账号 20 可由环境变量覆盖，超限不调用 MCP", async () => {
    const { sourceId } = await createConnectedFixture({
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
        { toolName: "read_account_stats", capability: "account_read", enabled: true },
      ],
    });
    const env = { MCP_PUBLIC_READ_RATE_LIMIT: "2", MCP_ACCOUNT_READ_RATE_LIMIT: "1" };
    for (let i = 0; i < 2; i += 1) {
      const result = await callMcpReadTool(
        testDb.db,
        { sourceId, toolName: "search_public_notes", args: { query: `q${i}` } },
        { env },
      );
      expect(result.isError).toBe(false);
    }
    await expect(
      callMcpReadTool(
        testDb.db,
        { sourceId, toolName: "search_public_notes", args: { query: "q2" } },
        { env },
      ),
    ).rejects.toMatchObject({ code: "rate_limited" });
    const records = callRecordRows().filter((row) => row.toolName === "search_public_notes");
    expect(records.map((row) => row.status)).toEqual(["ok", "ok", "rate_limited"]);
    expect(records.at(-1)?.durationMs).toBe(0);

    await callMcpReadTool(
      testDb.db,
      { sourceId, toolName: "read_account_stats", args: {} },
      { env },
    );
    await expect(
      callMcpReadTool(
        testDb.db,
        { sourceId, toolName: "read_account_stats", args: {} },
        { env },
      ),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("MCP 返回 isError / 结果截断 / 超时 / 抛错脱敏，并写审计记录", async () => {
    const { sourceId, logPath } = await createConnectedFixture({
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
      ],
      extraEnv: { FIXTURE_SLOW_MS: "700" },
    });
    const isError = await callMcpReadTool(testDb.db, {
      sourceId,
      toolName: "search_public_notes",
      args: { query: "x", mode: "error" },
    });
    expect(isError.isError).toBe(true);
    expect(callRecordRows().at(-1)?.status).toBe("error");

    const large = await callMcpReadTool(testDb.db, {
      sourceId,
      toolName: "search_public_notes",
      args: { query: "x", mode: "large" },
    });
    expect(large.truncated).toBe(true);
    expect(Buffer.byteLength(large.text, "utf8")).toBeLessThan(33_000);
    expect(large.text).toContain("结果已截断");

    let throwOutcome;
    try {
      throwOutcome = await callMcpReadTool(
        testDb.db,
        { sourceId, toolName: "search_public_notes", args: { query: "__throw__" } },
        { env: { MCP_TIMEOUT_MS: "2000" } },
      );
    } catch (error) {
      expect(error).toBeInstanceOf(McpServiceError);
      const serviceError = error as McpServiceError;
      expect(serviceError.code).toBe("tool_error");
      expect(serviceError.message).not.toContain(SECRET);
      throwOutcome = { isError: true, truncated: false, text: serviceError.message };
    }
    expect(throwOutcome.isError || throwOutcome.text.includes("***")).toBeTruthy();
    expect(throwOutcome.text).not.toContain(SECRET);
    expect(callRecordRows().at(-1)?.status).toBe("error");
    expect(callRecordRows().at(-1)?.errorMessage).not.toContain(SECRET);

    await expect(
      callMcpReadTool(
        testDb.db,
        { sourceId, toolName: "search_public_notes", args: { query: "slow", mode: "slow" } },
        { env: { MCP_TIMEOUT_MS: "120" } },
      ),
    ).rejects.toMatchObject({ code: "timeout" });
    expect(callRecordRows().at(-1)?.status).toBe("timeout");
    expect(fs.existsSync(logPath)).toBe(false);
  });
});

describe("MCP 写入/发布待执行任务", () => {
  async function setupWriteFixture() {
    const fixture = await createConnectedFixture({
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
        { toolName: "write_note", capability: "write", enabled: true },
        { toolName: "publish_post", capability: "publish", enabled: true },
      ],
      extraEnv: { FIXTURE_SLOW_MS: "700" },
    });
    const projectId = await testDb.createTestProject("MCP 任务项目");
    const run = await createAgentRun({ projectId, input: "MCP 任务测试" }, { db: testDb.db });
    return { ...fixture, projectId, runId: run.runId };
  }

  function propose(
    sourceId: string,
    context: { projectId: string; runId: string },
    toolName: "write_note" | "publish_post",
    toolCallId: string,
    args: Record<string, unknown>,
    now?: Date,
  ) {
    return proposeExternalAction(testDb.db, {
      sourceId,
      toolName,
      projectId: context.projectId,
      runId: context.runId,
      toolCallId,
      args,
      now,
    });
  }

  it("无项目运行提议外部动作时 projectId 写为 null", async () => {
    const { sourceId, runId } = await setupWriteFixture();
    const { action } = proposeExternalAction(testDb.db, {
      sourceId,
      toolName: "write_note",
      projectId: null,
      runId,
      toolCallId: "call-default",
      args: { title: "默认会话提议", body: "正文" },
    });
    expect(action.projectId).toBeNull();
  });

  it("提议只创建本地任务不调用 MCP；幂等键防重复；确认后只执行一次并落日志", async () => {
    const { sourceId, logPath, projectId, runId } = await setupWriteFixture();
    const args = { title: "MCP 测试笔记", body: "正文" };
    const { action, replayed } = propose(sourceId, { projectId, runId }, "write_note", "call-1", args);
    expect(replayed).toBe(false);
    expect(action).toMatchObject({
      status: "pending",
      capability: "write",
      arguments: args,
      runId,
      projectId,
    });
    expect(fs.existsSync(logPath)).toBe(false);

    const duplicate = propose(sourceId, { projectId, runId }, "write_note", "call-1", args);
    expect(duplicate.replayed).toBe(true);
    expect(duplicate.action.id).toBe(action.id);
    expect(testDb.db.select().from(externalActions).all()).toHaveLength(1);
    expect(() =>
      propose(sourceId, { projectId, runId }, "write_note", "call-1", { title: "不同参数", body: "正文" }),
    ).toThrow(/幂等键冲突/);

    const confirmed = await confirmExternalAction(testDb.db, { actionId: action.id });
    expect(confirmed.status).toBe("executed");
    expect(confirmed.errorMessage).toBeNull();
    expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(1);
    expect(fs.readFileSync(logPath, "utf8")).toContain("MCP 测试笔记");
    await expect(
      confirmExternalAction(testDb.db, { actionId: action.id }),
    ).rejects.toMatchObject({ code: "invalid_state" });
    expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(1);
    expect(
      callRecordRows().filter((row) => row.toolName === "write_note").map((row) => row.status),
    ).toEqual(["ok"]);

    // 发布工具同样只提议，确认后执行一次
    const publish = propose(sourceId, { projectId, runId }, "publish_post", "call-2", { title: "MCP 测试帖子" });
    expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(1);
    const published = await confirmExternalAction(testDb.db, { actionId: publish.action.id });
    expect(published.status).toBe("executed");
    expect(published.capability).toBe("publish");
    const lines = fs.readFileSync(logPath, "utf8").trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("publish_post");
  });

  it("并发确认只执行一次；拒绝后不可确认；过期不可确认", async () => {
    const { sourceId, logPath, projectId, runId } = await setupWriteFixture();
    const { action } = propose(sourceId, { projectId, runId }, "write_note", "call-concurrent", {
      title: "并发笔记",
      body: "正文",
    });
    const results = await Promise.allSettled([
      confirmExternalAction(testDb.db, { actionId: action.id }),
      confirmExternalAction(testDb.db, { actionId: action.id }),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(1);

    const toReject = propose(sourceId, { projectId, runId }, "write_note", "call-reject", {
      title: "被拒绝",
      body: "正文",
    });
    const rejectedAction = rejectExternalAction(testDb.db, { actionId: toReject.action.id });
    expect(rejectedAction.status).toBe("rejected");
    await expect(
      confirmExternalAction(testDb.db, { actionId: toReject.action.id }),
    ).rejects.toMatchObject({ code: "invalid_state" });

    const t0 = new Date("2026-12-29T00:00:00Z");
    const expiring = propose(
      sourceId,
      { projectId, runId },
      "write_note",
      "call-expire",
      { title: "过期任务", body: "正文" },
      t0,
    );
    expect(expiring.action.expiresAt.getTime()).toBe(t0.getTime() + EXTERNAL_ACTION_TTL_MS);
    await expect(
      confirmExternalAction(
        testDb.db,
        { actionId: expiring.action.id },
        { now: new Date(t0.getTime() + EXTERNAL_ACTION_TTL_MS + 1) },
      ),
    ).rejects.toMatchObject({ code: "expired" });
    const expired = listExternalActions(testDb.db, {
      now: new Date(t0.getTime() + EXTERNAL_ACTION_TTL_MS + 2),
    }).find((item) => item.id === expiring.action.id)!;
    expect(expired.status).toBe("expired");
    expect(fs.readFileSync(logPath, "utf8").trim().split("\n")).toHaveLength(1);
  });

  it("授权撤销/停用后确认失败且不调用 MCP；MCP 返回错误记 failed；异常/超时记 uncertain 不重试", async () => {
    const { sourceId, logPath, projectId, runId } = await setupWriteFixture();

    // 撤销授权
    const revoked = propose(sourceId, { projectId, runId }, "write_note", "call-revoked", {
      title: "授权撤销",
      body: "正文",
    });
    saveToolGrants(testDb.db, {
      sourceId,
      grants: [
        { toolName: "search_public_notes", capability: "public_read", enabled: true },
        { toolName: "write_note", capability: "write", enabled: false },
        { toolName: "publish_post", capability: "publish", enabled: true },
      ],
    });
    const revokedResult = await confirmExternalAction(testDb.db, {
      actionId: revoked.action.id,
    });
    expect(revokedResult.status).toBe("failed");
    expect(revokedResult.errorMessage).toContain("授权");
    expect(fs.existsSync(logPath)).toBe(false);

    // 恢复授权后测试错误/异常/超时
    saveToolGrants(testDb.db, {
      sourceId,
      grants: [
        { toolName: "write_note", capability: "write", enabled: true },
      ],
    });
    const failedAction = propose(sourceId, { projectId, runId }, "write_note", "call-fail", {
      title: "__fail__ 任务",
      body: "正文",
    });
    const failedResult = await confirmExternalAction(testDb.db, {
      actionId: failedAction.action.id,
    });
    expect(failedResult.status).toBe("failed");
    expect(failedResult.errorMessage).toContain("fixture write failed");

    const thrown = propose(sourceId, { projectId, runId }, "write_note", "call-throw", {
      title: "__throw__ 任务",
      body: "正文",
    });
    const thrownResult = await confirmExternalAction(testDb.db, {
      actionId: thrown.action.id,
    });
    // 夹具抛出的错误被 SDK 转为 isError 工具结果：记为 failed，且错误消息已脱敏
    expect(thrownResult.status).toBe("failed");
    expect(thrownResult.errorMessage).not.toContain(SECRET);
    expect(thrownResult.errorMessage).toContain("***");
    await expect(
      confirmExternalAction(testDb.db, { actionId: thrown.action.id }),
    ).rejects.toMatchObject({ code: "invalid_state" });

    // 子进程崩溃/连接中断属于调用异常：记为 uncertain，不自动重试
    const crashed = propose(sourceId, { projectId, runId }, "write_note", "call-crash", {
      title: "__crash__ 任务",
      body: "正文",
    });
    const crashedResult = await confirmExternalAction(testDb.db, {
      actionId: crashed.action.id,
    });
    expect(crashedResult.status).toBe("uncertain");
    expect(crashedResult.errorMessage).toContain("结果不确定");
    await expect(
      confirmExternalAction(testDb.db, { actionId: crashed.action.id }),
    ).rejects.toMatchObject({ code: "invalid_state" });

    const slow = propose(sourceId, { projectId, runId }, "write_note", "call-slow", {
      title: "__slow__ 任务",
      body: "正文",
    });
    const slowResult = await confirmExternalAction(
      testDb.db,
      { actionId: slow.action.id },
      { env: { MCP_TIMEOUT_MS: "120" } },
    );
    expect(slowResult.status).toBe("uncertain");
    expect(slowResult.errorMessage).toContain("超时");
    expect(fs.existsSync(logPath)).toBe(false);

    // 未授权写工具不能提议；停用数据源不能提议
    expect(() =>
      propose(sourceId, { projectId, runId }, "publish_post", "call-unauth", { title: "未授权" }),
    ).toThrowError(/未授权/);
    const active = listActiveMcpTools(testDb.db);
    expect(active.map((item) => item.toolName)).toEqual(["write_note"]);
    setDataSourceEnabled(testDb.db, { id: sourceId, enabled: false });
    expect(() =>
      propose(sourceId, { projectId, runId }, "write_note", "call-disabled", { title: "停用", body: "x" }),
    ).toThrowError(/已停用/);
  });
});
