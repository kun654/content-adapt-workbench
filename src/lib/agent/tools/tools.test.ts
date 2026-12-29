import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createDefaultToolRegistry, getProjectSummaryTool, saveMasterDraftTool } from "./index";
import { getProject } from "@/lib/projects/service";
import {
  ToolExecutionError,
  ToolRegistry,
  toolErrorResult,
  toolSuccessResult,
} from "./registry";
import { setupTestDatabase, type TestDatabase } from "@/test/database";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-agent-tools-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

describe("工具注册表与参数校验", () => {
  it("要求显式风险级别、禁止空名称与重复注册", () => {
    const registry = new ToolRegistry();
    expect(() =>
      registry.register({
        name: "",
        description: "空名称",
        riskLevel: "read",
        schema: z.object({}),
        execute: () => null,
      }),
    ).toThrow("工具名称不能为空");
    expect(() =>
      registry.register({
        name: "bad",
        description: "缺风险级别",
        riskLevel: "" as "read",
        schema: z.object({}),
        execute: () => null,
      }),
    ).toThrow("必须显式声明风险级别");
    const definition = {
      name: "echo",
      description: "回显",
      riskLevel: "read" as const,
      schema: z.object({ text: z.string() }),
      execute: ({ text }: { text: string }) => text,
    };
    registry.register(definition);
    expect(() => registry.register(definition)).toThrow("已注册");
    expect(registry.get("echo")).toEqual({
      name: "echo",
      description: "回显",
      riskLevel: "read",
      alwaysRequiresApproval: false,
    });
  });

  it("prepareArguments 用 Zod 校验并抛出统一错误结构", () => {
    const registry = createDefaultToolRegistry();
    const [tool] = registry.toAgentTools({ runId: "run-1", projectId: "project-1" });
    expect(tool.parameters).toMatchObject({
      type: "object",
      required: ["projectId"],
    });
    expect(() => tool.prepareArguments?.({})).toThrow();
    let message = "";
    try {
      tool.prepareArguments?.({});
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    const parsed = JSON.parse(message) as {
      ok: boolean;
      error: { code: string; message: string };
    };
    expect(parsed.ok).toBe(false);
    expect(parsed.error.code).toBe("validation_error");
    expect(parsed.error.message).toContain("projectId");
    expect(tool.prepareArguments?.({ projectId: "project-1" })).toEqual({
      projectId: "project-1",
    });
  });

  it("统一工具结果结构", () => {
    const success = toolSuccessResult({ value: 1 });
    expect(success.isError).toBeUndefined();
    expect(JSON.parse(success.content[0].text)).toEqual({ ok: true, data: { value: 1 } });
    const failure = toolErrorResult("project_not_found", "项目不存在。");
    expect(failure.isError).toBe(true);
    expect(JSON.parse(failure.content[0].text)).toEqual({
      ok: false,
      error: { code: "project_not_found", message: "项目不存在。" },
    });
  });

  it("beforeExecute 可以拒绝或回放已有结果", async () => {
    const registry = new ToolRegistry();
    let executed = 0;
    registry.register({
      name: "count",
      description: "计数",
      riskLevel: "read",
      schema: z.object({ n: z.number() }),
      execute: ({ n }) => {
        executed += 1;
        return n * 2;
      },
    });
    const denied = registry.toAgentTools(
      { runId: "run-1", projectId: "project-1" },
      { beforeExecute: () => ({ action: "deny", code: "budget_exceeded", message: "超限" }) },
    );
    const deniedResult = await denied[0].execute("call-1", { n: 2 });
    expect(deniedResult.isError).toBe(true);
    expect(executed).toBe(0);

    const replayResult = toolSuccessResult(99);
    const replayed = registry.toAgentTools(
      { runId: "run-1", projectId: "project-1" },
      {
        beforeExecute: () => ({
          action: "replay",
          result: replayResult,
        }),
      },
    );
    const replay = await replayed[0].execute("call-1", { n: 2 });
    expect(replay).toEqual(replayResult);
    expect(executed).toBe(0);

    const normal = registry.toAgentTools({ runId: "run-1", projectId: "project-1" });
    const result = await normal[0].execute("call-1", { n: 3 });
    expect(result.isError).toBeUndefined();
    const textBlock = result.content.find((block) => block.type === "text");
    expect(textBlock?.type).toBe("text");
    expect(JSON.parse(textBlock && textBlock.type === "text" ? textBlock.text : "")).toEqual({
      ok: true,
      data: 6,
    });
    expect(executed).toBe(1);
  });
});

describe("get_project_summary 只读工具", () => {
  it("读取运行上下文指定的项目，拒绝越权或不存在项目", async () => {
    const contextId = await testDb.createTestProject("上下文项目");
    const otherId = await testDb.createTestProject("其他项目");
    const ok = await getProjectSummaryTool.execute(
      { projectId: contextId },
      { runId: "run-1", projectId: contextId, toolCallId: "call-1" },
    );
    expect(ok).toMatchObject({
      id: contextId,
      title: "上下文项目",
      status: "draft",
      body: "这是项目正文内容。",
    });
    await expect(
      getProjectSummaryTool.execute(
        { projectId: otherId },
        { runId: "run-1", projectId: contextId, toolCallId: "call-2" },
      ),
    ).rejects.toMatchObject({
      code: "project_out_of_scope",
    });
    await expect(
      getProjectSummaryTool.execute(
        { projectId: "not-exist" },
        { runId: "run-1", projectId: "not-exist", toolCallId: "call-3" },
      ),
    ).rejects.toBeInstanceOf(ToolExecutionError);
  });
});

describe("save_master_draft 写工具", () => {
  it("默认注册表包含 save_master_draft 且风险级别为 write", () => {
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
    expect(registry.get("save_master_draft")).toMatchObject({
      name: "save_master_draft",
      riskLevel: "write",
      alwaysRequiresApproval: false,
    });
  });

  it("只更新运行上下文项目，校验标题/正文与越权参数", async () => {
    const contextId = await testDb.createTestProject("原始标题");
    const otherId = await testDb.createTestProject("其他项目");
    const context = { runId: "run-1", projectId: contextId, toolCallId: "call-1" };
    const updated = await saveMasterDraftTool.execute(
      {
        projectId: contextId,
        title: "新标题",
        body: "第一行\n第二行",
      },
      context,
    );
    expect(updated).toMatchObject({
      id: contextId,
      title: "新标题",
      body: "第一行\n第二行",
    });
    expect((updated as { updatedAt: string }).updatedAt).toBeTruthy();
    expect(await getProject(contextId)).toMatchObject({
      title: "新标题",
      body: "第一行\n第二行",
    });

    await expect(
      saveMasterDraftTool.execute(
        { projectId: otherId, title: "越权", body: "不应写入" },
        context,
      ),
    ).rejects.toMatchObject({ code: "project_out_of_scope" });
    expect(await getProject(otherId)).toMatchObject({
      title: "其他项目",
      body: "这是项目正文内容。",
    });

    await expect(
      saveMasterDraftTool.execute(
        { projectId: "not-exist", title: "标题", body: "正文" },
        { runId: "run-2", projectId: "not-exist", toolCallId: "call-2" },
      ),
    ).rejects.toMatchObject({ code: "project_not_found" });

    const registry = createDefaultToolRegistry();
    const invalid = await registry.executeRegistered(
      "save_master_draft",
      { projectId: contextId, title: "", body: "正文" },
      context,
    );
    expect(invalid.isError).toBe(true);
    expect(JSON.stringify(invalid.details)).toContain("validation_error");
    expect(await getProject(contextId)).toMatchObject({ title: "新标题" });

    const trimmed = await registry.executeRegistered(
      "save_master_draft",
      {
        projectId: contextId,
        title: "  再改标题  ",
        body: "  再改正文  ",
      },
      context,
    );
    expect(trimmed.isError).not.toBe(true);
    expect(await getProject(contextId)).toMatchObject({
      title: "再改标题",
      body: "再改正文",
    });
  });
});
