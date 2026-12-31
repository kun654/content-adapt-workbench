import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDatabase } from "@/lib/db";
import { createProject } from "@/lib/projects/service";
import {
  buildPublishAssistView,
  copyChecklistKey,
  getPublishChecklist,
  resetPublishChecklist,
  setPublishChecklistItem,
} from "./assist";
import {
  PLATFORM_PUBLISH_CONFIGS,
  resolvePublishEntryUrl,
} from "./platform-config";
import { PublishNotFoundError, PublishValidationError } from "./types";
import type { PlatformVariant } from "@/lib/content/service";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-assist-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

const variant: PlatformVariant = {
  id: "variant-1",
  projectId: "project-1",
  platform: "xiaohongshu",
  titleCandidates: ["标题甲", "标题乙", ""],
  selectedTitleIndex: 1,
  body: "正文内容",
  tags: ["标签一", "标签二"],
  intro: "简介内容",
  coverText: "封面文案",
  status: "draft",
  batch: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const assets = [
  {
    id: "a1",
    projectId: "project-1",
    filename: "one.png",
    mimeType: "image/png",
    size: 10,
    storagePath: "project-1/a1.png",
    durationSeconds: null,
    sortOrder: 0,
    createdAt: new Date(),
  },
];

describe("发布辅助 A：入口回退、复制引导与核对清单", () => {
  it("发布页 URL 缺失或非法时回退主页，配置集中且含四平台字段顺序与需手动项", () => {
    const config = PLATFORM_PUBLISH_CONFIGS.xiaohongshu;
    expect(resolvePublishEntryUrl(config)).toEqual({
      url: config.publishUrl,
      fallbackUsed: false,
    });
    expect(
      resolvePublishEntryUrl({
        publishUrl: "not-a-url",
        fallbackUrl: "https://creator.xiaohongshu.com/",
        dashboardUrl: "https://creator.xiaohongshu.com/",
      }),
    ).toEqual({ url: "https://creator.xiaohongshu.com/", fallbackUsed: true });
    expect(
      resolvePublishEntryUrl({
        publishUrl: "javascript:alert(1)",
        fallbackUrl: "bad",
        dashboardUrl: "https://creator.xiaohongshu.com/",
      }),
    ).toEqual({ url: "https://creator.xiaohongshu.com/", fallbackUsed: true });
    expect(resolvePublishEntryUrl(undefined)).toEqual({ url: null, fallbackUsed: true });

    for (const platform of Object.keys(PLATFORM_PUBLISH_CONFIGS)) {
      const item = PLATFORM_PUBLISH_CONFIGS[platform as keyof typeof PLATFORM_PUBLISH_CONFIGS];
      expect(item.fieldOrder).toEqual([
        "title",
        "body",
        "tags",
        "intro",
        "coverText",
        "assets",
      ]);
      expect(item.manualFields.length).toBeGreaterThan(0);
      expect(item.checklist.length).toBeGreaterThan(0);
    }
  });

  it("按字段顺序生成复制项与已复制勾选状态，并包含素材清单", () => {
    const config = PLATFORM_PUBLISH_CONFIGS.xiaohongshu;
    const view = buildPublishAssistView(config, variant, assets, [
      copyChecklistKey("title"),
      "fields-complete",
    ]);
    expect(view.copyItems.map((item) => item.key)).toEqual(config.fieldOrder);
    expect(view.copyItems.find((item) => item.key === "title")).toMatchObject({
      value: "标题乙",
      checked: true,
    });
    expect(view.copyItems.find((item) => item.key === "tags")?.value).toBe("标签一, 标签二");
    expect(view.copyItems.find((item) => item.key === "assets")?.value).toBe("1. one.png");
    expect(view.copyItems.find((item) => item.key === "body")?.checked).toBe(false);
    expect(view.checklist.find((item) => item.key === "fields-complete")?.checked).toBe(true);
    expect(view.checklist.find((item) => item.key === "manual-fields")?.label).toContain(
      "位置",
    );
  });

  it("核对清单勾选状态按项目 + 平台持久化、可重置，并拒绝非法项", async () => {
    const project = await createProject({ title: "辅助测试", body: "正文" });
    expect(await getPublishChecklist(project.id, "xiaohongshu")).toEqual([]);

    await setPublishChecklistItem({
      projectId: project.id,
      platform: "xiaohongshu",
      itemKey: "fields-complete",
      checked: true,
    });
    await setPublishChecklistItem({
      projectId: project.id,
      platform: "xiaohongshu",
      itemKey: "copy:title",
      checked: true,
    });
    expect(await getPublishChecklist(project.id, "xiaohongshu")).toEqual([
      "fields-complete",
      "copy:title",
    ]);
    // 其他平台互不影响。
    expect(await getPublishChecklist(project.id, "wechat")).toEqual([]);

    await setPublishChecklistItem({
      projectId: project.id,
      platform: "xiaohongshu",
      itemKey: "fields-complete",
      checked: false,
    });
    expect(await getPublishChecklist(project.id, "xiaohongshu")).toEqual(["copy:title"]);

    await expect(
      setPublishChecklistItem({
        projectId: project.id,
        platform: "xiaohongshu",
        itemKey: "not-an-item",
        checked: true,
      }),
    ).rejects.toBeInstanceOf(PublishValidationError);

    await expect(
      setPublishChecklistItem({
        projectId: "00000000-0000-4000-8000-000000000000",
        platform: "xiaohongshu",
        itemKey: "fields-complete",
        checked: true,
      }),
    ).rejects.toBeInstanceOf(PublishNotFoundError);

    await resetPublishChecklist(project.id, "xiaohongshu");
    expect(await getPublishChecklist(project.id, "xiaohongshu")).toEqual([]);
  });
});
