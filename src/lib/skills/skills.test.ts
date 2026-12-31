import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { platformVariants, skills } from "@/lib/db/schema";
import {
  createCustomSkill,
  ensureBuiltinSkills,
  listSkillVersions,
  listSkills,
  parseSkillMarkdown,
  resolveSkillsForRun,
  setSkillEnabled,
  SkillError,
  SkillValidationError,
  updateCustomSkill,
  detectRunScenarios,
} from "./index";
import { setupTestDatabase, type TestDatabase } from "@/test/database";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-skills-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(skills).run();
});

const VALID_SKILL = `---
slug: e2e-skill
name: E2E 技能
description: 用于测试
applies_to: [chat]
tools: [get_project_summary]
---
请始终用一句话回答。E2E_SKILL_MARKER_ABC
`;

describe("技能解析", () => {
  it("解析 frontmatter 与正文，校验必填项与长度", () => {
    const parsed = parseSkillMarkdown(VALID_SKILL);
    expect(parsed).toMatchObject({
      slug: "e2e-skill",
      name: "E2E 技能",
      description: "用于测试",
      appliesTo: ["chat"],
      tools: ["get_project_summary"],
    });
    expect(parsed.body).toContain("E2E_SKILL_MARKER_ABC");
    expect(() => parseSkillMarkdown("没有 frontmatter")).toThrow(SkillValidationError);
    expect(() =>
      parseSkillMarkdown(`---
slug: Bad Slug
name: 名称
applies_to: [chat]
---
正文`),
    ).toThrow(/技能标识/);
    expect(() =>
      parseSkillMarkdown(`---
slug: ok-slug
name: 名称
applies_to: []
---
正文`),
    ).toThrow(/至少选择一个/);
    expect(() =>
      parseSkillMarkdown(`---
slug: ok-slug
name: 名称
applies_to: [not-a-scope]
---
正文`),
    ).toThrow(/不合法/);
  });
});

describe("内置技能同步", () => {
  it("幂等同步 5 个内置技能并写版本 1 快照，不覆盖用户停用或修改", () => {
    const inserted = ensureBuiltinSkills(testDb.db, { now: new Date("2026-12-29T00:00:00Z") });
    expect(inserted.map((skill) => skill.name).sort()).toEqual(
      ["公众号长文", "发布前合规检查", "多平台适配", "小红书运营", "运营周报"].sort(),
    );
    const all = listSkills(testDb.db);
    expect(all.filter((skill) => skill.builtin)).toHaveLength(5);
    for (const skill of inserted) {
      const versions = listSkillVersions(testDb.db, skill.id);
      expect(versions).toHaveLength(1);
      expect(versions[0].version).toBe(1);
      expect(versions[0].snapshot.body).toBe(skill.body);
    }

    const target = all.find((skill) => skill.slug === "xiaohongshu-ops")!;
    setSkillEnabled(testDb.db, { skillId: target.id, enabled: false });
    // 再次同步不插入重复项、不覆盖停用状态、不重写版本
    expect(ensureBuiltinSkills(testDb.db)).toHaveLength(0);
    const after = listSkills(testDb.db).find((skill) => skill.id === target.id)!;
    expect(after.enabled).toBe(false);
    expect(after.body).toBe(target.body);
    expect(listSkillVersions(testDb.db, target.id)).toHaveLength(1);
    expect(listSkills(testDb.db).filter((skill) => skill.builtin)).toHaveLength(5);
  });

  it("内置技能不可编辑但可停用/启用", () => {
    ensureBuiltinSkills(testDb.db);
    const builtin = listSkills(testDb.db).find((skill) => skill.builtin)!;
    expect(() =>
      updateCustomSkill(testDb.db, {
        skillId: builtin.id,
        expectedVersion: builtin.version,
        name: "改名",
      }),
    ).toThrowError(SkillError);
    const disabled = setSkillEnabled(testDb.db, { skillId: builtin.id, enabled: false });
    expect(disabled.enabled).toBe(false);
    expect(setSkillEnabled(testDb.db, { skillId: builtin.id, enabled: true }).enabled).toBe(true);
  });
});

