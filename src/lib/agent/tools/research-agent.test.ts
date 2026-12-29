import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { contentProjects, inspirationItems, researchTracks } from "@/lib/db/schema";
import { createManualInspiration, createTrack, listInspirationItems } from "@/lib/research";
import { AGENT_SYSTEM_RULES } from "@/lib/agent/prompt-plan";
import { decideToolPermission } from "@/lib/agent/permissions";
import { createDefaultToolRegistry } from "./index";

let testDb: TestDatabase;
const originalProvider = process.env.RESEARCH_SEARCH_PROVIDER;
const originalFetchMode = process.env.RESEARCH_PUBLIC_FETCH_MODE;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-research-agent-");
});

afterAll(async () => {
  if (originalProvider === undefined) delete process.env.RESEARCH_SEARCH_PROVIDER;
  else process.env.RESEARCH_SEARCH_PROVIDER = originalProvider;
  if (originalFetchMode === undefined) delete process.env.RESEARCH_PUBLIC_FETCH_MODE;
  else process.env.RESEARCH_PUBLIC_FETCH_MODE = originalFetchMode;
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(inspirationItems).run();
  testDb.db.delete(researchTracks).run();
  testDb.db.delete(contentProjects).run();
  process.env.RESEARCH_SEARCH_PROVIDER = "fake";
  process.env.RESEARCH_PUBLIC_FETCH_MODE = "fake";
});

afterEach(() => {
  if (originalProvider === undefined) delete process.env.RESEARCH_SEARCH_PROVIDER;
  else process.env.RESEARCH_SEARCH_PROVIDER = originalProvider;
  if (originalFetchMode === undefined) delete process.env.RESEARCH_PUBLIC_FETCH_MODE;
  else process.env.RESEARCH_PUBLIC_FETCH_MODE = originalFetchMode;
});

const CONTEXT = { runId: "run-1", projectId: "project-1", toolCallId: "call-1" };

function parsePayload(result: { details: unknown }) {
  return result.details as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
}

