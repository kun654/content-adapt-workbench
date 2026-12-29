import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { uploadAsset, listAssets } from "@/lib/assets/service";
import { getVariant, listVariants } from "@/lib/content/service";
import { checkVariantSpec } from "@/lib/content/rules/service";
import { getDb } from "@/lib/db";
import { weeklyReports } from "@/lib/db/schema";
import { decideToolPermission } from "@/lib/agent/permissions";
import { setupAgentDatabase, type AgentTestDatabase } from "@/lib/agent/test-helpers";
import { listProjectCalendarEntries } from "@/lib/publish/schedule";
import { listProjectReceipts } from "@/lib/publish/receipts";
import { getWeeklyReport, listWeeklyReports } from "@/lib/report/service";
import { getDashboardTraffic } from "@/lib/traffic/service";
import { createDefaultToolRegistry } from "./index";

let testDb: AgentTestDatabase;
const originalUploadDir = process.env.UPLOAD_DIR;
const originalScript = process.env.FAKE_MODEL_SCRIPT;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-business-tools-");
  process.env.UPLOAD_DIR = path.join(testDb.tempRoot, "uploads");
});

afterAll(async () => {
  if (originalScript === undefined) {
    delete process.env.FAKE_MODEL_SCRIPT;
  } else {
    process.env.FAKE_MODEL_SCRIPT = originalScript;
  }
  if (originalUploadDir === undefined) {
    delete process.env.UPLOAD_DIR;
  } else {
    process.env.UPLOAD_DIR = originalUploadDir;
  }
  await testDb.cleanup();
});

beforeEach(async () => {
  testDb.reset();
  const db = await getDb();
  db.delete(weeklyReports).run();
  if (originalScript === undefined) {
    delete process.env.FAKE_MODEL_SCRIPT;
  } else {
    process.env.FAKE_MODEL_SCRIPT = originalScript;
  }
  process.env.MODEL_PROVIDER = "fake";
});

const BUSINESS_TOOLS: Array<[string, "read" | "write"]> = [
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
];

function useWorkbenchScript(): void {
  process.env.MODEL_PROVIDER = "fake";
  process.env.FAKE_MODEL_SCRIPT = "e2e-workbench";
}

