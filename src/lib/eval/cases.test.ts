import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { filterEvalCases, loadEvalCases } from "./cases";
import { evalCaseSchema, type EvalCaseDefinition } from "./schema";

const tempRoots: string[] = [];

afterEach(async () => {
  for (const root of tempRoots.splice(0)) {
    await fs.rm(root, { recursive: true, force: true });
  }
});

function minimalCase(id: string, tags: string[] = []): Record<string, unknown> {
  return {
    id,
    name: `用例 ${id}`,
    description: "测试用虚构用例",
    tags,
    input: "你好",
    script: [{ type: "text", text: "好的" }],
    expected: { runStatus: "done" },
  };
}

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-eval-cases-"));
  tempRoots.push(dir);
  return dir;
}

describe("评测用例 schema", () => {
  it("解析最小用例并填充默认值", () => {
    const parsed = evalCaseSchema.parse(minimalCase("minimal"));
    expect(parsed.permissionMode).toBe("ask");
    expect(parsed.approvalDecisions).toEqual([]);
    expect(parsed.timeoutMs).toBe(15000);
    expect(parsed.tags).toEqual([]);
  });

  it("接受完整 initial 与 expected 字段并拒绝未知字段", () => {
    const parsed = evalCaseSchema.parse({
      ...minimalCase("full", ["skill", "prompt-plan"]),
      permissionMode: "auto",
      initial: {
        project: { title: "虚构标题", body: "虚构正文" },
        stylePreferences: { tone: "专业克制", lengthPreference: "short", emojiUsage: "avoid" },
        memories: [{ key: "m1", scope: "global", kind: "lesson", content: "虚构经验" }],
        skills: { disabled: ["pre-publish-compliance"] },
        traffic: [{ platform: "xiaohongshu", title: "虚构笔记", views: 12 }],
      },
      approvalDecisions: [{ action: "approve" }],
      expected: {
        runStatus: "done",
        toolCalls: { includes: ["save_master_draft"], statuses: { save_master_draft: "completed" } },
        approvals: { requested: ["save_master_draft"], statuses: ["completed"] },
        promptPlan: {
          includes: ["## 已启用运营技能"],
          order: ["## 用户显式风格偏好", "## 相关长期记忆"],
          injectedMemoryKeys: ["m1"],
          skillIncludes: ["xiaohongshu-ops"],
        },
        memory: { created: [{ contentIncludes: "虚构", source: "agent" }] },
        project: { masterTitle: "虚构标题", variantCount: 0 },
        report: { count: 1, generationMethod: "agent", views: 12 },
        preferences: { tone: "专业克制" },
      },
      timeoutMs: 2000,
    });
    expect(parsed.initial?.traffic?.[0]?.likes).toBe(0);
    expect(parsed.expected.promptPlan?.includes).toEqual(["## 已启用运营技能"]);

    expect(() =>
      evalCaseSchema.parse({ ...minimalCase("extra"), unexpected: true }),
    ).toThrow();
  });

  it("拒绝非法 id、空脚本与非法枚举", () => {
    expect(() => evalCaseSchema.parse(minimalCase("bad id"))).toThrow();
    expect(() => evalCaseSchema.parse({ ...minimalCase("empty-script"), script: [] })).toThrow();
    expect(() =>
      evalCaseSchema.parse({ ...minimalCase("bad-mode"), permissionMode: "admin" }),
    ).toThrow();
    expect(() =>
      evalCaseSchema.parse({
        ...minimalCase("bad-status"),
        expected: { runStatus: "unknown" },
      }),
    ).toThrow();
  });
});

describe("评测用例加载与筛选", () => {
  it("按文件名排序加载 JSON 用例", async () => {
    const dir = await makeTempDir();
    await fs.writeFile(path.join(dir, "02-b.json"), JSON.stringify(minimalCase("second")), "utf8");
    await fs.writeFile(path.join(dir, "01-a.json"), JSON.stringify(minimalCase("first")), "utf8");
    await fs.writeFile(path.join(dir, "notes.txt"), "ignored", "utf8");
    const cases = await loadEvalCases(dir);
    expect(cases.map((item) => item.id)).toEqual(["first", "second"]);
  });

  it("拒绝非法 JSON、schema 不合法、重复 id 与空目录", async () => {
    const invalidJsonDir = await makeTempDir();
    await fs.writeFile(path.join(invalidJsonDir, "a.json"), "{ bad json", "utf8");
    await expect(loadEvalCases(invalidJsonDir)).rejects.toThrow(/不是合法 JSON/);

    const invalidSchemaDir = await makeTempDir();
    await fs.writeFile(
      path.join(invalidSchemaDir, "a.json"),
      JSON.stringify({ ...minimalCase("bad"), input: "" }),
      "utf8",
    );
    await expect(loadEvalCases(invalidSchemaDir)).rejects.toThrow(/无效（input）/);

    const duplicateDir = await makeTempDir();
    await fs.writeFile(path.join(duplicateDir, "a.json"), JSON.stringify(minimalCase("dup")), "utf8");
    await fs.writeFile(path.join(duplicateDir, "b.json"), JSON.stringify(minimalCase("dup")), "utf8");
    await expect(loadEvalCases(duplicateDir)).rejects.toThrow(/id 重复：dup/);

    const emptyDir = await makeTempDir();
    await expect(loadEvalCases(emptyDir)).rejects.toThrow(/没有 JSON 用例/);
  });

  it("按 caseIds 与全部 tags 筛选", () => {
    const a = evalCaseSchema.parse({ ...minimalCase("a", ["skill", "prompt-plan"]) });
    const b = evalCaseSchema.parse({ ...minimalCase("b", ["skill"]) });
    const c = evalCaseSchema.parse({ ...minimalCase("c", ["report"]) });
    const all: EvalCaseDefinition[] = [a, b, c];
    expect(filterEvalCases(all, { caseIds: ["a", "c"], tags: [] }).map((x) => x.id)).toEqual([
      "a",
      "c",
    ]);
    expect(filterEvalCases(all, { caseIds: [], tags: ["skill"] }).map((x) => x.id)).toEqual([
      "a",
      "b",
    ]);
    expect(
      filterEvalCases(all, { caseIds: ["a"], tags: ["skill", "prompt-plan"] }).map((x) => x.id),
    ).toEqual(["a"]);
    expect(filterEvalCases(all, { caseIds: [], tags: ["skill", "report"] })).toEqual([]);
    expect(filterEvalCases(all, { caseIds: ["missing"], tags: [] })).toEqual([]);
  });
});
