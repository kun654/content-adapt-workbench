import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createManualMemory,
  deleteMemoryEntry,
  forgetManualMemory,
  listMemoryEntries,
  listMemoryVersions,
  updateManualMemory,
  type MemoryMutationResult,
} from "@/lib/memory/entries";
import {
  cosineSimilarity,
  createDeterministicEmbeddingProvider,
  DEFAULT_EMBEDDING_ENABLED,
} from "@/lib/memory/embeddings";
import { learnFromVariantEdit } from "@/lib/memory/edit-learning";
import { getStylePreferences, updateStylePreferences } from "@/lib/memory/preferences";
import { buildMemoryPromptContext } from "@/lib/memory/prompt-injection";
import { searchMemories } from "@/lib/memory/search";
import { memoryEntries, memoryVersions, stylePreferences } from "@/lib/db/schema";
import { setupAgentDatabase, type AgentTestDatabase } from "@/lib/agent/test-helpers";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  createManualMemoryAction,
  saveStylePreferencesAction,
  updateManualMemoryAction,
} from "@/app/actions/memory";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-memory-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(memoryVersions).run();
  testDb.db.delete(memoryEntries).run();
  testDb.db.delete(stylePreferences).run();
  testDb.db.run(sql`DELETE FROM memory_fts`);
  testDb.reset();
});

const NOW = new Date("2026-12-29T08:00:00.000Z");

let keyCounter = 0;
function nextKey(prefix = "test"): string {
  keyCounter += 1;
  return `${prefix}:${keyCounter}`;
}

async function createEntry(
  overrides: Partial<Parameters<typeof createManualMemory>[0]> & Record<string, unknown> = {},
): Promise<MemoryMutationResult> {
  return createManualMemory({
    scope: "global",
    kind: "fact",
    content: "默认记忆内容",
    idempotency_key: nextKey(),
    ...overrides,
  });
}

function expectOk(result: MemoryMutationResult) {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  return result;
}

