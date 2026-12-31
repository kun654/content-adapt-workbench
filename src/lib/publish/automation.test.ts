import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase } from "@/lib/db";
import { initializeVariant } from "@/lib/content/service";
import { saveVariantWithSpecCheck } from "@/lib/content/rules/service";
import { createProject, getProject } from "@/lib/projects/service";
import {
  getAutomationSettings,
  runDueAutomation,
  updateAutomationSettings,
} from "./automation";
import { MissingVariantContentError, publishProjectImmediately } from "./immediate";
import { listProjectReceipts } from "./receipts";
import { createCalendarEntry, listProjectCalendarEntries } from "./schedule";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-automation-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
  process.env.UPLOAD_DIR = path.join(tempRoot, "uploads");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  process.env.UPLOAD_DIR = originalUploadDir;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  await updateAutomationSettings({
    masterEnabled: true,
    autoPublishEnabled: true,
    precheckEnabled: true,
    backfillEnabled: true,
  });
});

async function makeProject(title = "自动化作品") {
  return createProject({ title, body: "这是一段用于自动化测试的作品正文。" });
}

async function addValidVariant(projectId: string, platform = "xiaohongshu") {
  await initializeVariant({ projectId, platform, mode: "master" });
  await saveVariantWithSpecCheck(projectId, platform, {
    titleCandidates: ["简短标题", "备用标题二", "备用标题三"],
    selectedTitleIndex: 0,
    body: "这是一段简短且合规的平台正文内容。",
    tags: ["测试"],
    intro: "",
    coverText: "封面",
  });
}

describe("发布自动化配置与执行钩子", () => {
  it("默认设置与持久化更新", async () => {
    const initial = await getAutomationSettings();
    expect(initial).toMatchObject({
      masterEnabled: true,
      autoPublishEnabled: true,
      precheckEnabled: true,
      backfillEnabled: true,
    });

    const updated = await updateAutomationSettings({
      masterEnabled: false,
      precheckEnabled: false,
    });
    expect(updated.masterEnabled).toBe(false);
    expect(updated.precheckEnabled).toBe(false);
    expect(updated.autoPublishEnabled).toBe(true);

    const reloaded = await getAutomationSettings();
    expect(reloaded.masterEnabled).toBe(false);
    expect(reloaded.precheckEnabled).toBe(false);
  });

  it("到点且开启自动发布的排期会写入本地发布结果并更新作品状态", async () => {
    const project = await makeProject("到点发布作品");
    await addValidVariant(project.id, "xiaohongshu");
    const entry = await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });

    const result = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(result.published).toBeGreaterThanOrEqual(1);

    const entries = await listProjectCalendarEntries(project.id);
    expect(entries.find((item) => item.id === entry.id)?.receiptStatus).toBe("published");
    const receipts = await listProjectReceipts(project.id);
    expect(receipts[0]).toMatchObject({
      platform: "xiaohongshu",
      status: "published",
      source: "automation",
    });
    const reloaded = await getProject(project.id);
    expect(reloaded?.status).toBe("published");
  });

  it("未到点、未开启自动发布或总开关关闭时不会发布", async () => {
    const project = await makeProject("不自动发布作品");
    await addValidVariant(project.id, "xiaohongshu");
    await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-21T10:00",
      autoPublish: false,
    });
    await createCalendarEntry({
      projectId: project.id,
      platform: "wechat",
      scheduledAt: "2026-12-25T10:00",
      autoPublish: true,
    });

    const futureResult = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(futureResult.published).toBe(0);
    expect(
      (await listProjectReceipts(project.id)).filter((item) => item.status === "published"),
    ).toEqual([]);

    await updateAutomationSettings({ masterEnabled: false });
    const pausedResult = await runDueAutomation(new Date("2026-12-26T03:00:00.000Z"));
    expect(pausedResult).toEqual({ processed: 0, published: 0, skipped: 0 });
    expect(
      (await listProjectReceipts(project.id)).filter((item) => item.status === "published"),
    ).toEqual([]);
  });

  it("缺少平台内容或存在硬上限超限时跳过，关闭发布前检查后按排期发布", async () => {
    const missingProject = await makeProject("缺少内容作品");
    await createCalendarEntry({
      projectId: missingProject.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });
    const missingResult = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(missingResult.skipped).toBeGreaterThanOrEqual(1);
    expect(
      (await listProjectReceipts(missingProject.id)).filter((item) => item.status === "published"),
    ).toEqual([]);

    const longProject = await makeProject("这是一条超过二十个字的小红书硬上限标题用于触发检查");
    await initializeVariant({ projectId: longProject.id, platform: "xiaohongshu", mode: "master" });
    await createCalendarEntry({
      projectId: longProject.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });
    const skipped = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(skipped.skipped).toBeGreaterThanOrEqual(1);
    expect(
      (await listProjectReceipts(longProject.id)).filter((item) => item.status === "published"),
    ).toEqual([]);

    await updateAutomationSettings({ precheckEnabled: false });
    const bypassed = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(bypassed.published).toBeGreaterThanOrEqual(1);
    expect((await listProjectReceipts(longProject.id))[0]?.source).toBe("automation");
  });
});

describe("立即发布", () => {
  it("要求所有所选平台已生成内容，成功后记为已发布", async () => {
    const project = await makeProject("立即发布作品");
    await addValidVariant(project.id, "xiaohongshu");

    await expect(
      publishProjectImmediately({
        projectId: project.id,
        platforms: ["xiaohongshu", "douyin"],
      }),
    ).rejects.toBeInstanceOf(MissingVariantContentError);

    const result = await publishProjectImmediately({
      projectId: project.id,
      platforms: ["xiaohongshu"],
    });
    expect(result).toEqual({ projectId: project.id, platforms: ["xiaohongshu"] });
    const receipts = await listProjectReceipts(project.id);
    expect(receipts[0]).toMatchObject({
      platform: "xiaohongshu",
      status: "published",
      source: "manual",
    });
    expect((await getProject(project.id))?.status).toBe("published");
  });
});
