import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDatabase } from "@/lib/db";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { createProject } from "@/lib/projects/service";
import { getWeekRange } from "./calendar";
import { updateProjectStatus } from "./inventory";
import {
  listProjectReceipts,
  markPlatformPublished,
  upsertPublishReceipt,
} from "./receipts";
import { listDueReminders } from "./reminders";
import {
  createCalendarEntry,
  deleteCalendarEntry,
  listCalendarEntries,
  listProjectCalendarEntries,
  updateCalendarEntry,
} from "./schedule";
import {
  PublishNotFoundError,
  PublishValidationError,
  type PublishFieldErrors,
  type ReceiptSource,
  type ReceiptStatus,
} from "./types";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-publish-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
  process.env.UPLOAD_DIR = path.join(tempRoot, "uploads");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  process.env.UPLOAD_DIR = originalUploadDir;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

async function makeProject(title = "发布测试项目") {
  return createProject({ title, body: "测试正文" });
}

async function expectValidationError(
  promise: Promise<unknown>,
  field: keyof PublishFieldErrors,
) {
  try {
    await promise;
    throw new Error(`Expected validation error on ${field}`);
  } catch (error) {
    expect(error).toBeInstanceOf(PublishValidationError);
    expect((error as PublishValidationError).fieldErrors[field]).toBeTruthy();
  }
}

describe("发布排期服务", () => {
  it("按 Asia/Shanghai 解析计划时间并存储为 UTC，列表带项目标题与默认回执", async () => {
    const project = await makeProject("排期项目");
    const row = await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-21T00:30",
    });
    expect(row.scheduledAt.toISOString()).toBe("2026-12-20T16:30:00.000Z");

    const entries = await listProjectCalendarEntries(project.id);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: row.id,
      projectId: project.id,
      projectTitle: "排期项目",
      platform: "xiaohongshu",
      receiptStatus: "pending",
      receiptSource: "manual",
      receiptPublishedAt: null,
      receiptLink: null,
    });

    const week = getWeekRange("2026-12-21");
    const inWeek = await listCalendarEntries({ start: week.start, end: week.end });
    expect(inWeek.map((entry) => entry.id)).toContain(row.id);

    const nextWeek = getWeekRange("2026-12-28");
    const outOfWeek = await listCalendarEntries({
      start: nextWeek.start,
      end: nextWeek.end,
    });
    expect(outOfWeek.map((entry) => entry.id)).not.toContain(row.id);
  });

  it("拒绝非法项目 ID、非法平台、空或非法计划时间", async () => {
    const missingId = randomUUID();
    await expectValidationError(
      createCalendarEntry({
        projectId: "not-a-uuid",
        platform: "xiaohongshu",
        scheduledAt: "2026-12-27T10:00",
      }),
      "projectId",
    );
    await expect(
      createCalendarEntry({
        projectId: missingId,
        platform: "xiaohongshu",
        scheduledAt: "2026-12-27T10:00",
      }),
    ).rejects.toBeInstanceOf(PublishNotFoundError);

    const project = await makeProject();
    await expectValidationError(
      createCalendarEntry({
        projectId: project.id,
        platform: "unknown-platform",
        scheduledAt: "2026-12-27T10:00",
      }),
      "platform",
    );
    await expectValidationError(
      createCalendarEntry({
        projectId: project.id,
        platform: "xiaohongshu",
        scheduledAt: "",
      }),
      "scheduledAt",
    );
    await expectValidationError(
      createCalendarEntry({
        projectId: project.id,
        platform: "xiaohongshu",
        scheduledAt: "2026-02-30T10:00",
      }),
      "scheduledAt",
    );
  });

  it("可修改和删除排期，非法或不存在排期被拒绝", async () => {
    const project = await makeProject("改期项目");
    const row = await createCalendarEntry({
      projectId: project.id,
      platform: "wechat",
      scheduledAt: "2026-12-27T08:00",
    });

    const updated = await updateCalendarEntry({
      id: row.id,
      scheduledAt: "2026-12-28T09:15",
    });
    expect(updated.scheduledAt.toISOString()).toBe("2026-12-28T01:15:00.000Z");

    await expectValidationError(
      updateCalendarEntry({ id: "not-a-uuid", scheduledAt: "2026-12-28T09:15" }),
      "id",
    );
    await expectValidationError(
      updateCalendarEntry({ id: row.id, scheduledAt: "invalid" }),
      "scheduledAt",
    );
    await expect(
      updateCalendarEntry({ id: randomUUID(), scheduledAt: "2026-12-28T09:15" }),
    ).rejects.toBeInstanceOf(PublishNotFoundError);

    const deleted = await deleteCalendarEntry(row.id);
    expect(deleted.id).toBe(row.id);
    expect(await listProjectCalendarEntries(project.id)).toEqual([]);

    await expect(deleteCalendarEntry(row.id)).rejects.toBeInstanceOf(
      PublishNotFoundError,
    );
    await expectValidationError(deleteCalendarEntry("not-a-uuid"), "id");
  });

  it("对不存在或非法 ID 的项目查询排期时拒绝", async () => {
    await expectValidationError(
      listProjectCalendarEntries("not-a-uuid"),
      "projectId",
    );
    await expect(
      listProjectCalendarEntries(randomUUID()),
    ).rejects.toBeInstanceOf(PublishNotFoundError);
  });
});

