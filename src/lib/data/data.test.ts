import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as exportRouteGet } from "@/app/api/data/export/route";
import { closeDatabase, getDb } from "@/lib/db";
import {
  accounts,
  agentJobs,
  agentRunEvents,
  agentRuns,
  agentWorkers,
  approvals,
  assets,
  calendarEntries,
  commentInsights,
  connectorCommentBatches,
  connectorComments,
  connectorPairingCodes,
  connectorSyncBatches,
  connectorTokens,
  contentProjects,
  dataSources,
  externalActions,
  inspirationItems,
  mcpCallRecords,
  mcpToolGrants,
  memoryEntries,
  memoryVersions,
  platformVariants,
  projectReviewAdvice,
  publishChecklists,
  publishPacks,
  publishReceipts,
  researchTracks,
  skillVersions,
  skills,
  toolCalls,
  trafficRecords,
  usageLedger,
  weeklyReports,
} from "@/lib/db/schema";
import {
  CLEAR_ALL_TABLE_NAMES,
  clearAllData,
} from "@/lib/data/clear";
import { exportLocalData } from "@/lib/data/export";
import { saveModelSettings } from "@/lib/settings/model-settings";
import { updateExportScope } from "@/lib/settings/workbench-settings";
import { deleteProjectData } from "@/lib/data/projects";
import { isSameOriginRequest } from "@/lib/data/request";
import {
  CLEAR_ALL_CONFIRMATION_TEXT,
  parseClearAllDataForm,
} from "@/lib/data/validation";
import { uploadAsset } from "@/lib/assets/service";
import { createPairingCode, exchangePairingCode, authenticateConnectorToken } from "@/lib/connector/pairing";
import { getStylePreferences, getStylePreferencesSync, updateStylePreferences } from "@/lib/memory/preferences";
import { createManualMemory } from "@/lib/memory/entries";
import { createProject, listProjects } from "@/lib/projects/service";
import { createAgentRun } from "@/lib/agent/store";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

let tempRoot: string;
let uploadDir: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;
const originalOpenAiKey = process.env.OPENAI_API_KEY;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-data-"));
  uploadDir = path.join(tempRoot, "uploads");
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
  process.env.UPLOAD_DIR = uploadDir;
  process.env.OPENAI_API_KEY = "sk-test-export-secret-123";
});

beforeEach(async () => {
  await clearAllData({ uploadDir });
});