describe("风格偏好", () => {
  it("默认值：篇幅中、emoji 克制、编辑学习关闭、自动记忆开启、revision 1", async () => {
    const prefs = await getStylePreferences({ db: testDb.db, now: NOW });
    expect(prefs).toMatchObject({
      tone: "",
      lengthPreference: "medium",
      emojiUsage: "sparing",
      tagCount: null,
      commonPhrases: [],
      bannedWords: [],
      learnFromEdits: false,
      autoMemoryEnabled: true,
      revision: 1,
    });
  });

  it("保存后 revision 递增；严格拒绝 source/source_ref 等伪造字段", async () => {
    const result = await updateStylePreferences(
      {
        expectedRevision: 1,
        tone: "克制冷静",
        lengthPreference: "short",
        emojiUsage: "avoid",
        tagCount: 5,
        commonPhrases: ["说实话", "说实话"],
        bannedWords: ["绝对"],
        learnFromEdits: true,
        autoMemoryEnabled: false,
      },
      { db: testDb.db, now: NOW },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.preferences.revision).toBe(2);
      expect(result.preferences.commonPhrases).toEqual(["说实话"]);
    }
    const forged = await updateStylePreferences(
      { expectedRevision: 2, tone: "伪造", source: "manual" },
      { db: testDb.db, now: NOW },
    );
    expect(forged).toMatchObject({ ok: false, reason: "validation_error" });
    const forgedRef = await updateStylePreferences(
      { expectedRevision: 2, tone: "伪造", source_ref: "x" },
      { db: testDb.db, now: NOW },
    );
    expect(forgedRef).toMatchObject({ ok: false, reason: "validation_error" });
  });

  it("CAS 冲突返回草稿与服务端当前偏好且不覆盖", async () => {
    await updateStylePreferences(
      { expectedRevision: 1, tone: "第一版" },
      { db: testDb.db, now: NOW },
    );
    const conflict = await updateStylePreferences(
      { expectedRevision: 1, tone: "第二版草稿", tagCount: 3 },
      { db: testDb.db, now: NOW },
    );
    expect(conflict.ok).toBe(false);
    if (!conflict.ok && conflict.reason === "revision_conflict") {
      expect(conflict.current.revision).toBe(2);
      expect(conflict.current.tone).toBe("第一版");
      expect(conflict.draft.tone).toBe("第二版草稿");
      expect(conflict.draft.tagCount).toBe(3);
    } else {
      throw new Error("应返回 revision_conflict");
    }
    const current = await getStylePreferences({ db: testDb.db, now: NOW });
    expect(current.tone).toBe("第一版");
    expect(current.revision).toBe(2);
  });

  it("保存 action 冲突时保留用户草稿并展示服务端最新版本，最新 revision 重提后生效", async () => {
    const makeForm = (expectedRevision: string, tone: string) => {
      const form = new FormData();
      form.set("expectedRevision", expectedRevision);
      form.set("tone", tone);
      form.set("lengthPreference", "long");
      form.set("emojiUsage", "free");
      form.set("tagCount", "4");
      form.set("commonPhrases", "常用表达 A");
      form.set("bannedWords", "禁用词 B");
      form.set("learnFromEdits", "on");
      return form;
    };
    await updateStylePreferences(
      { expectedRevision: 1, tone: "服务端最新" },
      { db: testDb.db, now: NOW },
    );
    const conflict = await saveStylePreferencesAction(
      undefined,
      makeForm("1", "用户的草稿"),
    );
    expect(conflict).toMatchObject({
      ok: false,
      conflict: true,
      draft: { tone: "用户的草稿", tagCount: 4, learnFromEdits: true },
    });
    expect(conflict.current?.revision).toBe(2);
    expect(conflict.current?.tone).toBe("服务端最新");
    expect(conflict.message).toContain("已被更新");
    const stored = await getStylePreferences({ db: testDb.db, now: NOW });
    expect(stored.tone).toBe("服务端最新");
    expect(stored.revision).toBe(2);

    const retried = await saveStylePreferencesAction(
      undefined,
      makeForm("2", "用户的草稿"),
    );
    expect(retried.ok).toBe(true);
    expect(retried.current?.revision).toBe(3);
    const saved = await getStylePreferences({ db: testDb.db, now: NOW });
    expect(saved).toMatchObject({
      tone: "用户的草稿",
      lengthPreference: "long",
      emojiUsage: "free",
      tagCount: 4,
      commonPhrases: ["常用表达 A"],
      bannedWords: ["禁用词 B"],
      learnFromEdits: true,
    });
  });

  it("保存 action 留空标签数量时按未指定保存并递增 revision", async () => {
    const form = new FormData();
    form.set("expectedRevision", "1");
    form.set("tone", "克制冷静");
    form.set("lengthPreference", "short");
    form.set("emojiUsage", "avoid");
    form.set("tagCount", "");
    form.set("commonPhrases", "");
    form.set("bannedWords", "绝对");
    form.set("autoMemoryEnabled", "on");
    const result = await saveStylePreferencesAction(undefined, form);
    expect(result.ok).toBe(true);
    expect(result.current?.revision).toBe(2);
    expect(result.current).toMatchObject({
      tone: "克制冷静",
      lengthPreference: "short",
      emojiUsage: "avoid",
      tagCount: null,
      bannedWords: ["绝对"],
      learnFromEdits: false,
      autoMemoryEnabled: true,
    });
  });
});