describe("发布回执服务", () => {
  it("未记录回执时返回四个平台的默认待发布回执", async () => {
    const project = await makeProject();
    const receipts = await listProjectReceipts(project.id);
    expect(receipts.map((receipt) => receipt.platform)).toEqual([...PLATFORM_IDS]);
    for (const receipt of receipts) {
      expect(receipt).toMatchObject({
        id: null,
        projectId: project.id,
        status: "pending",
        publishedAt: null,
        link: null,
        source: "manual",
        updatedAt: null,
      });
    }
  });

  it("默认来源为手动，可保存连接器来源，并按项目+平台幂等更新", async () => {
    const project = await makeProject();
    const first = await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      publishedAt: "2026-12-27T10:00",
      link: "https://www.xiaohongshu.com/explore/abc",
    });
    expect(first.id).toBeTruthy();
    expect(first.status).toBe("published");
    expect(first.source).toBe<ReceiptSource>("manual");
    expect(first.publishedAt?.toISOString()).toBe("2026-12-27T02:00:00.000Z");

    const second = await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "partial",
      publishedAt: "2026-12-27T11:00",
      link: "http://example.com/post",
      source: "connector",
    });
    expect(second.id).toBe(first.id);
    expect(second.status).toBe<ReceiptStatus>("partial");
    expect(second.source).toBe<ReceiptSource>("connector");
    expect(second.link).toBe("http://example.com/post");

    const receipts = await listProjectReceipts(project.id);
    const xhs = receipts.find((receipt) => receipt.platform === "xiaohongshu");
    expect(xhs?.status).toBe("partial");
    expect(xhs?.source).toBe("connector");
    expect(xhs?.publishedAt?.toISOString()).toBe("2026-12-27T03:00:00.000Z");
  });

  it("回退为待发布会清空发布时间与链接，且回执可再次修改", async () => {
    const project = await makeProject();
    await upsertPublishReceipt({
      projectId: project.id,
      platform: "douyin",
      status: "published",
      publishedAt: "2026-12-27T10:00",
      link: "https://www.douyin.com/video/1",
    });
    const rolledBack = await upsertPublishReceipt({
      projectId: project.id,
      platform: "douyin",
      status: "pending",
      publishedAt: "2026-12-27T10:00",
      link: "https://www.douyin.com/video/1",
    });
    expect(rolledBack).toMatchObject({
      status: "pending",
      publishedAt: null,
      link: null,
    });

    const partial = await upsertPublishReceipt({
      projectId: project.id,
      platform: "douyin",
      status: "partial",
      link: "https://www.douyin.com/video/2",
    });
    expect(partial.status).toBe("partial");
    expect(partial.publishedAt).toBeNull();
    expect(partial.link).toBe("https://www.douyin.com/video/2");
  });

  it("拒绝非法回执状态、发布时间与 URL，空链接允许", async () => {
    const project = await makeProject();
    const base = { projectId: project.id, platform: "xiaohongshu" };

    await expectValidationError(
      upsertPublishReceipt({ ...base, status: "done" }),
      "status",
    );
    await expectValidationError(
      upsertPublishReceipt({ ...base, status: "published", source: "bot" }),
      "source",
    );
    await expectValidationError(
      upsertPublishReceipt({
        ...base,
        status: "published",
        publishedAt: "2026-02-30T10:00",
      }),
      "publishedAt",
    );

    for (const link of [
      "not-a-url",
      "www.example.com/post",
      "javascript:alert(1)",
      "ftp://example.com/post",
      "//example.com/post",
      `https://example.com/${"a".repeat(2048)}`,
    ]) {
      await expectValidationError(
        upsertPublishReceipt({ ...base, status: "published", link }),
        "link",
      );
    }

    await expectValidationError(
      upsertPublishReceipt({ ...base, status: "published", projectId: "bad" }),
      "projectId",
    );
    await expectValidationError(
      upsertPublishReceipt({ ...base, status: "published", platform: "bad" }),
      "platform",
    );
    await expect(
      upsertPublishReceipt({
        projectId: randomUUID(),
        platform: "xiaohongshu",
        status: "published",
      }),
    ).rejects.toBeInstanceOf(PublishNotFoundError);

    const emptyLink = await upsertPublishReceipt({
      ...base,
      status: "published",
      link: "",
    });
    expect(emptyLink.link).toBeNull();
  });

  it("排期列表回显回执状态，回执回退后同步更新", async () => {
    const project = await makeProject("回执回显");
    await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-27T10:00",
    });
    await createCalendarEntry({
      projectId: project.id,
      platform: "douyin",
      scheduledAt: "2026-12-27T10:00",
    });

    await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
    });
    let entries = await listProjectCalendarEntries(project.id);
    expect(
      entries.find((entry) => entry.platform === "xiaohongshu")?.receiptStatus,
    ).toBe("published");
    expect(entries.find((entry) => entry.platform === "douyin")?.receiptStatus).toBe(
      "pending",
    );

    await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "partial",
    });
    entries = await listProjectCalendarEntries(project.id);
    expect(
      entries.find((entry) => entry.platform === "xiaohongshu")?.receiptStatus,
    ).toBe("partial");
  });

  it("快捷标记已发布会保留已有链接并记为手动来源", async () => {
    const project = await makeProject("快捷标记");
    await createCalendarEntry({
      projectId: project.id,
      platform: "shipinhao",
      scheduledAt: "2026-12-27T10:00",
    });
    await upsertPublishReceipt({
      projectId: project.id,
      platform: "shipinhao",
      status: "partial",
      link: "https://channels.weixin.qq.com/post/1",
      source: "connector",
    });

    const now = new Date("2026-12-27T05:00:00.000Z");
    const marked = await markPlatformPublished(project.id, "shipinhao", now);
    expect(marked).toMatchObject({
      status: "published",
      link: "https://channels.weixin.qq.com/post/1",
      source: "manual",
    });
    expect(marked.publishedAt?.toISOString()).toBe(now.toISOString());

    const entries = await listProjectCalendarEntries(project.id);
    expect(entries[0]).toMatchObject({
      receiptStatus: "published",
      receiptLink: "https://channels.weixin.qq.com/post/1",
    });

    await expectValidationError(
      markPlatformPublished(project.id, "unknown"),
      "platform",
    );
    await expect(
      markPlatformPublished(randomUUID(), "shipinhao", now),
    ).rejects.toBeInstanceOf(PublishNotFoundError);
    await expectValidationError(
      listProjectReceipts("not-a-uuid"),
      "projectId",
    );
    await expect(listProjectReceipts(randomUUID())).rejects.toBeInstanceOf(
      PublishNotFoundError,
    );
  });
});

