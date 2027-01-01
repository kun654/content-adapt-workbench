import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { uploadAsset } from "@/lib/assets/service";
import { closeDatabase } from "@/lib/db";
import { initializeVariant } from "@/lib/content/service";
import { saveVariantWithSpecCheck } from "@/lib/content/rules/service";
import { listProjectPublishJobs } from "@/lib/extension/jobs";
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
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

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

async function addImage(projectId: string, filename = "cover.png") {
  await uploadAsset(projectId, {
    filename,
    mimeType: "image/png",
    bytes: PNG_BYTES,
  });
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

  it("到点且开启自动发布的排期只创建扩展任务并入队一次，不伪造本地回执", async () => {
    const project = await makeProject("到点发布作品");
    await addImage(project.id);
    await addValidVariant(project.id, "xiaohongshu");
    const entry = await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });

    const result = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(result.queued).toBeGreaterThanOrEqual(1);

    const jobs = await listProjectPublishJobs(project.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      platform: "xiaohongshu",
      mode: "publish",
      source: "schedule",
      calendarEntryId: entry.id,
      status: "queued",
      mediaKind: "image",
    });

    const receipts = await listProjectReceipts(project.id);
    expect(receipts.filter((receipt) => receipt.status === "published")).toEqual([]);
    const entries = await listProjectCalendarEntries(project.id);
    expect(entries.find((item) => item.id === entry.id)?.receiptStatus).not.toBe("published");
    const reloaded = await getProject(project.id);
    expect(reloaded?.status).not.toBe("published");

    const again = await runDueAutomation(new Date("2026-12-20T03:05:00.000Z"));
    expect(again.queued).toBe(0);
    expect(await listProjectPublishJobs(project.id)).toHaveLength(1);
  });

  it("未到点、未开启自动发布或总开关关闭时不会入队", async () => {
    const project = await makeProject("不自动发布作品");
    await addImage(project.id);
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
    expect(futureResult.queued).toBe(0);
    expect(await listProjectPublishJobs(project.id)).toHaveLength(0);

    await updateAutomationSettings({ masterEnabled: false });
    const pausedResult = await runDueAutomation(new Date("2026-12-26T03:00:00.000Z"));
    expect(pausedResult).toEqual({ processed: 0, queued: 0, skipped: 0 });
    expect(await listProjectPublishJobs(project.id)).toHaveLength(0);
    expect(
      (await listProjectReceipts(project.id)).filter((item) => item.status === "published"),
    ).toEqual([]);
  });

  it("缺少内容、硬上限超限或平台不支持自动发布时跳过，关闭发布前检查也不会绕过硬限制", async () => {
    const missingProject = await makeProject("缺少内容作品");
    await addImage(missingProject.id);
    await createCalendarEntry({
      projectId: missingProject.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });
    const missingResult = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(missingResult.skipped).toBeGreaterThanOrEqual(1);
    expect(await listProjectPublishJobs(missingProject.id)).toHaveLength(0);

    const longProject = await makeProject("这是一条超过二十个字的小红书硬上限标题用于触发检查");
    await addImage(longProject.id);
    await initializeVariant({ projectId: longProject.id, platform: "xiaohongshu", mode: "master" });
    await createCalendarEntry({
      projectId: longProject.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });
    const skipped = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(skipped.skipped).toBeGreaterThanOrEqual(1);
    expect(await listProjectPublishJobs(longProject.id)).toHaveLength(0);

    await updateAutomationSettings({ precheckEnabled: false });
    const bypassed = await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(bypassed.queued).toBe(0);
    expect(await listProjectPublishJobs(longProject.id)).toHaveLength(0);
    expect(
      (await listProjectReceipts(longProject.id)).filter((item) => item.status === "published"),
    ).toEqual([]);

    const wechatProject = await makeProject("公众号自动发布不支持");
    await addImage(wechatProject.id);
    await addValidVariant(wechatProject.id, "wechat");
    await createCalendarEntry({
      projectId: wechatProject.id,
      platform: "wechat",
      scheduledAt: "2026-12-20T10:00",
      autoPublish: true,
    });
    await runDueAutomation(new Date("2026-12-20T03:00:00.000Z"));
    expect(await listProjectPublishJobs(wechatProject.id)).toHaveLength(0);
  });
});

describe("立即发布", () => {
  it("要求所选平台已生成内容，成功后只创建扩展任务不直接记为已发布", async () => {
    const project = await makeProject("立即发布作品");
    await addImage(project.id);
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
    const jobs = await listProjectPublishJobs(project.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      platform: "xiaohongshu",
      mode: "publish",
      source: "manual",
      status: "queued",
    });
    const receipts = await listProjectReceipts(project.id);
    expect(receipts[0]).toMatchObject({ status: "pending" });
    expect((await getProject(project.id))?.status).not.toBe("published");
  });

  it("公众号立即发布只创建填好待确认任务", async () => {
    const project = await makeProject("公众号立即发布作品");
    await addValidVariant(project.id, "wechat");
    await publishProjectImmediately({
      projectId: project.id,
      platforms: ["wechat"],
    });
    const jobs = await listProjectPublishJobs(project.id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ platform: "wechat", mode: "fill", status: "queued" });
  });
});