afterAll(async () => {
  await closeDatabase();
  if (originalDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = originalDb;
  if (originalUploadDir === undefined) delete process.env.UPLOAD_DIR;
  else process.env.UPLOAD_DIR = originalUploadDir;
  if (originalOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalOpenAiKey;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

function headerReader(entries: Record<string, string>) {
  const normalized = Object.fromEntries(
    Object.entries(entries).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return { get: (name: string) => normalized[name.toLowerCase()] ?? null };
}

async function createMemory(projectId: string | null, content: string, scope: "global" | "project") {
  const result = await createManualMemory({
    scope,
    projectId,
    kind: "fact",
    content,
    idempotency_key: randomUUID(),
  });
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  return result;
}

async function seedAllTableRows(projectId: string, runId: string) {
  const db = await getDb();
  const now = new Date();
  const sourceId = randomUUID();
  const skillId = randomUUID();
  const trackId = randomUUID();
  const syncBatchId = randomUUID();
  const commentBatchId = randomUUID();
  const toolCallId = randomUUID();

  db.insert(platformVariants).values({
    id: randomUUID(),
    projectId,
    platform: "xiaohongshu",
    titleCandidates: ["标题一", "标题二", "标题三"],
    body: "平台正文",
    tags: ["标签"],
    intro: "简介",
    coverText: "封面",
  }).run();
  db.insert(publishPacks).values({
    id: randomUUID(),
    projectId,
    version: 1,
    contentJson: {
      project: { id: projectId, title: "导出测试", status: "draft" },
      generatedAt: now.toISOString(),
      platforms: [],
    },
    assetsJson: [],
  }).run();
  db.insert(publishChecklists).values({
    id: randomUUID(),
    projectId,
    platform: "xiaohongshu",
    checkedKeysJson: ["title"],
  }).run();
  db.insert(calendarEntries).values({
    id: randomUUID(),
    projectId,
    platform: "xiaohongshu",
    scheduledAt: now,
  }).run();
  db.insert(publishReceipts).values({
    id: randomUUID(),
    projectId,
    platform: "xiaohongshu",
  }).run();
  db.insert(projectReviewAdvice).values({
    id: randomUUID(),
    projectId,
    narrative: "复盘叙述",
    suggestionsJson: ["建议"],
    model: "fake",
  }).run();
  db.insert(weeklyReports).values({
    id: randomUUID(),
    weekStart: "2026-12-21",
    weekEnd: "2026-12-27",
    contentMarkdown: "# 周报",
    summaryJson: {} as never,
  }).run();
  db.insert(connectorSyncBatches).values({
    id: syncBatchId,
    platform: "xiaohongshu",
    adapterVersion: "1.1.0",
    startedAt: now,
  }).run();
  db.insert(connectorCommentBatches).values({
    id: commentBatchId,
    platform: "xiaohongshu",
    adapterVersion: "1.1.0",
    startedAt: now,
  }).run();
  db.insert(connectorComments).values({
    id: randomUUID(),
    commentKey: `xiaohongshu:${randomUUID()}`,
    platform: "xiaohongshu",
    workExternalId: "work-1",
    workTitle: "作品",
    commentId: randomUUID(),
    authorName: "读者",
    content: "评论内容",
    contentProjectId: projectId,
    batchId: commentBatchId,
  }).run();
  db.insert(commentInsights).values({
    id: randomUUID(),
    algorithmVersion: "rules-v1",
    commentCount: 1,
    platformsJson: ["xiaohongshu"],
    insightsJson: {} as never,
  }).run();
  db.insert(trafficRecords).values({
    id: randomUUID(),
    recordKey: `record-${randomUUID()}`,
    statDate: "2026-12-29",
    platform: "xiaohongshu",
    contentProjectId: projectId,
    title: "流量作品",
    source: "csv",
    batchId: syncBatchId,
  }).run();
  db.insert(toolCalls).values({
    id: toolCallId,
    runId,
    toolName: "get_project",
    argumentsJson: {},
    idempotencyKey: `${runId}:tool-1`,
  }).run();
  db.insert(approvals).values({
    id: randomUUID(),
    runId,
    toolCallId,
    toolName: "get_project",
    riskLevel: "read",
    argumentsJson: {},
    definitionFingerprint: "fingerprint",
    expiresAt: new Date(now.getTime() + 60_000),
  }).run();
  db.insert(usageLedger).values({
    id: randomUUID(),
    runId,
    provider: "fake",
    model: "fake-model",
  }).run();
  db.insert(skills).values({
    id: skillId,
    slug: "export-skill",
    name: "导出技能",
    body: "技能正文",
    appliesToJson: ["all"],
  }).run();
  db.insert(skillVersions).values({
    id: randomUUID(),
    skillId,
    version: 1,
    snapshotJson: {} as never,
  }).run();
  db.insert(dataSources).values({
    id: sourceId,
    name: "测试 MCP",
    configJson: {
      transport: "stdio",
      command: "node",
      args: ["server.js"],
      env: { MCP_SECRET: "mcp-env-secret-456" },
    },
    lastError: "failed with mcp-env-secret-456",
  }).run();
  db.insert(mcpToolGrants).values({
    id: randomUUID(),
    sourceId,
    toolName: "search",
    capability: "public_read",
    enabled: true,
  }).run();
  db.insert(mcpCallRecords).values({
    id: randomUUID(),
    sourceId,
    toolName: "search",
    capability: "public_read",
    status: "ok",
  }).run();
  db.insert(externalActions).values({
    id: randomUUID(),
    sourceId,
    toolName: "publish_note",
    capability: "publish",
    projectId,
    runId,
    argumentsJson: { title: "待确认" },
    argumentsHash: "args-hash",
    idempotencyKey: `action-${randomUUID()}`,
    expiresAt: new Date(now.getTime() + 60_000),
  }).run();
  db.insert(researchTracks).values({
    id: trackId,
    name: "测试赛道",
    keywordsJson: ["效率"],
    platformsJson: ["xiaohongshu"],
  }).run();
  db.insert(inspirationItems).values({
    id: randomUUID(),
    title: "灵感",
    sourceType: "manual",
    tagsJson: [],
    trackId,
    projectId,
  }).run();
  db.insert(accounts).values({ id: randomUUID(), platform: "xiaohongshu", name: "预留账号" }).run();
  db.insert(agentWorkers).values({ id: randomUUID(), lastSeenAt: now }).run();
}

describe("导出与清空校验", () => {
  it("来源校验要求同源有效头，拒绝缺失与跨站", () => {
    expect(isSameOriginRequest(headerReader({}), "http://127.0.0.1:3000/api/data/export")).toBe(false);
    expect(
      isSameOriginRequest(
        headerReader({ host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" }),
        "http://127.0.0.1:3000/api/data/export",
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        headerReader({
          host: "127.0.0.1:3000",
          origin: "http://evil.example:3000",
          "sec-fetch-site": "same-origin",
        }),
        "http://127.0.0.1:3000/api/data/export",
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        headerReader({ host: "127.0.0.1:3000", referer: "http://evil.example/x" }),
        "http://127.0.0.1:3000/api/data/export",
      ),
    ).toBe(false);
    expect(isSameOriginRequest(headerReader({ origin: "null", host: "127.0.0.1:3000" }))).toBe(false);
    expect(
      isSameOriginRequest(
        headerReader({
          host: "127.0.0.1:3000",
          origin: "http://127.0.0.1:3000",
          "sec-fetch-site": "same-origin",
        }),
        "http://127.0.0.1:3000/api/data/export",
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        headerReader({
          host: "127.0.0.1:3000",
          referer: "http://127.0.0.1:3000/settings/data",
          "sec-fetch-site": "same-origin",
        }),
        "http://127.0.0.1:3000/api/data/export",
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        headerReader({ host: "127.0.0.1:3000", "sec-fetch-site": "none" }),
        "http://localhost:3000/api/data/export",
      ),
    ).toBe(true);
  });

  it("清空确认参数校验严格文本与二次确认", () => {
    const valid = new FormData();
    valid.set("confirmation", CLEAR_ALL_CONFIRMATION_TEXT);
    valid.set("secondConfirm", "true");
    expect(parseClearAllDataForm(valid).ok).toBe(true);

    const wrongText = new FormData();
    wrongText.set("confirmation", "清空");
    wrongText.set("secondConfirm", "true");
    expect(parseClearAllDataForm(wrongText)).toEqual({
      ok: false,
      message: `请输入确认文本「${CLEAR_ALL_CONFIRMATION_TEXT}」。`,
    });

    const noSecond = new FormData();
    noSecond.set("confirmation", CLEAR_ALL_CONFIRMATION_TEXT);
    expect(parseClearAllDataForm(noSecond)).toEqual({
      ok: false,
      message: "需要二次确认后才能清空全部数据。",
    });
  });

  it("清空表清单覆盖全部应用表（保留迁移表与 FTS 影子表）", async () => {
    const db = await getDb();
    const rows = db.all<{ name: string }>(sql`
      SELECT name FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
        AND name NOT LIKE 'memory_fts%'
        AND name != '__drizzle_migrations'
    `);
    const actual = rows.map((row) => row.name).sort();
    expect(CLEAR_ALL_TABLE_NAMES.length).toBe(actual.length);
    expect([...CLEAR_ALL_TABLE_NAMES].sort()).toEqual(actual);
  });
});

describe("本地数据导出", () => {
  it("导出包含项目、偏好、记忆、运行与脱敏后的数据源，不包含密钥或令牌哈希", async () => {
    const project = await createProject({ title: "导出测试项目", body: "导出测试正文" });
    const preferences = await getStylePreferences();
    const updated = await updateStylePreferences({
      expectedRevision: preferences.revision,
      tone: "专业克制",
    });
    expect(updated.ok).toBe(true);
    const memory = await createMemory(project.id, "导出测试记忆：封面用数字清单", "project");
    const run = await createAgentRun({ projectId: project.id, input: "导出测试运行" });
    await seedAllTableRows(project.id, run.runId);

    await uploadAsset(project.id, {
      filename: "cover.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });

    const db = await getDb();
    const pairing = await createPairingCode(new Date());
    const exchanged = await exchangePairingCode(pairing.code, new Date());
    const tokenRow = db
      .select({ hash: connectorTokens.tokenHash })
      .from(connectorTokens)
      .where(eq(connectorTokens.id, exchanged.tokenId))
      .get();
    const usedCode = db
      .select({ hash: connectorPairingCodes.codeHash })
      .from(connectorPairingCodes)
      .get();
    expect(tokenRow?.hash).toBeTruthy();
    expect(usedCode?.hash).toBeTruthy();

    const exported = await exportLocalData(new Date("2026-12-30T03:00:00.000Z"));
    expect(exported.format).toBe("content-adapt-workbench-export");
    expect(exported.version).toBe(1);
    expect(exported.exportedAt).toBe("2026-12-30T03:00:00.000Z");
    expect(exported.data.projects.map((p) => p.id)).toContain(project.id);
    expect(exported.data.platformVariants).toHaveLength(1);
    expect(exported.data.assets).toHaveLength(1);
    expect(exported.data.assets[0]?.filename).toBe("cover.png");
    expect(exported.data.publishPacks).toHaveLength(1);
    expect(exported.data.stylePreferences[0]?.tone).toBe("专业克制");
    expect(exported.data.memoryEntries.map((m) => m.id)).toContain(memory.entry.id);
    expect(exported.data.memoryVersions.length).toBeGreaterThanOrEqual(1);
    expect(exported.data.agentRuns.map((r) => r.id)).toContain(run.runId);
    expect(exported.data.agentJobs.map((j) => j.runId)).toContain(run.runId);
    expect(exported.data.agentRunEvents.map((e) => e.runId)).toContain(run.runId);
    expect(exported.data.toolCalls.map((t) => t.runId)).toContain(run.runId);
    expect(exported.data.approvals.map((a) => a.runId)).toContain(run.runId);
    expect(exported.data.usageLedger.map((u) => u.runId)).toContain(run.runId);
    expect(exported.data.skills.map((s) => s.slug)).toContain("export-skill");
    expect(exported.data.skillVersions.length).toBeGreaterThanOrEqual(1);
    expect(exported.data.commentInsights).toHaveLength(1);

    const exportedSource = exported.data.dataSources[0];
    expect(exportedSource?.name).toBe("测试 MCP");
    expect(exportedSource?.config).toEqual({
      transport: "stdio",
      command: "node",
      args: ["server.js"],
      envKeys: ["MCP_SECRET"],
    });
    expect(exportedSource?.lastError).not.toContain("mcp-env-secret-456");

    const text = JSON.stringify(exported);
    expect(text).not.toContain("sk-test-export-secret-123");
    expect(text).not.toContain("mcp-env-secret-456");
    expect(text).not.toContain(tokenRow?.hash ?? "");
    expect(text).not.toContain(usedCode?.hash ?? "");
    expect(text).not.toContain("tokenHash");
    expect(text).not.toContain("codeHash");
    expect("connectorTokens" in exported.data).toBe(false);
    expect("connectorPairingCodes" in exported.data).toBe(false);
  });

  it("导出按范围过滤内容，并在设置范围包含脱敏模型配置与同步偏好", async () => {
    await createProject({ title: "范围过滤项目", body: "正文" });
    const db = await getDb();
    updateExportScope(db, { content: false, schedule: false, data: false, prefs: true });
    saveModelSettings(db, {
      provider: "openai",
      modelName: "gpt-4.1-mini",
      baseUrl: "https://api.example.com/v1",
      apiKey: "sk-export-settings-secret-999",
    });

    const exported = await exportLocalData(new Date("2026-12-30T03:00:00.000Z"));
    expect(exported.data.projects).toHaveLength(0);
    expect(exported.data.trafficRecords).toHaveLength(0);
    expect(exported.data.calendarEntries).toHaveLength(0);
    expect(exported.data.settings).toMatchObject({
      assistant: { confirmPublish: true },
      exportScope: { content: false, schedule: false, data: false, prefs: true },
      model: { provider: "openai", modelName: "gpt-4.1-mini", apiKeyConfigured: true },
    });
    const text = JSON.stringify(exported);
    expect(text).not.toContain("sk-export-settings-secret-999");
    expect(text).not.toContain("apiKey\"");
  });

  it("导出路由校验来源并返回下载响应", async () => {
    const project = await createProject({ title: "路由导出项目", body: "正文" });

    const rejected = await exportRouteGet(
      new Request("http://127.0.0.1:3000/api/data/export", {
        headers: { host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" },
      }),
    );
    expect(rejected.status).toBe(403);

    const response = await exportRouteGet(
      new Request("http://127.0.0.1:3000/api/data/export", {
        headers: {
          host: "127.0.0.1:3000",
          referer: "http://127.0.0.1:3000/settings/data",
          "sec-fetch-site": "same-origin",
        },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="workbench-data-.*\.json"$/);
    const body = (await response.json()) as { data: { projects: { id: string }[] } };
    expect(body.data.projects.map((p) => p.id)).toContain(project.id);
  });
});

describe("清空全部数据", () => {
  it("单事务清空业务表与 FTS、删除上传文件并使已配对令牌失效，重开为空且偏好恢复默认", async () => {
    const project = await createProject({ title: "清空测试项目", body: "清空测试正文" });
    const preferences = await getStylePreferences();
    await updateStylePreferences({ expectedRevision: preferences.revision, tone: "轻松" });
    const memory = await createMemory(project.id, "清空测试记忆内容", "project");
    const globalMemory = await createMemory(null, "全局记忆内容", "global");
    const run = await createAgentRun({ projectId: project.id, input: "清空测试运行" });
    await seedAllTableRows(project.id, run.runId);
    const asset = await uploadAsset(project.id, {
      filename: "to-clear.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    await fs.writeFile(path.join(uploadDir, "stray.txt"), "stray", "utf8");
    const pairing = await createPairingCode(new Date());
    const exchanged = await exchangePairingCode(pairing.code, new Date());
    const unusedPairing = await createPairingCode(new Date());
    expect(await authenticateConnectorToken(exchanged.token)).toEqual({ tokenId: exchanged.tokenId });

    const result = await clearAllData();
    expect(result.fileCleanupError).toBeNull();

    const db = await getDb();
    for (const tableName of CLEAR_ALL_TABLE_NAMES) {
      const row = db.get<{ count: number }>(
        sql.raw(`SELECT COUNT(*) AS count FROM "${tableName}"`),
      );
      expect(row?.count, tableName).toBe(0);
    }
    const ftsRow = db.get<{ count: number }>(sql.raw("SELECT COUNT(*) AS count FROM memory_fts"));
    expect(ftsRow?.count).toBe(0);
    const migrations = db.get<{ count: number }>(
      sql.raw('SELECT COUNT(*) AS count FROM "__drizzle_migrations"'),
    );
    expect(migrations?.count ?? 0).toBeGreaterThan(0);

    const uploads = await fs.readdir(uploadDir);
    expect(uploads).toEqual([]);
    await expect(fs.stat(path.join(uploadDir, asset.storagePath))).rejects.toThrow();
    expect(await authenticateConnectorToken(exchanged.token)).toBeNull();
    const oldPairing = await exchangePairingCode(pairing.code, new Date()).catch((error: unknown) => error);
    expect(oldPairing).toBeInstanceOf(Error);
    await expect(exchangePairingCode(unusedPairing.code, new Date())).rejects.toThrow();
    expect(await listProjects()).toEqual([]);
    expect(memory.entry.id).toBeTruthy();
    expect(globalMemory.entry.id).toBeTruthy();

    await closeDatabase();
    const reopened = await getDb();
    expect(await listProjects()).toEqual([]);
    expect(reopened.select().from(memoryEntries).all()).toEqual([]);
    expect(reopened.select().from(memoryVersions).all()).toEqual([]);
    const defaults = getStylePreferencesSync(reopened);
    expect(defaults.tone).toBe("");
    expect(defaults.lengthPreference).toBe("medium");
    expect(defaults.emojiUsage).toBe("sparing");
    expect(defaults.tagCount).toBeNull();
    expect(defaults.learnFromEdits).toBe(false);
    expect(defaults.autoMemoryEnabled).toBe(true);
    expect(defaults.revision).toBe(1);
  });
});

describe("删除单个内容项目", () => {
  it("清理项目版本、素材文件、项目级记忆 FTS 与运行级联，保留其他项目与全局偏好", async () => {
    const projectA = await createProject({ title: "待删除项目A", body: "正文A" });
    const projectB = await createProject({ title: "保留项目B", body: "正文B" });
    const preferences = await getStylePreferences();
    await updateStylePreferences({ expectedRevision: preferences.revision, tone: "保留偏好" });
    const projectMemory = await createMemory(projectA.id, "项目A专属记忆内容", "project");
    await createMemory(projectB.id, "项目B专属记忆内容", "project");
    const globalMemory = await createMemory(null, "全局保留记忆内容", "global");
    const runA = await createAgentRun({ projectId: projectA.id, input: "项目A对话消息" });
    const runB = await createAgentRun({ projectId: projectB.id, input: "项目B对话消息" });
    await seedAllTableRows(projectA.id, runA.runId);
    const assetA = await uploadAsset(projectA.id, {
      filename: "a.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    const assetB = await uploadAsset(projectB.id, {
      filename: "b.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });

    const result = await deleteProjectData(projectA.id);
    expect(result.fileCleanupError).toBeNull();

    const db = await getDb();
    expect(db.select().from(contentProjects).where(eq(contentProjects.id, projectA.id)).all()).toEqual([]);
    expect(db.select().from(platformVariants).where(eq(platformVariants.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(assets).where(eq(assets.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(publishPacks).where(eq(publishPacks.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(publishChecklists).where(eq(publishChecklists.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(calendarEntries).where(eq(calendarEntries.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(publishReceipts).where(eq(publishReceipts.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(projectReviewAdvice).where(eq(projectReviewAdvice.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(memoryEntries).where(eq(memoryEntries.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(memoryVersions).where(eq(memoryVersions.memoryId, projectMemory.entry.id)).all()).toEqual([]);
    expect(db.select().from(agentRuns).where(eq(agentRuns.projectId, projectA.id)).all()).toEqual([]);
    expect(db.select().from(agentJobs).where(eq(agentJobs.runId, runA.runId)).all()).toEqual([]);
    expect(db.select().from(agentRunEvents).where(eq(agentRunEvents.runId, runA.runId)).all()).toEqual([]);
    expect(db.select().from(toolCalls).where(eq(toolCalls.runId, runA.runId)).all()).toEqual([]);
    expect(db.select().from(approvals).where(eq(approvals.runId, runA.runId)).all()).toEqual([]);
    expect(db.select().from(usageLedger).where(eq(usageLedger.runId, runA.runId)).all()).toEqual([]);
    const retainedComments = db.select().from(connectorComments).all();
    expect(retainedComments).toHaveLength(1);
    expect(retainedComments[0]?.contentProjectId).toBeNull();
    const retainedTraffic = db.select().from(trafficRecords).all();
    expect(retainedTraffic).toHaveLength(1);
    expect(retainedTraffic[0]?.contentProjectId).toBeNull();
    const retainedInspirations = db.select().from(inspirationItems).all();
    expect(retainedInspirations).toHaveLength(1);
    expect(retainedInspirations[0]?.projectId).toBeNull();

    const ftsRows = db.all<{ memory_id: string }>(sql`SELECT memory_id FROM memory_fts`);
    expect(ftsRows.map((row) => row.memory_id)).not.toContain(projectMemory.entry.id);
    expect(ftsRows.map((row) => row.memory_id)).toContain(globalMemory.entry.id);
    expect(db.all(sql.raw("PRAGMA foreign_key_check"))).toEqual([]);

    await expect(fs.stat(path.join(uploadDir, assetA.storagePath))).rejects.toThrow();
    await expect(fs.stat(path.join(uploadDir, assetB.storagePath))).resolves.toBeTruthy();

    expect(await listProjects()).toHaveLength(1);
    expect((await listProjects())[0]?.id).toBe(projectB.id);
    expect(db.select().from(memoryEntries).where(eq(memoryEntries.id, globalMemory.entry.id)).all()).toHaveLength(1);
    expect(db.select().from(agentRuns).where(eq(agentRuns.id, runB.runId)).all()).toHaveLength(1);
    expect((await getStylePreferences()).tone).toBe("保留偏好");
  });
});