describe("内容库存状态与站内提醒", () => {
  it("项目状态可独立改为待发布/已发布，且不自动联动回执", async () => {
    const project = await makeProject("库存状态");
    expect(project.status).toBe("draft");

    const pending = await updateProjectStatus({
      projectId: project.id,
      status: "pending",
    });
    expect(pending.status).toBe("pending");

    const published = await updateProjectStatus({
      projectId: project.id,
      status: "published",
    });
    expect(published.status).toBe("published");

    const receipts = await listProjectReceipts(project.id);
    expect(receipts.every((receipt) => receipt.status === "pending")).toBe(true);

    await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
    });
    const afterReceipt = await updateProjectStatus({
      projectId: project.id,
      status: "draft",
    });
    expect(afterReceipt.status).toBe("draft");

    await expectValidationError(
      updateProjectStatus({ projectId: project.id, status: "archived" }),
      "status",
    );
    await expect(
      updateProjectStatus({ projectId: randomUUID(), status: "pending" }),
    ).rejects.toBeInstanceOf(PublishNotFoundError);
  });

  it("站内提醒返回已逾期与 24 小时内未发布排期，排除已发布和远期排期", async () => {
    const project = await makeProject("提醒项目");
    const now = new Date("2026-12-27T04:00:00.000Z");
    const overdue = await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(),
    });
    const upcoming = await createCalendarEntry({
      projectId: project.id,
      platform: "douyin",
      scheduledAt: new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString(),
    });
    await createCalendarEntry({
      projectId: project.id,
      platform: "wechat",
      scheduledAt: new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString(),
    });
    const done = await createCalendarEntry({
      projectId: project.id,
      platform: "shipinhao",
      scheduledAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
    });
    await upsertPublishReceipt({
      projectId: project.id,
      platform: "shipinhao",
      status: "published",
    });

    const reminders = (await listDueReminders(now)).filter(
      (item) => item.projectId === project.id,
    );
    expect(reminders.map((item) => ({ id: item.id, kind: item.reminderKind }))).toEqual([
      { id: overdue.id, kind: "overdue" },
      { id: upcoming.id, kind: "upcoming" },
    ]);
    expect(reminders.map((item) => item.id)).not.toContain(done.id);
  });
});
