import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { moveAsset, uploadAsset } from "@/lib/assets/service";
import { closeDatabase, getDb } from "@/lib/db";
import { publishPacks } from "@/lib/db/schema";
import { createProject, deleteProject } from "@/lib/projects/service";
import {
  buildPublishPack,
  createPublishPackSnapshot,
  formatPublishPackJson,
  formatPublishPackMarkdown,
} from "./publish-pack";
import {
  ContentNotFoundError,
  ContentValidationError,
  getVariant,
  initializeVariant,
  listVariants,
  saveVariant,
} from "./service";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-content-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
  process.env.UPLOAD_DIR = path.join(tempRoot, "uploads");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  process.env.UPLOAD_DIR = originalUploadDir;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

function variantPayload(overrides: Record<string, unknown> = {}) {
  return {
    titleCandidates: ["备选一", "备选二", "备选三"],
    selectedTitleIndex: 0,
    body: "正文",
    tags: ["标签一"],
    intro: "简介",
    coverText: "封面",
    ...overrides,
  };
}

describe("平台版本服务", () => {
  it("从母稿初始化与新建空白版本，重复初始化不覆盖已有版本", async () => {
    const project = await createProject({ title: "母稿标题", body: "母稿正文" });
    const fromMaster = await initializeVariant({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "master",
    });
    expect(fromMaster.titleCandidates).toEqual(["母稿标题", "", ""]);
    expect(fromMaster.selectedTitleIndex).toBe(0);
    expect(fromMaster.body).toBe("母稿正文");
    expect(fromMaster.tags).toEqual([]);
    expect(fromMaster.status).toBe("draft");
    expect(fromMaster.batch).toBe(1);

    await saveVariant(project.id, "xiaohongshu", variantPayload({ titleCandidates: ["一", "二", "三"] }));
    const again = await initializeVariant({ projectId: project.id, platform: "xiaohongshu", mode: "blank" });
    expect(again.titleCandidates).toEqual(["一", "二", "三"]);

    const blank = await initializeVariant({ projectId: project.id, platform: "douyin", mode: "blank" });
    expect(blank.titleCandidates).toEqual(["", "", ""]);
    expect(blank.body).toBe("");
    expect(blank.selectedTitleIndex).toBe(0);
    expect((await listVariants(project.id)).map((item) => item.platform).sort()).toEqual([
      "douyin",
      "xiaohongshu",
    ]);
  });

  it("拒绝不存在的项目与非法初始化参数", async () => {
    await expect(
      initializeVariant({ projectId: randomUUID(), platform: "wechat", mode: "master" }),
    ).rejects.toThrow(ContentNotFoundError);
    await expect(
      initializeVariant({ projectId: "bad-id", platform: "wechat", mode: "master" }),
    ).rejects.toBeInstanceOf(ContentValidationError);
    await expect(
      initializeVariant({ projectId: randomUUID(), platform: "unknown-platform", mode: "master" }),
    ).rejects.toBeInstanceOf(ContentValidationError);
    await expect(
      initializeVariant({ projectId: randomUUID(), platform: "wechat", mode: "other" }),
    ).rejects.toBeInstanceOf(ContentValidationError);
  });

  it("保存时校验标题候选、选定索引与归属平台，并更新选定标题", async () => {
    const project = await createProject({ title: "校验项目", body: "正文" });
    const other = await createProject({ title: "另一个项目", body: "正文" });
    await expect(saveVariant(project.id, "wechat", variantPayload())).rejects.toThrow(ContentNotFoundError);
    await initializeVariant({ projectId: project.id, platform: "wechat", mode: "blank" });

    const invalidCandidate = await saveVariant(
      project.id,
      "wechat",
      variantPayload({ titleCandidates: ["一", "", "三"] }),
    ).catch((error: unknown) => error);
    expect(invalidCandidate).toBeInstanceOf(ContentValidationError);
    expect((invalidCandidate as ContentValidationError).fieldErrors).toMatchObject({
      titleCandidates: [undefined, "请填写标题候选"],
    });

    const invalidSelected = await saveVariant(
      project.id,
      "wechat",
      variantPayload({ selectedTitleIndex: 3 }),
    ).catch((error: unknown) => error);
    expect(invalidSelected).toBeInstanceOf(ContentValidationError);
    expect((invalidSelected as ContentValidationError).fieldErrors).toMatchObject({
      selectedTitleIndex: "选定标题必须是 3 个标题候选之一",
    });
    await expect(
      saveVariant(project.id, "unknown-platform", variantPayload()),
    ).rejects.toBeInstanceOf(ContentValidationError);

    const saved = await saveVariant(
      project.id,
      "wechat",
      variantPayload({
        titleCandidates: [" 标题一 ", "标题二", "标题三"],
        selectedTitleIndex: 2,
        body: "  新正文  ",
        tags: ["效率"],
        intro: " 新简介 ",
        coverText: " 新封面 ",
      }),
    );
    expect(saved.titleCandidates).toEqual(["标题一", "标题二", "标题三"]);
    expect(saved.selectedTitleIndex).toBe(2);
    expect(saved.body).toBe("新正文");
    expect(saved.intro).toBe("新简介");
    expect(saved.coverText).toBe("新封面");
    expect(saved.updatedAt.getTime()).toBeGreaterThanOrEqual(saved.createdAt.getTime());
    expect((await getVariant(other.id, "wechat"))).toBeNull();
    expect(await getVariant(project.id, "unknown-platform")).toBeNull();
  });

  it("删除项目时级联清理版本、素材与发布包记录", async () => {
    const project = await createProject({ title: "级联项目", body: "正文" });
    await initializeVariant({ projectId: project.id, platform: "wechat", mode: "master" });
    await uploadAsset(project.id, { filename: "a.png", mimeType: "image/png", bytes: PNG_BYTES });
    await createPublishPackSnapshot(project.id);
    await deleteProject(project.id);
    expect(await listVariants(project.id)).toEqual([]);
    const db = await getDb();
    const packs = await db.select().from(publishPacks);
    expect(packs.filter((pack) => pack.projectId === project.id)).toEqual([]);
  });
});