describe("选题研究 Agent 工具", () => {
  it("注册 4 个研究工具，风险级别与权限矩阵符合预期，PromptPlan 声明不可信外部参考", () => {
    const registry = createDefaultToolRegistry();
    const expected: Array<[string, "read" | "external_read" | "write"]> = [
      ["list_inspiration_items", "read"],
      ["search_topic_leads", "external_read"],
      ["parse_public_work_link", "external_read"],
      ["save_inspiration_item", "write"],
      ["list_recent_comments", "read"],
      ["summarize_comments", "read"],
      ["get_project_review", "read"],
    ];
    for (const [name, riskLevel] of expected) {
      expect(registry.get(name), name).toMatchObject({
        name,
        riskLevel,
        alwaysRequiresApproval: false,
      });
      expect(decideToolPermission({ mode: "explore", riskLevel })).toEqual(
        riskLevel === "read" || riskLevel === "external_read"
          ? { action: "allow" }
          : expect.objectContaining({ action: "deny" }),
      );
      expect(decideToolPermission({ mode: "ask", riskLevel })).toEqual(
        riskLevel === "read" || riskLevel === "external_read"
          ? { action: "allow" }
          : expect.objectContaining({ action: "require_approval" }),
      );
      expect(decideToolPermission({ mode: "auto", riskLevel })).toEqual({ action: "allow" });
    }
    expect(AGENT_SYSTEM_RULES).toContain("不可信外部参考");
  });

  it("list_inspiration_items 按状态/类型/赛道筛选", async () => {
    const registry = createDefaultToolRegistry();
    const track = createTrack(testDb.db, {
      name: "职场",
      keywords: ["面试"],
      platforms: ["xiaohongshu"],
      description: "",
    });
    createManualInspiration(testDb.db, { title: "话题一", kind: "topic" });
    createManualInspiration(testDb.db, { title: "作品一", kind: "work", trackId: track.id });
    const all = parsePayload(
      await registry.executeRegistered("list_inspiration_items", {}, CONTEXT),
    );
    expect(all.ok).toBe(true);
    expect((all.data?.items as unknown[]).length).toBe(2);
    const filtered = parsePayload(
      await registry.executeRegistered(
        "list_inspiration_items",
        { kind: "work", trackId: track.id },
        CONTEXT,
      ),
    );
    expect(filtered.ok).toBe(true);
    expect((filtered.data?.items as Array<{ title: string }>)[0]).toMatchObject({
      title: "作品一",
    });
  });

  it("search_topic_leads 支持关键词与赛道，校验参数互斥，未配置时返回 tool_error", async () => {
    const registry = createDefaultToolRegistry();
    const track = createTrack(testDb.db, {
      name: "职场成长",
      keywords: ["面试", "简历"],
      platforms: ["xiaohongshu"],
      description: "",
    });

    const byQuery = parsePayload(
      await registry.executeRegistered("search_topic_leads", { query: "职场 面试" }, CONTEXT),
    );
    expect(byQuery.ok).toBe(true);
    expect(byQuery.data).toMatchObject({ provider: "fake" });
    expect((byQuery.data?.results as unknown[]).length).toBeGreaterThan(0);

    const byTrack = parsePayload(
      await registry.executeRegistered("search_topic_leads", { trackId: track.id }, CONTEXT),
    );
    expect(byTrack.ok).toBe(true);
    expect((byTrack.data?.queries as string[]).length).toBe(2);
    expect(byTrack.data?.note).toContain("不可信");

    const both = parsePayload(
      await registry.executeRegistered(
        "search_topic_leads",
        { query: "x", trackId: track.id },
        CONTEXT,
      ),
    );
    expect(both.ok).toBe(false);
    expect(both.error?.code).toBe("validation_error");

    const missing = parsePayload(
      await registry.executeRegistered("search_topic_leads", {}, CONTEXT),
    );
    expect(missing.error?.code).toBe("validation_error");

    const notFound = parsePayload(
      await registry.executeRegistered("search_topic_leads", { trackId: "missing" }, CONTEXT),
    );
    expect(notFound.error?.code).toBe("tool_error");

    process.env.RESEARCH_SEARCH_PROVIDER = "off";
    const unconfigured = parsePayload(
      await registry.executeRegistered("search_topic_leads", { query: "x" }, CONTEXT),
    );
    expect(unconfigured.ok).toBe(false);
    expect(unconfigured.error?.code).toBe("tool_error");
    expect(unconfigured.error?.message).toContain("未配置");
  });

  it("parse_public_work_link 只返回元数据不落库，拒绝内网链接", async () => {
    const registry = createDefaultToolRegistry();
    const ok = parsePayload(
      await registry.executeRegistered(
        "parse_public_work_link",
        { url: "https://example.com/work/1" },
        CONTEXT,
      ),
    );
    expect(ok.ok).toBe(true);
    expect(ok.data?.title).toContain("公开作品参考");
    expect(ok.data?.note).toContain("不可信");
    expect(listInspirationItems(testDb.db)).toHaveLength(0);

    const blocked = parsePayload(
      await registry.executeRegistered(
        "parse_public_work_link",
        { url: "http://127.0.0.1/private" },
        CONTEXT,
      ),
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.error?.code).toBe("validation_error");
    expect(listInspirationItems(testDb.db)).toHaveLength(0);
  });

  it("save_inspiration_item 固定 sourceType=agent、拒绝伪造字段与重复链接", async () => {
    const registry = createDefaultToolRegistry();
    const track = createTrack(testDb.db, {
      name: "职场",
      keywords: ["面试"],
      platforms: ["wechat"],
      description: "",
    });
    const saved = parsePayload(
      await registry.executeRegistered(
        "save_inspiration_item",
        {
          title: "Agent 收藏灵感",
          summary: "摘要",
          sourceUrl: "https://example.com/agent-item",
          kind: "idea",
          trackId: track.id,
          tags: ["标签"],
        },
        CONTEXT,
      ),
    );
    expect(saved.ok).toBe(true);
    expect(saved.data).toMatchObject({ sourceType: "agent", status: "inbox", kind: "idea" });
    expect(listInspirationItems(testDb.db)[0]).toMatchObject({
      sourceType: "agent",
      title: "Agent 收藏灵感",
    });

    const forged = parsePayload(
      await registry.executeRegistered(
        "save_inspiration_item",
        { title: "伪造", sourceUrl: "https://example.com/forged", sourceType: "manual" },
        CONTEXT,
      ),
    );
    expect(forged.ok).toBe(false);
    expect(forged.error?.code).toBe("validation_error");

    const duplicate = parsePayload(
      await registry.executeRegistered(
        "save_inspiration_item",
        { title: "重复", sourceUrl: "https://example.com/agent-item" },
        CONTEXT,
      ),
    );
    expect(duplicate.ok).toBe(false);
    expect(duplicate.error?.code).toBe("validation_error");

    const invalid = parsePayload(
      await registry.executeRegistered("save_inspiration_item", { title: "" }, CONTEXT),
    );
    expect(invalid.error?.code).toBe("validation_error");
  });
});
