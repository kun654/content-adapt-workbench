import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AGENT_SYSTEM_RULES, buildPromptPlan } from "@/lib/agent/prompt-plan";
import { decideToolPermission } from "@/lib/agent/permissions";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { createDefaultToolRegistry } from "./index";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-review-agent-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

function parsePayload(result: { details: unknown }) {
  return result.details as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

describe("内容复盘 Agent 工具", () => {
  it("注册只读 get_project_review，权限矩阵与 PromptPlan 参考规则符合预期", () => {
    const registry = createDefaultToolRegistry();
    expect(registry.get("get_project_review")).toMatchObject({
      name: "get_project_review",
      riskLevel: "read",
      alwaysRequiresApproval: false,
    });
    for (const mode of ["explore", "ask", "auto"] as const) {
      expect(
        decideToolPermission({ mode, riskLevel: "read" }),
      ).toEqual({ action: "allow" });
    }
    expect(AGENT_SYSTEM_RULES).toContain("内容复盘工具（get_project_review）");
    expect(AGENT_SYSTEM_RULES).toContain("仅作参考");
    expect(AGENT_SYSTEM_RULES).toContain("不得把复盘建议当作已执行的修改");

    const plan = buildPromptPlan({
      project: { id: "project-1", title: "复盘项目", status: "draft", body: "正文" },
      tools: registry.list().map((tool) => ({
        name: tool.name,
        description: tool.description,
        riskLevel: tool.riskLevel,
      })),
      messages: [],
      now: Date.now(),
    });
    expect(plan.systemPrompt).toContain("get_project_review");
    expect(plan.systemPrompt).toContain("仅作参考");
    expect(plan.availableTools.some((tool) => tool.name === "get_project_review")).toBe(
      true,
    );
  });

  it("只能读取当前运行上下文项目，越权或非法参数返回明确错误码", async () => {
    const contextProjectId = await testDb.createTestProject("上下文复盘项目");
    const otherProjectId = await testDb.createTestProject("其他复盘项目");
    const context = { runId: "run-1", projectId: contextProjectId, toolCallId: "call-1" };
    const registry = createDefaultToolRegistry();

    const ok = parsePayload(
      await registry.executeRegistered(
        "get_project_review",
        { projectId: contextProjectId },
        context,
      ),
    );
    expect(ok.ok).toBe(true);
    expect(ok.data).toMatchObject({
      version: "review-rules-v1",
      hasAnyData: false,
      project: { id: contextProjectId, title: "上下文复盘项目" },
      note: "复盘摘要与建议仅作参考，不代表已修改项目内容或已执行任何操作。",
    });
    expect(ok.data?.summary).toEqual(
      expect.arrayContaining([expect.stringContaining("暂无")]),
    );

    const outOfScope = parsePayload(
      await registry.executeRegistered(
        "get_project_review",
        { projectId: otherProjectId },
        context,
      ),
    );
    expect(outOfScope.ok).toBe(false);
    expect(outOfScope.error?.code).toBe("project_out_of_scope");

    const missing = parsePayload(
      await registry.executeRegistered("get_project_review", {}, context),
    );
    expect(missing.ok).toBe(false);
    expect(missing.error?.code).toBe("validation_error");
  });

  it("返回复盘摘要、截断数据与已保存 AI 建议，并提示仅作参考", async () => {
    const projectId = await testDb.createTestProject("有回执的复盘项目");
    await upsertPublishReceipt({
      projectId,
      platform: "xiaohongshu",
      status: "published",
      publishedAt: "2026-12-28T10:00",
      link: "https://www.xiaohongshu.com/explore/work-1",
    });
    const context = { runId: "run-1", projectId, toolCallId: "call-1" };
    const registry = createDefaultToolRegistry();

    const payload = parsePayload(
      await registry.executeRegistered("get_project_review", { projectId }, context),
    );
    expect(payload.ok).toBe(true);
    expect(payload.data?.hasAnyData).toBe(true);
    const platforms = payload.data?.platforms as Array<Record<string, unknown>>;
    expect(platforms[0]).toMatchObject({
      platform: "xiaohongshu",
      receipt: { status: "published", hasLink: true },
      traffic: null,
      variant: null,
    });
    expect(String(payload.data?.note)).toContain("不代表已修改项目内容或已执行任何操作");
    const suggestions = payload.data?.suggestions as Array<Record<string, unknown>>;
    expect(suggestions.some((item) => item.id === "xiaohongshu:missing-variant")).toBe(
      true,
    );
    expect(payload.data?.aiAdvice).toBeNull();
  });
});
