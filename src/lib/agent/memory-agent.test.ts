import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  fauxToolCall,
} from "@/lib/ai";
import { approveApproval } from "@/lib/agent/approvals";
import { DEFAULT_AGENT_CONFIG } from "@/lib/agent/config";
import { createAgentRun } from "@/lib/agent/store";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { createDefaultToolRegistry } from "@/lib/agent/tools";
import { decideToolPermission } from "@/lib/agent/permissions";
import { runWorkerOnce } from "@/lib/agent/worker";
import {
  agentJobs,
  agentRuns,
  approvals,
  memoryEntries,
  memoryVersions,
  stylePreferences,
} from "@/lib/db/schema";
import { getStylePreferences } from "@/lib/memory/preferences";
import { listMemoryEntries } from "@/lib/memory/entries";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-agent-memory-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(approvals).run();
  testDb.db.delete(agentJobs).run();
  testDb.db.delete(agentRuns).run();
  testDb.db.delete(memoryVersions).run();
  testDb.db.delete(memoryEntries).run();
  testDb.db.delete(stylePreferences).run();
  testDb.db.run(sql`DELETE FROM memory_fts`);
  testDb.reset();
});

const NOW = new Date("2026-12-29T12:00:00.000Z");

type ToolPayload = {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string; details?: Record<string, unknown> };
};

function parsePayload(result: { details: unknown }): ToolPayload {
  return result.details as ToolPayload;
}