function parseResult(details: unknown): {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
} {
  return details as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

describe("业务工具风险级别与权限矩阵", () => {
  it("所有业务工具注册且显式风险级别正确，复用权限矩阵", () => {
    const registry = createDefaultToolRegistry();
    for (const [name, risk] of BUSINESS_TOOLS) {
      const summary = registry.get(name);
      expect(summary, name).toMatchObject({
        name,
        riskLevel: risk,
        alwaysRequiresApproval: false,
      });
      expect(decideToolPermission({ mode: "explore", riskLevel: risk })).toEqual(
        risk === "read"
          ? { action: "allow" }
          : expect.objectContaining({ action: "deny" }),
      );
      expect(decideToolPermission({ mode: "ask", riskLevel: risk })).toEqual(
        risk === "read"
          ? { action: "allow" }
          : expect.objectContaining({ action: "require_approval" }),
      );
      expect(decideToolPermission({ mode: "auto", riskLevel: risk })).toEqual({
        action: "allow",
      });
    }
  });
});

describe("业务工具端到端与领域服务复用", () => {
  it("生成/重生成/编辑/切换/检查/发布包/排期/回执/状态/素材/流量/周报均通过服务读写同一份数据", async () => {
    useWorkbenchScript();
    const registry = createDefaultToolRegistry();
    const projectId = await testDb.createTestProject("早起方法");
    const context = { runId: "run-1", projectId, toolCallId: "call-1" };

    const generated = parseResult(
      (
        await registry.executeRegistered(
          "generate_platform_variants",
          { projectId },
          context,
        )
      ).details,
    );
    expect(generated.ok).toBe(true);
    expect((generated.data?.variants as unknown[]).length).toBe(4);
    expect((await listVariants(projectId)).map((variant) => variant.platform).sort()).toEqual([
      "douyin",
      "shipinhao",
      "wechat",
      "xiaohongshu",
    ]);

    const regenerated = parseResult(
      (
        await registry.executeRegistered(
          "regenerate_platform_variant",
          { projectId, platform: "xiaohongshu" },
          context,
        )
      ).details,
    );
    expect(regenerated.ok).toBe(true);
    expect(regenerated.data).toMatchObject({ platform: "xiaohongshu", batch: 2 });
    expect((await getVariant(projectId, "wechat"))?.batch).toBe(1);

    const updated = parseResult(
      (
        await registry.executeRegistered(
          "update_variant",
          {
            projectId,
            platform: "xiaohongshu",
            body: "编辑后的正文",
            tags: ["早起"],
          },
          context,
        )
      ).details,
    );
    expect(updated.ok).toBe(true);
    expect(updated.data).toMatchObject({ body: "编辑后的正文", tags: ["早起"] });
    expect((await getVariant(projectId, "xiaohongshu"))?.body).toBe("编辑后的正文");

    const selected = parseResult(
      (
        await registry.executeRegistered(
          "select_title",
          { projectId, platform: "xiaohongshu", selectedTitleIndex: 2 },
          context,
        )
      ).details,
    );
    expect(selected.ok).toBe(true);
    expect(selected.data?.selectedTitleIndex).toBe(2);

    const spec = parseResult(
      (
        await registry.executeRegistered(
          "check_platform_spec",
          { projectId, platform: "xiaohongshu" },
          context,
        )
      ).details,
    );
    expect(spec.ok).toBe(true);
    expect(JSON.parse(JSON.stringify(spec.data))).toEqual(
      JSON.parse(JSON.stringify(await checkVariantSpec(projectId, "xiaohongshu"))),
    );

    const compliance = parseResult(
      (
        await registry.executeRegistered(
          "check_compliance",
          { projectId, platform: "xiaohongshu" },
          context,
        )
      ).details,
    );
    expect(compliance.ok).toBe(true);
    expect(compliance.data?.ai).toMatchObject({ status: "ok" });
    expect((compliance.data?.ai as { suggestions: unknown[] }).suggestions).toHaveLength(1);
    expect(String(compliance.data?.disclaimer)).toContain("不是法律意见");
    expect(String(compliance.data?.disclaimer)).toContain("不承诺内容不会被处置");

    const complianceNoAi = parseResult(
      (
        await registry.executeRegistered(
          "check_compliance",
          { projectId, platform: "xiaohongshu", useAi: false },
          context,
        )
      ).details,
    );
    expect(complianceNoAi.data?.ai).toEqual({ status: "disabled", suggestions: [] });

    delete process.env.FAKE_MODEL_SCRIPT;
    const fallback = parseResult(
      (
        await registry.executeRegistered(
          "check_compliance",
          { projectId, platform: "xiaohongshu" },
          context,
        )
      ).details,
    );
    expect(fallback.ok).toBe(true);
    expect(fallback.data?.ai).toMatchObject({ status: "fallback" });
    expect(String((fallback.data?.ai as { error: string }).error)).toContain(
      "已降级为仅规则检查结果",
    );
    expect((fallback.data?.rules as { hits: unknown[] }).hits).toBeDefined();

    useWorkbenchScript();
    const pack = parseResult(
      (
        await registry.executeRegistered("build_publish_pack", { projectId }, context)
      ).details,
    );
    expect(pack.ok).toBe(true);
    expect(pack.data).toMatchObject({ projectId, version: 1 });
    expect((pack.data?.pack as { platforms: unknown[] }).platforms).toHaveLength(4);

    await uploadAsset(projectId, {
      filename: "cover.png",
      mimeType: "image/png",
      bytes: Uint8Array.from(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
          "base64",
        ),
      ),
    });
    expect(await listAssets(projectId)).toHaveLength(1);
    const assets = parseResult(
      (
        await registry.executeRegistered("list_project_assets", { projectId }, context)
      ).details,
    );
    expect(assets.ok).toBe(true);
    const assetItems = assets.data?.assets as Array<Record<string, unknown>>;
    expect(assetItems).toHaveLength(1);
    expect(assetItems[0]).toMatchObject({ filename: "cover.png", sortOrder: 0 });
    expect(assetItems[0]).not.toHaveProperty("storagePath");

    const scheduled = parseResult(
      (
        await registry.executeRegistered(
          "schedule_publish",
          { projectId, platform: "xiaohongshu", scheduledAt: "2026-12-23T10:00" },
          context,
        )
      ).details,
    );
    expect(scheduled.ok).toBe(true);
    const domainEntries = await listProjectCalendarEntries(projectId);
    expect(domainEntries).toHaveLength(1);
    expect(domainEntries[0]).toMatchObject({ id: scheduled.data?.id, platform: "xiaohongshu" });

    const receipt = parseResult(
      (
        await registry.executeRegistered(
          "update_publish_receipt",
          {
            projectId,
            platform: "xiaohongshu",
            status: "published",
            publishedAt: "2026-12-23T11:00",
            link: "https://example.invalid/xhs/1",
          },
          context,
        )
      ).details,
    );
    expect(receipt.ok).toBe(true);
    expect(receipt.data).toMatchObject({ status: "published", source: "manual" });
    expect((await listProjectReceipts(projectId)).find((item) => item.platform === "xiaohongshu"))
      .toMatchObject({ status: "published", source: "manual", link: "https://example.invalid/xhs/1" });

    const scheduleList = parseResult(
      (
        await registry.executeRegistered("list_schedule", { projectId }, context)
      ).details,
    );
    expect(scheduleList.ok).toBe(true);
    expect(scheduleList.data?.entries).toHaveLength(1);
    expect((scheduleList.data?.receipts as unknown[]).length).toBe(4);

    const status = parseResult(
      (
        await registry.executeRegistered(
          "update_project_status",
          { projectId, status: "pending" },
          context,
        )
      ).details,
    );
    expect(status.ok).toBe(true);
    expect(status.data).toMatchObject({ status: "pending" });
    expect((await registry.executeRegistered("list_schedule", { projectId }, context)).isError)
      .toBeUndefined();

    const traffic = parseResult(
      (
        await registry.executeRegistered("get_traffic_summary", { days: 30 }, context)
      ).details,
    );
    expect(traffic.ok).toBe(true);
    expect(traffic.data).toEqual(JSON.parse(JSON.stringify(await getDashboardTraffic(30))));

    const weekly = parseResult(
      (
        await registry.executeRegistered("generate_weekly_report", {}, context)
      ).details,
    );
    expect(weekly.ok).toBe(true);
    expect(weekly.data).toMatchObject({ status: "ok", saved: true });
    const reportId = (weekly.data?.report as { id: string }).id;
    const stored = await getWeeklyReport(reportId);
    expect(stored?.generationMethod).toBe("agent");
    expect((await listWeeklyReports()).some((item) => item.id === reportId)).toBe(true);
    expect(stored?.contentMarkdown).toContain("Agent 增强（agent）");
  });

  it("模型畸形输出时工具返回明确错误且旧版本保留", async () => {
    const registry = createDefaultToolRegistry();
    const projectId = await testDb.createTestProject("早起方法");
    const context = { runId: "run-1", projectId, toolCallId: "call-1" };
    useWorkbenchScript();
    await registry.executeRegistered("regenerate_platform_variant", { projectId, platform: "xiaohongshu" }, context);
    const before = await getVariant(projectId, "xiaohongshu");
    delete process.env.FAKE_MODEL_SCRIPT;
    const failed = await registry.executeRegistered(
      "regenerate_platform_variant",
      { projectId, platform: "xiaohongshu" },
      context,
    );
    expect(failed.isError).toBe(true);
    expect(JSON.stringify(failed.details)).toContain("模型输出格式无效");
    expect(await getVariant(projectId, "xiaohongshu")).toEqual(before);
  });

  it("AI 合规失败降级为规则结果；周报模型失败降级保留确定性结果且不写库", async () => {
    const registry = createDefaultToolRegistry();
    const projectId = await testDb.createTestProject("早起方法");
    const context = { runId: "run-1", projectId, toolCallId: "call-1" };
    useWorkbenchScript();
    await registry.executeRegistered("regenerate_platform_variant", { projectId, platform: "xiaohongshu" }, context);
    delete process.env.FAKE_MODEL_SCRIPT;

    const compliance = parseResult(
      (
        await registry.executeRegistered(
          "check_compliance",
          { projectId, platform: "xiaohongshu" },
          context,
        )
      ).details,
    );
    expect(compliance.ok).toBe(true);
    expect(compliance.data?.rules).toBeDefined();
    expect(compliance.data?.ai).toMatchObject({ status: "fallback" });
    expect((compliance.data?.rules as { disclaimer: string }).disclaimer).toContain("不是法律意见");

    const weekly = parseResult(
      (
        await registry.executeRegistered("generate_weekly_report", {}, context)
      ).details,
    );
    expect(weekly.ok).toBe(true);
    expect(weekly.data).toMatchObject({ status: "fallback", fallback: true, saved: false });
    expect(String(weekly.data?.error)).toContain("已保留确定性周报");
    expect(String(weekly.data?.markdown)).toContain("确定性汇总（manual），不调用模型");
    const db = await getDb();
    expect(db.select().from(weeklyReports).all()).toHaveLength(0);
  });

  it("收据工具拒绝伪造 source，所有项目工具校验上下文项目、存在性与参数", async () => {
    const registry = createDefaultToolRegistry();
    const projectId = await testDb.createTestProject("当前项目");
    const otherId = await testDb.createTestProject("其他项目");
    const context = { runId: "run-1", projectId, toolCallId: "call-1" };

    const forged = await registry.executeRegistered(
      "update_publish_receipt",
      {
        projectId,
        platform: "xiaohongshu",
        status: "published",
        source: "connector",
      },
      context,
    );
    expect(forged.isError).toBe(true);
    expect(JSON.stringify(forged.details)).toContain("validation_error");
    expect((await listProjectReceipts(projectId)).every((item) => item.source === "manual")).toBe(true);

    const scopedCalls: Array<[string, Record<string, unknown>]> = [
      ["generate_platform_variants", { projectId: otherId }],
      ["regenerate_platform_variant", { projectId: otherId, platform: "xiaohongshu" }],
      ["update_variant", { projectId: otherId, platform: "xiaohongshu", body: "x" }],
      ["select_title", { projectId: otherId, platform: "xiaohongshu", selectedTitleIndex: 0 }],
      ["build_publish_pack", { projectId: otherId }],
      ["list_project_assets", { projectId: otherId }],
      ["check_platform_spec", { projectId: otherId, platform: "xiaohongshu" }],
      ["check_compliance", { projectId: otherId, platform: "xiaohongshu" }],
      ["schedule_publish", { projectId: otherId, platform: "xiaohongshu", scheduledAt: "2026-12-23T10:00" }],
      ["update_publish_receipt", { projectId: otherId, platform: "xiaohongshu", status: "pending" }],
      ["update_project_status", { projectId: otherId, status: "pending" }],
      ["list_schedule", { projectId: otherId }],
    ];
    for (const [name, args] of scopedCalls) {
      const result = await registry.executeRegistered(name, args, context);
      expect(result.isError, name).toBe(true);
      expect(JSON.stringify(result.details), name).toContain("project_out_of_scope");
    }

    const missingId = "11111111-1111-4111-8111-111111111111";
    const missingContext = { runId: "run-2", projectId: missingId, toolCallId: "call-2" };
    for (const [name, args] of scopedCalls) {
      const result = await registry.executeRegistered(
        name,
        { ...args, projectId: missingId },
        missingContext,
      );
      expect(result.isError, name).toBe(true);
      expect(JSON.stringify(result.details), name).toContain("project_not_found");
    }

    const invalidArgs: Array<[string, Record<string, unknown>]> = [
      ["generate_platform_variants", { projectId, platforms: [] }],
      ["generate_platform_variants", { projectId, platforms: ["xiaohongshu", "xiaohongshu"] }],
      ["regenerate_platform_variant", { projectId, platform: "unknown" }],
      ["update_variant", { projectId, platform: "xiaohongshu" }],
      ["update_variant", { projectId, platform: "xiaohongshu", titleCandidates: ["一"] }],
      ["select_title", { projectId, platform: "xiaohongshu", selectedTitleIndex: 3 }],
      ["schedule_publish", { projectId, platform: "xiaohongshu", scheduledAt: "" }],
      ["update_publish_receipt", { projectId, platform: "xiaohongshu", status: "bad" }],
      ["update_project_status", { projectId, status: "bad" }],
      ["get_traffic_summary", { days: 14 }],
    ];
    for (const [name, args] of invalidArgs) {
      const result = await registry.executeRegistered(name, args, context);
      expect(result.isError, name).toBe(true);
      expect(JSON.stringify(result.details), name).toContain("validation_error");
    }

    await expect(
      registry.executeRegistered(
        "update_variant",
        { projectId, platform: "xiaohongshu", body: "x" },
        context,
      ),
    ).resolves.toBeDefined();
    const missingVariant = await registry.executeRegistered(
      "update_variant",
      { projectId, platform: "xiaohongshu", body: "x" },
      context,
    );
    expect(missingVariant.isError).toBe(true);
    expect(JSON.stringify(missingVariant.details)).toContain("平台版本不存在");
  });
});