describe("记忆写入、CAS、幂等、provenance 与 tombstone", () => {
  it("创建走校验并写版本与 FTS；来源由服务端封装固定写入", async () => {
    const projectId = await testDb.createTestProject("项目一");
    const result = expectOk(
      await createManualMemory(
        {
          scope: "project",
          projectId,
          kind: "decision",
          content: "  小红书标题  用生活场景切入  ",
          importance: 4,
          idempotency_key: "create-1",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expect(result.replayed).toBe(false);
    expect(result.entry).toMatchObject({
      scope: "project",
      projectId,
      kind: "decision",
      content: "小红书标题  用生活场景切入",
      source: "manual",
      sourceRef: "manual",
      revision: 1,
      deletedAt: null,
    });
    expect(result.version).toMatchObject({ action: "create", revision: 1 });
    const versions = await listMemoryVersions(result.entry.id, { db: testDb.db });
    expect(versions).toHaveLength(1);
    const fts = testDb.db.all<{ memory_id: string }>(
      sql`SELECT memory_id FROM memory_fts WHERE memory_fts MATCH ${'"生活场景"'}`,
    );
    expect(fts.map((row) => row.memory_id)).toEqual([result.entry.id]);
  });

  it("伪造来源来源字段被严格拒绝；项目级必须指定存在项目", async () => {
    const forged = await createManualMemory(
      {
        scope: "global",
        kind: "fact",
        content: "伪造来源",
        source: "agent",
        source_ref: "run-1",
        idempotency_key: "forged-1",
      },
      { db: testDb.db, now: NOW },
    );
    expect(forged).toMatchObject({ ok: false, reason: "validation_error" });
    const missingProject = await createManualMemory(
      {
        scope: "project",
        kind: "fact",
        content: "无项目",
        idempotency_key: "missing-project",
      },
      { db: testDb.db, now: NOW },
    );
    expect(missingProject).toMatchObject({ ok: false, reason: "validation_error" });
    const unknownProject = await createManualMemory(
      {
        scope: "project",
        projectId: "no-such-project",
        kind: "fact",
        content: "不存在项目",
        idempotency_key: "unknown-project",
      },
      { db: testDb.db, now: NOW },
    );
    expect(unknownProject).toMatchObject({ ok: false, reason: "project_not_found" });
    expect(testDb.db.select().from(memoryEntries).all()).toHaveLength(0);
  });

  it("更新使用 WHERE revision = ? CAS，冲突返回服务端当前条目且不覆盖", async () => {
    const created = expectOk(await createEntry({ content: "原始结论", idempotency_key: "c1" }));
    const updated = expectOk(
      await updateManualMemory(
        {
          memoryId: created.entry.id,
          expectedRevision: 1,
          content: "第一版更新",
          idempotency_key: "u1",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expect(updated.entry.revision).toBe(2);
    const conflict = await updateManualMemory(
      {
        memoryId: created.entry.id,
        expectedRevision: 1,
        content: "过期草稿",
        idempotency_key: "u2",
      },
      { db: testDb.db, now: NOW },
    );
    expect(conflict).toMatchObject({
      ok: false,
      reason: "revision_conflict",
      current: { id: created.entry.id, revision: 2, content: "第一版更新" },
    });
    const row = testDb.db
      .select()
      .from(memoryEntries)
      .where(eq(memoryEntries.id, created.entry.id))
      .get();
    expect(row?.content).toBe("第一版更新");
    expect(row?.revision).toBe(2);
    const versions = await listMemoryVersions(created.entry.id, { db: testDb.db });
    expect(versions.map((version) => version.action)).toEqual(["update", "create"]);
  });

  it("相同 idempotency_key + 相同规范化载荷重放返回已有结果且不递增 revision；不同载荷冲突", async () => {
    const first = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "  同一  结论 ",
          idempotency_key: "idem-1",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const replay = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "同一 结论",
          idempotency_key: "idem-1",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expect(replay.replayed).toBe(true);
    expect(replay.entry.id).toBe(first.entry.id);
    expect(replay.entry.revision).toBe(1);
    expect(await listMemoryVersions(first.entry.id, { db: testDb.db })).toHaveLength(1);

    const conflict = await createManualMemory(
      {
        scope: "global",
        kind: "fact",
        content: "不同结论",
        idempotency_key: "idem-1",
      },
      { db: testDb.db, now: NOW },
    );
    expect(conflict).toMatchObject({ ok: false, reason: "idempotency_conflict" });
    expect(testDb.db.select().from(memoryEntries).all()).toHaveLength(1);

    const updateReplayFirst = expectOk(
      await updateManualMemory(
        {
          memoryId: first.entry.id,
          expectedRevision: 1,
          content: "更新后结论",
          idempotency_key: "idem-update",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const updateReplay = expectOk(
      await updateManualMemory(
        {
          memoryId: first.entry.id,
          expectedRevision: 1,
          content: "更新后结论",
          idempotency_key: "idem-update",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expect(updateReplay.replayed).toBe(true);
    expect(updateReplay.entry.revision).toBe(updateReplayFirst.entry.revision);
    const updateConflict = await updateManualMemory(
      {
        memoryId: first.entry.id,
        expectedRevision: 1,
        content: "不同更新",
        idempotency_key: "idem-update",
      },
      { db: testDb.db, now: NOW },
    );
    expect(updateConflict).toMatchObject({ ok: false, reason: "idempotency_conflict" });
    expect(await listMemoryVersions(first.entry.id, { db: testDb.db })).toHaveLength(2);
  });

  it("软删除写 tombstone 版本并移除 FTS；已删除条目更新/删除被拒绝", async () => {
    const created = expectOk(
      await createEntry({ content: "可删除的中文短语记忆", idempotency_key: "del-create" }),
    );
    const deleted = expectOk(
      await forgetManualMemory(
        {
          memoryId: created.entry.id,
          expectedRevision: 1,
          idempotency_key: "del-1",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expect(deleted.entry.revision).toBe(2);
    expect(deleted.entry.deletedAt).toBe(NOW.toISOString());
    expect(deleted.version.action).toBe("delete");
    expect(deleted.version.snapshot.deletedAt).toBe(NOW.toISOString());
    const versions = await listMemoryVersions(created.entry.id, { db: testDb.db });
    expect(versions.map((version) => version.action)).toEqual(["delete", "create"]);
    const fts = testDb.db.all(
      sql`SELECT memory_id FROM memory_fts WHERE memory_id = ${created.entry.id}`,
    );
    expect(fts).toHaveLength(0);

    const updateDeleted = await updateManualMemory(
      {
        memoryId: created.entry.id,
        expectedRevision: 2,
        content: "试图更新",
        idempotency_key: "del-u",
      },
      { db: testDb.db, now: NOW },
    );
    expect(updateDeleted).toMatchObject({ ok: false, reason: "memory_deleted" });
    const deleteAgain = await deleteMemoryEntry(
      {
        memoryId: created.entry.id,
        expectedRevision: 2,
        idempotency_key: "del-2",
      },
      { source: "manual", sourceRef: "manual", changedBy: "manual" },
      { db: testDb.db, now: NOW },
    );
    expect(deleteAgain).toMatchObject({ ok: false, reason: "memory_deleted" });
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
    expect(
      await listMemoryEntries({includeDeleted: true}, { db: testDb.db }),
    ).toHaveLength(1);
  });

  it("保存 action 冲突时返回用户草稿与服务端当前条目，最新 revision 重提后生效", async () => {
    const created = expectOk(await createEntry({ content: "初始内容", idempotency_key: "act-c" }));
    expectOk(
      await updateManualMemory(
        {
          memoryId: created.entry.id,
          expectedRevision: 1,
          content: "服务端最新内容",
          idempotency_key: "act-u1",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const makeForm = (expectedRevision: string, content: string, key: string) => {
      const form = new FormData();
      form.set("memoryId", created.entry.id);
      form.set("expectedRevision", expectedRevision);
      form.set("idempotencyKey", key);
      form.set("kind", "fact");
      form.set("content", content);
      form.set("confidence", "0.6");
      form.set("importance", "4");
      form.set("expiresAt", "");
      return form;
    };
    const conflict = await updateManualMemoryAction(
      undefined,
      makeForm("1", "用户正在编辑的草稿", "act-u2"),
    );
    expect(conflict).toMatchObject({
      ok: false,
      conflict: true,
      draft: { content: "用户正在编辑的草稿", expectedRevision: "2" },
      current: { revision: 2, content: "服务端最新内容" },
    });
    expect(conflict.message).toContain("已被更新");
    const unchanged = testDb.db
      .select()
      .from(memoryEntries)
      .where(eq(memoryEntries.id, created.entry.id))
      .get();
    expect(unchanged?.content).toBe("服务端最新内容");
    expect(unchanged?.revision).toBe(2);

    const retried = await updateManualMemoryAction(
      undefined,
      makeForm("2", "用户正在编辑的草稿", "act-u2"),
    );
    expect(retried.ok).toBe(true);
    const saved = testDb.db
      .select()
      .from(memoryEntries)
      .where(eq(memoryEntries.id, created.entry.id))
      .get();
    expect(saved).toMatchObject({ content: "用户正在编辑的草稿", revision: 3 });
  });

  it("公开写入 action 拒绝携带 source/source_ref 的伪造请求", async () => {
    const form = new FormData();
    form.set("idempotencyKey", "forged-action");
    form.set("scope", "global");
    form.set("kind", "fact");
    form.set("content", "伪造来源");
    form.set("source", "agent");
    form.set("source_ref", "run-1");
    const result = await createManualMemoryAction(undefined, form);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("来源信息由服务端生成");
    expect(testDb.db.select().from(memoryEntries).all()).toHaveLength(0);
  });
});

describe("检索服务", () => {
  it("中文三字以上短语命中 FTS；短查询回退子串 LIKE", async () => {
    const long = expectOk(
      await createEntry({
        content: "小红书标题开头最好用具体生活场景切入",
        idempotency_key: "s-long",
      }),
    );
    expectOk(
      await createEntry({
        content: "读者喜欢简短有力的表达",
        idempotency_key: "s-short",
      }),
    );
    const fts = await searchMemories(
      { query: "生活场景", now: NOW },
      { db: testDb.db },
    );
    expect(fts.hits.map((hit) => hit.entry.id)).toEqual([long.entry.id]);
    expect(fts.hits[0]?.matchType).toBe("fts");

    const short = await searchMemories(
      { query: "简短", now: NOW },
      { db: testDb.db },
    );
    expect(short.hits.map((hit) => hit.entry.id)).toHaveLength(1);
    expect(short.hits[0]?.matchType).toBe("like");
    expect(short.hits[0]?.entry.content).toContain("简短有力");
  });

  it("排除软删除与过期条目（expires_at <= now），并过滤 scope/kind/project", async () => {
    const projectA = await testDb.createTestProject("项目 A");
    const projectB = await testDb.createTestProject("项目 B");
    const active = expectOk(
      await createEntry({
        scope: "project",
        projectId: projectA,
        kind: "lesson",
        content: "项目 A 的有效经验总结",
        idempotency_key: "f-active",
      }),
    );
    const globalEntry = expectOk(
      await createEntry({
        scope: "global",
        kind: "fact",
        content: "全局的有效经验总结",
        idempotency_key: "f-global",
      }),
    );
    expectOk(
      await createEntry({
        scope: "project",
        projectId: projectB,
        content: "项目 B 的有效经验总结",
        idempotency_key: "f-other",
      }),
    );
    expectOk(
      await createEntry({
        scope: "global",
        content: "已过期的经验总结",
        expires_at: new Date(NOW.getTime() - 1000).toISOString(),
        idempotency_key: "f-expired",
      }),
    );
    const expiredNow = expectOk(
      await createEntry({
        scope: "global",
        content: "刚好到期的经验总结",
        expires_at: NOW.toISOString(),
        idempotency_key: "f-expired-now",
      }),
    );
    expect(expiredNow.ok).toBe(true);
    const deleted = expectOk(
      await createEntry({ content: "已删除的经验总结", idempotency_key: "f-del" }),
    );
    expectOk(
      await forgetManualMemory(
        {
          memoryId: deleted.entry.id,
          expectedRevision: 1,
          idempotency_key: "f-del-rm",
        },
        { db: testDb.db, now: NOW },
      ),
    );

    const result = await searchMemories(
      { query: "经验总结", projectId: projectA, now: NOW },
      { db: testDb.db },
    );
    const ids = result.hits.map((hit) => hit.entry.id);
    expect(ids).toContain(active.entry.id);
    expect(ids).toContain(globalEntry.entry.id);
    expect(ids).toHaveLength(2);

    const byKind = await searchMemories(
      { query: "经验总结", projectId: projectA, kind: "fact", now: NOW },
      { db: testDb.db },
    );
    expect(byKind.hits.map((hit) => hit.entry.id)).toEqual([globalEntry.entry.id]);
    expect(byKind.preferences.revision).toBeGreaterThanOrEqual(1);
  });

  it("Top K 默认 8，并受字符预算限制；返回选中 id/来源", async () => {
    for (let index = 0; index < 10; index += 1) {
      expectOk(
        await createEntry({
          content: `关键词命中记忆条目编号 ${index}`,
          importance: 3,
          idempotency_key: `top-${index}`,
        }),
      );
    }
    const top = await searchMemories({ query: "关键词命中", now: NOW }, { db: testDb.db });
    expect(top.hits).toHaveLength(8);
    expect(top.selectedIds).toHaveLength(8);
    expect(top.selectedSources[0]).toMatchObject({ source: "manual", sourceRef: "manual" });

    const budget = await searchMemories(
      { query: "关键词命中", now: NOW, charBudget: 12 },
      { db: testDb.db },
    );
    expect(budget.totalInjectedChars).toBeLessThanOrEqual(12);
    expect(budget.hits.length).toBeGreaterThanOrEqual(1);
    expect(budget.hits.length).toBeLessThan(8);
    expect(budget.hits.map((hit) => hit.injectedContent).join("").length).toBeLessThanOrEqual(
      12,
    );
  });

  it("按重要度、时间衰减与 kind 权重排序", async () => {
    const base = new Date("2026-12-29T07:00:00.000Z");
    const low = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "排序测试关键词",
          importance: 1,
          confidence: 0.5,
          idempotency_key: "rank-low",
        },
        { db: testDb.db, now: base },
      ),
    );
    const high = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "排序测试关键词",
          importance: 5,
          confidence: 0.5,
          idempotency_key: "rank-high",
        },
        { db: testDb.db, now: base },
      ),
    );
    const ranked = await searchMemories(
      { query: "排序测试", now: NOW },
      { db: testDb.db },
    );
    expect(ranked.hits[0]?.entry.id).toBe(high.entry.id);

    const old = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "时间衰减测试关键词",
          importance: 3,
          confidence: 0.5,
          idempotency_key: "time-old",
        },
        { db: testDb.db, now: new Date("2026-10-01T00:00:00.000Z") },
      ),
    );
    const fresh = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "时间衰减测试关键词",
          importance: 3,
          confidence: 0.5,
          idempotency_key: "time-fresh",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const byTime = await searchMemories(
      { query: "时间衰减", now: NOW },
      { db: testDb.db },
    );
    expect(byTime.hits.map((hit) => hit.entry.id)).toEqual([fresh.entry.id, old.entry.id]);

    const asFact = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "类型权重测试关键词",
          importance: 3,
          confidence: 0.5,
          idempotency_key: "kind-fact",
        },
        { db: testDb.db, now: base },
      ),
    );
    const asDecision = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "decision",
          content: "类型权重测试关键词",
          importance: 3,
          confidence: 0.5,
          idempotency_key: "kind-decision",
        },
        { db: testDb.db, now: base },
      ),
    );
    const byKind = await searchMemories(
      { query: "类型权重", now: NOW },
      { db: testDb.db },
    );
    expect(byKind.hits.map((hit) => hit.entry.id)).toEqual([
      asDecision.entry.id,
      asFact.entry.id,
    ]);
    expect(low.ok).toBe(true);
  });

  it("显式偏好总是返回，即使没有任何记忆命中", async () => {
    await updateStylePreferences(
      { expectedRevision: 1, tone: "真诚克制" },
      { db: testDb.db, now: NOW },
    );
    const result = await searchMemories(
      { query: "不存在关键词", now: NOW },
      { db: testDb.db },
    );
    expect(result.hits).toHaveLength(0);
    expect(result.preferences.tone).toBe("真诚克制");
    expect(result.preferences.revision).toBe(2);
  });

  it("向量接口确定性假实现与余弦相似度可用，默认关闭", async () => {
    expect(DEFAULT_EMBEDDING_ENABLED).toBe(false);
    const provider = createDeterministicEmbeddingProvider(16);
    const a = provider.embed("小红书内容运营");
    const b = provider.embed("小红书内容运营");
    expect(a).toHaveLength(16);
    expect(a).toEqual(b);
    expect(cosineSimilarity(a, b)).toBeCloseTo(1, 5);
    expect(cosineSimilarity(a, provider.embed("完全不同的文本"))).toBeLessThan(0.99);
    expect(cosineSimilarity([], a)).toBe(0);
    expect(cosineSimilarity([1, 0], [0, 0])).toBe(0);

    expectOk(
      await createEntry({ content: "向量检索测试短语", idempotency_key: "vec-1" }),
    );
    const without = await searchMemories(
      { query: "向量检索", now: NOW },
      { db: testDb.db },
    );
    const withEmbedding = await searchMemories(
      { query: "向量检索", now: NOW, embeddingProvider: provider },
      { db: testDb.db },
    );
    expect(without.embeddingUsed).toBe(false);
    expect(withEmbedding.embeddingUsed).toBe(true);
    expect(withEmbedding.hits[0]?.entry.content).toContain("向量检索测试短语");
  });
});

describe("PromptPlan 注入上下文", () => {
  it("格式化显式偏好与记忆并返回被选中 id/来源", async () => {
    await updateStylePreferences(
      {
        expectedRevision: 1,
        tone: "克制冷静",
        lengthPreference: "short",
        emojiUsage: "avoid",
        bannedWords: ["绝对"],
      },
      { db: testDb.db, now: NOW },
    );
    const memory = expectOk(
      await createEntry({
        content: "标题开头用具体生活场景切入",
        importance: 5,
        idempotency_key: "prompt-1",
      }),
    );
    const context = await buildMemoryPromptContext({
      projectId: "project-x",
      query: "生活场景",
      now: NOW,
      db: testDb.db,
    });
    expect(context.preferencesText).toContain("克制冷静");
    expect(context.preferencesText).toContain("禁用词：绝对");
    expect(context.injectedMemoryIds).toEqual([memory.entry.id]);
    expect(context.injectedMemories[0]).toMatchObject({
      id: memory.entry.id,
      source: "manual",
      sourceRef: "manual",
    });
    expect(context.memoriesText).toContain("生活场景");
  });
});

describe("编辑学习", () => {
  const before = {
    titleCandidates: ["旧标题", "", ""],
    selectedTitleIndex: 0,
    body: "旧的正文",
    tags: ["旧标签"],
    intro: "旧简介",
    coverText: "旧封面",
  };
  const after = {
    titleCandidates: ["新标题", "", ""],
    selectedTitleIndex: 0,
    body: "新的正文，开头用具体场景",
    tags: ["旧标签", "新标签"],
    intro: "旧简介",
    coverText: "旧封面",
  };

  it("默认关闭时不生成任何条目", async () => {
    const projectId = await testDb.createTestProject();
    const result = await learnFromVariantEdit(
      {
        projectId,
        platform: "xiaohongshu",
        variantId: "variant-1",
        updatedAt: NOW,
        before,
        after,
      },
      { db: testDb.db, now: NOW },
    );
    expect(result.enabled).toBe(false);
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
  });

  it("开启后按字段变化生成低置信度 edit_learning 条目，重复保存幂等且不改显式偏好", async () => {
    const projectId = await testDb.createTestProject();
    await updateStylePreferences(
      { expectedRevision: 1, learnFromEdits: true, tone: "克制" },
      { db: testDb.db, now: NOW },
    );
    const first = await learnFromVariantEdit(
      {
        projectId,
        platform: "xiaohongshu",
        variantId: "variant-1",
        updatedAt: NOW,
        before,
        after,
      },
      { db: testDb.db, now: NOW },
    );
    expect(first.enabled).toBe(true);
    const fields = first.results.map((item) => item.field).sort();
    expect(fields).toEqual(["body", "tags", "title"]);
    const entries = await listMemoryEntries({projectId}, { db: testDb.db });
    expect(entries).toHaveLength(3);
    for (const entry of entries) {
      expect(entry.source).toBe("edit_learning");
      expect(entry.confidence).toBeLessThanOrEqual(0.4);
      expect(entry.sourceRef).toContain(projectId);
      expect(entry.sourceRef).toContain("xiaohongshu");
      expect(entry.sourceRef).toContain("variant-1");
    }
    const prefsAfterLearning = await getStylePreferences({ db: testDb.db, now: NOW });
    expect(prefsAfterLearning.revision).toBe(2);
    expect(prefsAfterLearning.tone).toBe("克制");

    const repeat = await learnFromVariantEdit(
      {
        projectId,
        platform: "xiaohongshu",
        variantId: "variant-1",
        updatedAt: NOW,
        before,
        after,
      },
      { db: testDb.db, now: NOW },
    );
    for (const item of repeat.results) {
      expect(item.result).toMatchObject({ ok: true, replayed: true });
    }
    expect(await listMemoryEntries({projectId}, { db: testDb.db })).toHaveLength(3);
  });
});