describe("Agent 记忆工具注册与校验", () => {
  it("默认注册表包含全部 28 个工具与预期风险级别，偏好工具始终需审批", () => {
    const registry = createDefaultToolRegistry();
    expect(registry.list().map((tool) => [tool.name, tool.riskLevel])).toEqual([
      ["get_project_summary", "read"],
      ["save_master_draft", "write"],
      ["save_memory", "write"],
      ["update_memory", "write"],
      ["forget_memory", "write"],
      ["search_memories", "read"],
      ["update_style_preferences", "write"],
      ["generate_platform_variants", "write"],
      ["regenerate_platform_variant", "write"],
      ["update_variant", "write"],
      ["select_title", "write"],
      ["build_publish_pack", "write"],
      ["list_project_assets", "read"],
      ["check_platform_spec", "read"],
      ["check_compliance", "read"],
      ["schedule_publish", "write"],
      ["update_publish_receipt", "write"],
      ["update_project_status", "write"],
      ["list_schedule", "read"],
      ["get_traffic_summary", "read"],
      ["generate_weekly_report", "write"],
      ["list_inspiration_items", "read"],
      ["search_topic_leads", "external_read"],
      ["parse_public_work_link", "external_read"],
      ["save_inspiration_item", "write"],
      ["list_recent_comments", "read"],
      ["summarize_comments", "read"],
      ["get_project_review", "read"],
    ]);
    expect(registry.get("update_style_preferences")).toMatchObject({
      alwaysRequiresApproval: true,
      riskLevel: "write",
    });
  });

  it("save_memory 严格校验并拒绝来源伪造/越权项目，服务端注入 agent 来源", async () => {
    const projectId = await testDb.createTestProject("项目 A");
    const otherProjectId = await testDb.createTestProject("项目 B");
    const registry = createDefaultToolRegistry();
    const context = { runId: "run-1", projectId, toolCallId: "call-1" };

    const forged = await registry.executeRegistered(
      "save_memory",
      {
        scope: "global",
        kind: "fact",
        content: "伪造来源",
        idempotency_key: "forged-1",
        source: "manual",
        source_ref: "manual",
      },
      context,
    );
    expect(parsePayload(forged)).toMatchObject({
      ok: false,
      error: { code: "validation_error" },
    });

    const outOfScope = await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId: otherProjectId,
        kind: "fact",
        content: "越权写入",
        idempotency_key: "scope-1",
      },
      context,
    );
    expect(parsePayload(outOfScope)).toMatchObject({
      ok: false,
      error: { code: "project_out_of_scope" },
    });
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);

    const saved = await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId,
        kind: "lesson",
        content: "小红书开头用生活场景切入",
        importance: 4,
        idempotency_key: "save-1",
      },
      context,
    );
    const payload = parsePayload(saved);
    expect(payload.ok).toBe(true);
    const memory = payload.data?.memory as Record<string, unknown>;
    expect(memory).toMatchObject({
      source: "agent",
      sourceRef: "run-1:call-1",
      projectId,
      kind: "lesson",
      revision: 1,
    });

    const replay = await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId,
        kind: "lesson",
        content: "小红书开头用生活场景切入",
        importance: 4,
        idempotency_key: "save-1",
      },
      context,
    );
    expect(parsePayload(replay)).toMatchObject({
      ok: true,
      data: { replayed: true },
    });
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(1);

    const conflict = await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId,
        kind: "lesson",
        content: "不同内容",
        idempotency_key: "save-1",
      },
      context,
    );
    expect(parsePayload(conflict)).toMatchObject({
      ok: false,
      error: {
        code: "idempotency_conflict",
        details: { existingMemoryId: memory.id, existingRevision: 1 },
      },
    });
  });

  it("update_memory 冲突回传服务端当前条目与 revision；forget_memory 软删除后更新被拒绝；跨项目拒绝", async () => {
    const projectId = await testDb.createTestProject("项目 A");
    const otherProjectId = await testDb.createTestProject("项目 B");
    const registry = createDefaultToolRegistry();
    const context = { runId: "run-2", projectId, toolCallId: "call-2" };

    const created = await registry.executeRegistered(
      "save_memory",
      {
        scope: "global",
        kind: "fact",
        content: "偏好口语化表达方式",
        idempotency_key: "create-shared",
      },
      context,
    );
    const memoryId = (parsePayload(created).data?.memory as Record<string, unknown>).id as string;

    const updated = await registry.executeRegistered(
      "update_memory",
      {
        memoryId,
        expectedRevision: 1,
        content: "偏好口语化且分点表达",
        idempotency_key: "update-1",
      },
      context,
    );
    expect(parsePayload(updated)).toMatchObject({
      ok: true,
      data: { memory: { revision: 2, content: "偏好口语化且分点表达" } },
    });

    const stale = await registry.executeRegistered(
      "update_memory",
      {
        memoryId,
        expectedRevision: 1,
        content: "过期草稿",
        idempotency_key: "update-stale",
      },
      context,
    );
    expect(parsePayload(stale)).toMatchObject({
      ok: false,
      error: {
        code: "revision_conflict",
        details: {
          conflict: "revision_conflict",
          current: { id: memoryId, revision: 2, content: "偏好口语化且分点表达" },
        },
      },
    });
    const row = testDb.db.select().from(memoryEntries).where(eq(memoryEntries.id, memoryId)).get();
    expect(row?.content).toBe("偏好口语化且分点表达");
    expect(row?.revision).toBe(2);

    const otherContext = { runId: "run-other", projectId: otherProjectId, toolCallId: "call-x" };
    const projectScoped = await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId,
        kind: "decision",
        content: "项目 A 的专属决策内容",
        idempotency_key: "create-project-scoped",
      },
      context,
    );
    const projectMemoryId = (parsePayload(projectScoped).data?.memory as Record<string, unknown>)
      .id as string;
    const crossProject = await registry.executeRegistered(
      "update_memory",
      {
        memoryId: projectMemoryId,
        expectedRevision: 1,
        content: "跨项目修改",
        idempotency_key: "update-cross",
      },
      otherContext,
    );
    expect(parsePayload(crossProject)).toMatchObject({
      ok: false,
      error: { code: "project_out_of_scope" },
    });

    const deleted = await registry.executeRegistered(
      "forget_memory",
      {
        memoryId,
        expectedRevision: 2,
        idempotency_key: "forget-1",
      },
      context,
    );
    expect(parsePayload(deleted)).toMatchObject({
      ok: true,
      data: { memory: { revision: 3, deletedAt: expect.any(String) } },
    });
    const updateDeleted = await registry.executeRegistered(
      "update_memory",
      {
        memoryId,
        expectedRevision: 3,
        content: "复活尝试",
        idempotency_key: "update-deleted",
      },
      context,
    );
    expect(parsePayload(updateDeleted)).toMatchObject({
      ok: false,
      error: { code: "memory_deleted" },
    });
    const search = await registry.executeRegistered(
      "search_memories",
      { query: "口语化" },
      context,
    );
    const searchPayload = parsePayload(search);
    expect(searchPayload.ok).toBe(true);
    expect(searchPayload.data?.memories).toEqual([]);
  });

  it("search_memories 只读返回偏好与当前项目/全局记忆", async () => {
    const projectId = await testDb.createTestProject("项目 A");
    const registry = createDefaultToolRegistry();
    const context = { runId: "run-s", projectId, toolCallId: "call-s" };
    await registry.executeRegistered(
      "save_memory",
      {
        scope: "project",
        projectId,
        kind: "fact",
        content: "项目 A 的开头风格偏生活化",
        idempotency_key: "search-create",
      },
      context,
    );
    const result = await registry.executeRegistered(
      "search_memories",
      { query: "生活化", scope: "project" },
      context,
    );
    const payload = parsePayload(result);
    expect(payload.ok).toBe(true);
    const memories = payload.data?.memories as Array<Record<string, unknown>>;
    expect(memories).toHaveLength(1);
    expect(memories[0]).toMatchObject({
      kind: "fact",
      source: "agent",
      sourceRef: "run-s:call-s",
    });
    const preferences = payload.data?.preferences as Record<string, unknown>;
    expect(preferences.revision).toBe(1);
  });

  it("update_style_preferences 仅接受白名单字段与 expectedRevision，CAS 冲突返回当前偏好", async () => {
    const registry = createDefaultToolRegistry();
    const context = { runId: "run-p", projectId: "project-p", toolCallId: "call-p" };

    const forbiddenSwitch = await registry.executeRegistered(
      "update_style_preferences",
      { expectedRevision: 1, tone: "克制", learnFromEdits: true },
      context,
    );
    expect(parsePayload(forbiddenSwitch)).toMatchObject({
      ok: false,
      error: { code: "validation_error" },
    });
    const forbiddenSource = await registry.executeRegistered(
      "update_style_preferences",
      { expectedRevision: 1, tone: "克制", source: "agent" },
      context,
    );
    expect(parsePayload(forbiddenSource)).toMatchObject({
      ok: false,
      error: { code: "validation_error" },
    });

    const updated = await registry.executeRegistered(
      "update_style_preferences",
      { expectedRevision: 1, tone: "克制冷静", lengthPreference: "short" },
      context,
    );
    expect(parsePayload(updated)).toMatchObject({
      ok: true,
      data: { preferences: { revision: 2, tone: "克制冷静", lengthPreference: "short" } },
    });
    const stale = await registry.executeRegistered(
      "update_style_preferences",
      { expectedRevision: 1, tone: "过期提议" },
      context,
    );
    expect(parsePayload(stale)).toMatchObject({
      ok: false,
      error: {
        code: "revision_conflict",
        details: { current: { revision: 2, tone: "克制冷静" } },
      },
    });
    const prefs = await getStylePreferences({ db: testDb.db });
    expect(prefs.tone).toBe("克制冷静");
    expect(prefs.revision).toBe(2);
  });

  it("风险矩阵：记忆写工具 Ask 审批 / Auto 自动 / Explore 拒绝；偏好工具 Ask/Auto 均审批；搜索只读放行", () => {
    const registry = createDefaultToolRegistry();
    const summary = (name: string) => {
      const tool = registry.get(name)!;
      return { riskLevel: tool.riskLevel, alwaysRequiresApproval: tool.alwaysRequiresApproval };
    };
    for (const name of ["save_memory", "update_memory", "forget_memory"]) {
      const tool = summary(name);
      expect(decideToolPermission({ mode: "ask", ...tool }).action).toBe("require_approval");
      expect(decideToolPermission({ mode: "auto", ...tool }).action).toBe("allow");
      expect(decideToolPermission({ mode: "explore", ...tool }).action).toBe("deny");
    }
    const searchTool = summary("search_memories");
    for (const mode of ["ask", "auto", "explore"] as const) {
      expect(decideToolPermission({ mode, ...searchTool }).action).toBe("allow");
    }
    const prefTool = summary("update_style_preferences");
    expect(decideToolPermission({ mode: "ask", ...prefTool }).action).toBe("require_approval");
    expect(decideToolPermission({ mode: "auto", ...prefTool }).action).toBe("require_approval");
    expect(decideToolPermission({ mode: "explore", ...prefTool }).action).toBe("deny");
  });
});