describe("自定义技能与版本历史", () => {
  it("创建校验 slug 唯一、必填项；编辑递增版本并保留旧快照", () => {
    expect(() =>
      createCustomSkill(testDb.db, {
        name: "",
        body: "正文",
        appliesTo: ["chat"],
      }),
    ).toThrow(/技能名称/);
    expect(() =>
      createCustomSkill(testDb.db, {
        name: "名称",
        body: "",
        appliesTo: ["chat"],
      }),
    ).toThrow(/正文/);
    expect(() =>
      createCustomSkill(testDb.db, {
        name: "名称",
        body: "正文",
        appliesTo: [],
      }),
    ).toThrow(/至少选择/);

    const created = createCustomSkill(
      testDb.db,
      {
        slug: "custom-style",
        name: "我的风格",
        description: "第一版",
        body: "第一版正文 E2E_SKILL_MARKER_ABC",
        appliesTo: ["chat"],
        tools: ["get_project_summary"],
      },
      { now: new Date("2026-12-29T01:00:00Z") },
    );
    expect(created).toMatchObject({
      slug: "custom-style",
      version: 1,
      builtin: false,
      enabled: true,
    });
    expect(() =>
      createCustomSkill(testDb.db, {
        slug: "custom-style",
        name: "重复",
        body: "正文",
        appliesTo: ["chat"],
      }),
    ).toThrow(/已存在/);

    const updated = updateCustomSkill(
      testDb.db,
      {
        skillId: created.id,
        expectedVersion: 1,
        name: "我的风格 v2",
        description: "第二版",
        body: "第二版正文 E2E_SKILL_MARKER_DEF",
        appliesTo: ["chat", "xiaohongshu"],
        tools: null,
      },
      { now: new Date("2026-12-29T02:00:00Z") },
    );
    expect(updated.skill.version).toBe(2);
    expect(updated.version.version).toBe(2);
    const versions = listSkillVersions(testDb.db, created.id);
    expect(versions.map((version) => version.version)).toEqual([2, 1]);
    expect(versions[0].snapshot.body).toContain("E2E_SKILL_MARKER_DEF");
    expect(versions[1].snapshot.body).toContain("E2E_SKILL_MARKER_ABC");
    expect(versions[1].snapshot.name).toBe("我的风格");

    expect(() =>
      updateCustomSkill(testDb.db, {
        skillId: created.id,
        expectedVersion: 1,
        name: "过期版本",
      }),
    ).toThrow(/刷新页面/);
    expect(() =>
      updateCustomSkill(testDb.db, {
        skillId: "missing",
        expectedVersion: 1,
        name: "不存在",
      }),
    ).toThrow(/不存在/);

    // 留空 slug 自动生成
    const auto = createCustomSkill(testDb.db, {
      name: "自动标识",
      body: "正文",
      appliesTo: ["chat"],
    });
    expect(auto.slug).toMatch(/^custom-[a-z0-9]{8}$/);
  });
});