describe("发布包生成与导出", () => {
  it("按平台分组、保留素材顺序并生成 Markdown/JSON", async () => {
    const project = await createProject({ title: "早起方法", body: "母稿正文" });
    await initializeVariant({ projectId: project.id, platform: "wechat", mode: "master" });
    await saveVariant(
      project.id,
      "wechat",
      variantPayload({
        titleCandidates: ["公众号一", "公众号二", "公众号三"],
        selectedTitleIndex: 1,
        body: "公众号正文",
        tags: ["效率", "早起"],
        intro: "公众号简介",
        coverText: "早安封面",
      }),
    );
    await initializeVariant({ projectId: project.id, platform: "xiaohongshu", mode: "master" });
    await saveVariant(
      project.id,
      "xiaohongshu",
      variantPayload({
        titleCandidates: ["小红书一", "小红书二", "小红书三"],
        selectedTitleIndex: 2,
        body: "小红书正文",
        tags: ["自律"],
        intro: "小红书简介",
        coverText: "小红书封面",
      }),
    );
    const coverA = await uploadAsset(project.id, {
      filename: "a-cover.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    const coverB = await uploadAsset(project.id, {
      filename: "b-detail.jpg",
      mimeType: "image/jpeg",
      bytes: JPEG_BYTES,
    });
    await moveAsset(project.id, coverB.id, "up");

    const generatedAt = new Date("2026-12-26T08:00:00.000Z");
    const pack = await buildPublishPack(project.id, generatedAt);
    expect(pack.project).toEqual({ id: project.id, title: "早起方法", status: "draft" });
    expect(pack.generatedAt).toBe(generatedAt.toISOString());
    expect(pack.platforms.map((item) => item.platform)).toEqual(["xiaohongshu", "wechat"]);
    const wechat = pack.platforms[1];
    expect(wechat.platformName).toBe("公众号");
    expect(wechat.selectedTitleIndex).toBe(1);
    expect(wechat.selectedTitle).toBe("公众号二");
    expect(wechat.tags).toEqual(["效率", "早起"]);
    expect(wechat.intro).toBe("公众号简介");
    expect(wechat.coverText).toBe("早安封面");
    expect(wechat.assets.map((asset) => asset.filename)).toEqual(["b-detail.jpg", "a-cover.png"]);
    expect(wechat.assets.map((asset) => asset.sortOrder)).toEqual([0, 1]);
    expect(wechat.assets[0]).toMatchObject({ id: coverB.id, mimeType: "image/jpeg", size: JPEG_BYTES.byteLength });
    expect(wechat.assets[1].id).toBe(coverA.id);

    const markdown = formatPublishPackMarkdown(pack);
    expect(markdown).toContain("# 早起方法 发布包");
    expect(markdown).toContain("## 小红书（xiaohongshu）");
    expect(markdown).toContain("## 公众号（wechat）");
    expect(markdown).toContain("1. 公众号一");
    expect(markdown).toContain("2. 公众号二（选定）");
    expect(markdown).toContain("3. 公众号三");
    expect(markdown).toContain("公众号正文");
    expect(markdown).toContain("效率、早起");
    expect(markdown).toContain("公众号简介");
    expect(markdown).toContain("早安封面");
    const wechatSection = markdown.split("## 公众号（wechat）")[1];
    expect(wechatSection.indexOf("1. b-detail.jpg")).toBeGreaterThan(-1);
    expect(wechatSection.indexOf("1. b-detail.jpg")).toBeLessThan(wechatSection.indexOf("2. a-cover.png"));

    const json = JSON.parse(formatPublishPackJson(pack));
    expect(json).toEqual(pack);
    expect(json.platforms).toHaveLength(2);
  });

  it("导出时保存发布包快照并递增版本号", async () => {
    const project = await createProject({ title: "快照项目", body: "正文" });
    await initializeVariant({ projectId: project.id, platform: "shipinhao", mode: "master" });
    const first = await createPublishPackSnapshot(project.id);
    const second = await createPublishPackSnapshot(project.id);
    expect(first.version).toBe(1);
    expect(second.version).toBe(2);
    expect(first.pack.version).toBe(1);
    expect(second.pack.version).toBe(2);
    expect(first.projectId).toBe(project.id);
    expect(second.pack.platforms[0].platform).toBe("shipinhao");
    expect(second.pack.platforms[0].selectedTitle).toBe("快照项目");

    const db = await getDb();
    const rows = await db.select().from(publishPacks);
    const projectRows = rows.filter((row) => row.projectId === project.id);
    expect(projectRows.map((row) => row.version).sort()).toEqual([1, 2]);
    expect(projectRows.find((row) => row.version === 1)?.contentJson).toEqual(first.pack);
    expect(projectRows.find((row) => row.version === 2)?.assetsJson).toEqual([]);
  });

  it("拒绝不存在的项目生成发布包", async () => {
    await expect(buildPublishPack(randomUUID())).rejects.toThrow(ContentNotFoundError);
    await expect(createPublishPackSnapshot("not-a-uuid")).rejects.toThrow(ContentNotFoundError);
  });
});