describe("Worker 审批接入（真实工具）", () => {
  async function createRun(mode: "explore" | "ask" | "auto", input = "请记住这个偏好") {
    const projectId = await testDb.createTestProject("审批测试项目");
    const created = await createAgentRun(
      { projectId, input, permissionMode: mode },
      { db: testDb.db, now: () => NOW },
    );
    return { ...created, projectId };
  }

  it("Auto 自动执行 save_memory，并写入 agent 来源与 tool_call_id", async () => {
    const run = await createRun("auto");
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            "save_memory",
            {
              scope: "project",
              projectId: run.projectId,
              kind: "fact",
              content: "用户希望语气保持口语化表达",
              idempotency_key: "worker-save-auto",
            },
            { id: "call-auto-memory" },
          ),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("已记住：保持口语化表达。"),
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-memory-auto",
      clock: () => NOW,
    });
    expect(outcome.kind).toBe("completed");
    const entries = await listMemoryEntries({}, { db: testDb.db });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      source: "agent",
      sourceRef: `${run.runId}:call-auto-memory`,
      content: "用户希望语气保持口语化表达",
    });
  });

  it("Ask 下 save_memory 暂停等待审批且不写库，批准后执行写入一次", async () => {
    const run = await createRun("ask");
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            "save_memory",
            {
              scope: "global",
              kind: "lesson",
              content: "用户明确表示标题偏好使用数字开头",
              idempotency_key: "worker-save-ask",
            },
            { id: "call-ask-memory" },
          ),
          { stopReason: "toolUse" },
        ),
      ],
    });
    const paused = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-memory-ask",
      clock: () => NOW,
    });
    expect(paused.kind).toBe("waiting_approval");
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
    const approvalRow = testDb.db
      .select()
      .from(approvals)
      .where(eq(approvals.runId, run.runId))
      .get()!;
    expect(approvalRow.toolName).toBe("save_memory");
    approveApproval(testDb.db, {
      runId: run.runId,
      approvalId: approvalRow.id,
      now: new Date(NOW.getTime() + 1000),
    });
    const resumeRuntime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("已记住标题偏好。")],
    });
    const resumed = await runWorkerOnce({
      db: testDb.db,
      runtime: resumeRuntime,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-memory-ask-resume",
      clock: () => new Date(NOW.getTime() + 2000),
    });
    expect(resumed.kind).toBe("completed");
    const entries = await listMemoryEntries({}, { db: testDb.db });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      source: "agent",
      sourceRef: `${run.runId}:call-ask-memory`,
      content: "用户明确表示标题偏好使用数字开头",
    });
  });

  it("Explore 拒绝 save_memory，不写库也不创建审批", async () => {
    const run = await createRun("explore");
    let captured = "";
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            "save_memory",
            {
              scope: "global",
              kind: "fact",
              content: "Explore 不应写入的记忆内容",
              idempotency_key: "worker-save-explore",
            },
            { id: "call-explore-memory" },
          ),
          { stopReason: "toolUse" },
        ),
        (context: unknown) => {
          captured = JSON.stringify(context);
          return fauxAssistantMessage("Explore 只读模式无法记住。");
        },
      ],
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-memory-explore",
      clock: () => NOW,
    });
    expect(outcome.kind).toBe("completed");
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
    expect(
      testDb.db.select().from(approvals).where(eq(approvals.runId, run.runId)).all(),
    ).toHaveLength(0);
    expect(captured).toContain("Explore");
  });

  it("Auto 下 update_style_preferences 仍需审批且不写库，批准后才写入并递增 revision", async () => {
    const run = await createRun("auto", "把语气改成克制冷静");
    const registry = createDefaultToolRegistry();
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall(
            "update_style_preferences",
            { expectedRevision: 1, tone: "克制冷静" },
            { id: "call-auto-style" },
          ),
          { stopReason: "toolUse" },
        ),
      ],
    });
    const paused = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-style-auto",
      clock: () => NOW,
    });
    expect(paused.kind).toBe("waiting_approval");
    const before = await getStylePreferences({ db: testDb.db });
    expect(before.revision).toBe(1);
    expect(before.tone).toBe("");
    const approvalRow = testDb.db
      .select()
      .from(approvals)
      .where(eq(approvals.runId, run.runId))
      .get()!;
    expect(approvalRow.toolName).toBe("update_style_preferences");
    approveApproval(testDb.db, {
      runId: run.runId,
      approvalId: approvalRow.id,
      now: new Date(NOW.getTime() + 1000),
    });
    const resumeRuntime = createFakeModelRuntime({
      responses: [fauxAssistantMessage("已更新显式风格偏好。")],
    });
    const resumed = await runWorkerOnce({
      db: testDb.db,
      runtime: resumeRuntime,
      registry,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-style-auto-resume",
      clock: () => new Date(NOW.getTime() + 2000),
    });
    expect(resumed.kind).toBe("completed");
    const after = await getStylePreferences({ db: testDb.db });
    expect(after.revision).toBe(2);
    expect(after.tone).toBe("克制冷静");
  });
});