describe("按运行场景与项目平台解析技能", () => {
  it("识别场景并注入匹配的启用技能；停用后不注入", async () => {
    ensureBuiltinSkills(testDb.db);
    const custom = createCustomSkill(testDb.db, {
      slug: "marker-skill",
      name: "标记技能",
      body: "请用一句话回答 E2E_SKILL_MARKER_ABC",
      appliesTo: ["chat"],
    });
    const projectId = await testDb.createTestProject("技能项目");

    const matched = resolveSkillsForRun({ db: testDb.db, projectId, input: "请按技能回复" });
    expect(matched.map((skill) => skill.slug)).toContain(custom.slug);
    expect(matched.find((skill) => skill.slug === custom.slug)?.body).toContain(
      "E2E_SKILL_MARKER_ABC",
    );

    setSkillEnabled(testDb.db, { skillId: custom.id, enabled: false });
    const disabledRun = resolveSkillsForRun({ db: testDb.db, projectId, input: "请按技能回复" });
    expect(disabledRun.map((skill) => skill.slug)).not.toContain(custom.slug);
  });

  it("手动 skillIds 仅注入所选启用技能；显式空数组不注入技能", async () => {
    ensureBuiltinSkills(testDb.db);
    const first = createCustomSkill(testDb.db, {
      slug: "manual-first",
      name: "手动一",
      body: "FIRST",
      appliesTo: ["chat"],
    });
    const second = createCustomSkill(testDb.db, {
      slug: "manual-second",
      name: "手动二",
      body: "SECOND",
      appliesTo: ["chat"],
    });
    const projectId = await testDb.createTestProject("手动技能项目");

    const selected = resolveSkillsForRun(
      { db: testDb.db, projectId, input: "请按技能回复" },
      { skillIds: [second.id] },
    );
    expect(selected.map((skill) => skill.id)).toEqual([second.id]);
    expect(selected.map((skill) => skill.slug)).not.toContain(first.slug);

    const none = resolveSkillsForRun(
      { db: testDb.db, projectId, input: "请按技能回复" },
      { skillIds: [] },
    );
    expect(none).toEqual([]);

    setSkillEnabled(testDb.db, { skillId: second.id, enabled: false });
    const disabled = resolveSkillsForRun(
      { db: testDb.db, projectId, input: "请按技能回复" },
      { skillIds: [second.id] },
    );
    expect(disabled).toEqual([]);
  });

  it("内置技能按场景与平台匹配：小红书、适配、周报、合规检查", async () => {
    ensureBuiltinSkills(testDb.db);
    const projectId = await testDb.createTestProject("平台技能项目");
    const now = new Date("2026-12-29T03:00:00Z");
    expect(detectRunScenarios("生成本周周报")).toEqual(["report"]);
    expect(detectRunScenarios("做发布前合规检查")).toEqual(["check"]);
    expect(detectRunScenarios("请做平台适配")).toEqual(["adapt"]);
    expect(detectRunScenarios("你好")).toEqual(["chat"]);

    const plain = resolveSkillsForRun({ db: testDb.db, projectId, input: "你好" }, { now });
    expect(plain.map((skill) => skill.slug)).not.toContain("xiaohongshu-ops");

    const mentioned = resolveSkillsForRun(
      { db: testDb.db, projectId, input: "写一条小红书笔记" },
      { now },
    );
    expect(mentioned.map((skill) => skill.slug)).toContain("xiaohongshu-ops");

    testDb.db
      .insert(platformVariants)
      .values({
        id: randomUUID(),
        projectId,
        platform: "wechat",
        titleCandidates: ["标题"],
        selectedTitleIndex: 0,
        body: "正文",
        tags: [],
        intro: "",
        coverText: "",
        status: "draft",
        batch: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    const byVariant = resolveSkillsForRun({ db: testDb.db, projectId, input: "你好" }, { now });
    expect(byVariant.map((skill) => skill.slug)).toContain("wechat-longform");
    expect(byVariant.map((skill) => skill.slug)).not.toContain("xiaohongshu-ops");

    const adapt = resolveSkillsForRun({ db: testDb.db, projectId, input: "请做平台适配" }, { now });
    expect(adapt.map((skill) => skill.slug)).toContain("multi-platform-adapt");
    const report = resolveSkillsForRun({ db: testDb.db, projectId, input: "生成本周周报" }, { now });
    expect(report.map((skill) => skill.slug)).toContain("weekly-report-ops");
    const check = resolveSkillsForRun(
      { db: testDb.db, projectId, input: "做发布前合规检查" },
      { now },
    );
    expect(check.map((skill) => skill.slug)).toContain("pre-publish-compliance");
  });
});

describe("技能复制、删除与导入（阶段 4）", () => {
  function seedSkill(slug: string, builtin = false) {
    const now = new Date();
    const id = randomUUID();
    testDb.db
      .insert(skills)
      .values({
        id,
        slug,
        name: "基准技能",
        description: "描述",
        body: "正文要点",
        appliesToJson: ["chat", "xiaohongshu"],
        toolsJson: null,
        triggerText: "用户提到小红书时",
        enabled: true,
        version: 1,
        builtin,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    return id;
  }

  it("复制内置技能为自定义 v1，删除仅允许自定义", async () => {
    const { duplicateSkill, deleteCustomSkill, SkillError } = await import("./index");
    const builtinId = seedSkill("builtin-copy-src", true);
    const copy = duplicateSkill(testDb.db, { skillId: builtinId });
    expect(copy.builtin).toBe(false);
    expect(copy.name).toBe("基准技能 副本");
    expect(copy.version).toBe(1);
    expect(copy.triggerText).toBe("用户提到小红书时");
    expect(copy.appliesTo).toEqual(["chat", "xiaohongshu"]);
    expect(copy.slug).not.toBe("builtin-copy-src");
    expect(() => deleteCustomSkill(testDb.db, { skillId: builtinId })).toThrow(SkillError);
    const removed = deleteCustomSkill(testDb.db, { skillId: copy.id });
    expect(removed.name).toBe("基准技能 副本");
    expect(testDb.db.select().from(skills).all().some((s) => s.id === copy.id)).toBe(false);
  });

  it("导入 .md 技能真实落库、支持触发条件并拒绝非 .md 与重复 slug", async () => {
    const { importSkillMarkdown, SkillError } = await import("./index");
    const imported = importSkillMarkdown(testDb.db, {
      fileName: "voice-script.md",
      content: `---\nslug: imported-voice\nname: 导入口播技能\ndescription: 导入测试\ntrigger: 提到口播时\n---\n第一句给结论。`,
    });
    expect(imported.slug).toBe("imported-voice");
    expect(imported.triggerText).toBe("提到口播时");
    expect(imported.appliesTo).toEqual(["chat"]);
    expect(imported.builtin).toBe(false);
    expect(() =>
      importSkillMarkdown(testDb.db, {
        fileName: "voice-script.md",
        content: `---\nslug: imported-voice\nname: 重复\n---\n正文`,
      }),
    ).toThrow(SkillError);
    expect(() => importSkillMarkdown(testDb.db, { fileName: "skill.zip", content: "x" })).toThrow(
      SkillError,
    );
  });
});
