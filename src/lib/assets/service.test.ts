import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDatabase } from "@/lib/db";
import { createProject, deleteProject } from "@/lib/projects/service";
import {
  AssetNotFoundError,
  deleteAsset,
  deleteProjectAssets,
  getAssetFile,
  listAllAssetsByProject,
  listAssets,
  moveAsset,
  uploadAsset,
} from "./service";
import {
  AssetStorageError,
  resolveProjectUploadDir,
  resolveStoredAssetPath,
  resolveUploadRoot,
  resolveWithinRoot,
} from "./storage";
import {
  AssetValidationError,
  MAX_ASSET_SIZE_BYTES,
  MAX_PROJECT_ASSETS,
  validateAssetUpload,
} from "./validation";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const GIF_BYTES = new TextEncoder().encode("GIF89a");
const WEBP_BYTES = new TextEncoder().encode("RIFF1234WEBP");

let tempRoot: string;
let uploadDir: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-assets-"));
  uploadDir = path.join(tempRoot, "uploads");
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
  process.env.UPLOAD_DIR = uploadDir;
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  process.env.UPLOAD_DIR = originalUploadDir;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

describe("素材校验与存储路径", () => {
  it("接受常见图片格式并按内容识别扩展名", () => {
    expect(
      validateAssetUpload({ filename: "封面.png", mimeType: "image/png", bytes: PNG_BYTES }).extension,
    ).toBe("png");
    expect(
      validateAssetUpload({ filename: "封面.JPG", mimeType: "image/jpeg", bytes: JPEG_BYTES }).extension,
    ).toBe("jpg");
    expect(
      validateAssetUpload({ filename: "动图.gif", mimeType: "image/gif", bytes: GIF_BYTES }).extension,
    ).toBe("gif");
    expect(
      validateAssetUpload({ filename: "图.webp", mimeType: "image/webp", bytes: WEBP_BYTES }).extension,
    ).toBe("webp");
  });

  it("拒绝空文件、不支持的类型、伪造类型与超限文件", () => {
    expect(() => validateAssetUpload({ filename: "空.png", mimeType: "image/png", bytes: new Uint8Array() })).toThrow(
      AssetValidationError,
    );
    expect(() =>
      validateAssetUpload({ filename: "文档.pdf", mimeType: "application/pdf", bytes: PNG_BYTES }),
    ).toThrow(AssetValidationError);
    expect(() =>
      validateAssetUpload({ filename: "伪造.png", mimeType: "image/png", bytes: JPEG_BYTES }),
    ).toThrow("文件内容不是有效的图片格式");
    expect(() =>
      validateAssetUpload({
        filename: "超大.png",
        mimeType: "image/png",
        bytes: new Uint8Array(MAX_ASSET_SIZE_BYTES + 1),
      }),
    ).toThrow("单张图片不能超过 10 MB");
  });

  it("清理展示文件名里的路径与控制字符，不把它用作存储路径", () => {
    expect(
      validateAssetUpload({
        filename: "../../evil\\cover\u0000.png",
        mimeType: "image/png",
        bytes: PNG_BYTES,
      }).filename,
    ).toBe("cover.png");
    expect(
      validateAssetUpload({ filename: "   ", mimeType: "image/png", bytes: PNG_BYTES }).filename,
    ).toBe("image.png");
  });

  it("阻止路径穿越并解析相对/绝对上传目录", () => {
    const root = path.join(tempRoot, "root");
    expect(() => resolveWithinRoot(root, "..", "evil.png")).toThrow(AssetStorageError);
    expect(() => resolveWithinRoot(root, "a/b")).toThrow(AssetStorageError);
    expect(() => resolveWithinRoot(root, "")).toThrow(AssetStorageError);
    expect(() => resolveStoredAssetPath(root, "../../evil.png")).toThrow(AssetStorageError);
    expect(() => resolveStoredAssetPath(root, "only-one-segment")).toThrow(AssetStorageError);
    expect(() => resolveProjectUploadDir(root, "..")).toThrow(AssetStorageError);
    expect(resolveStoredAssetPath(root, "project-id/asset.png")).toBe(
      path.resolve(root, "project-id", "asset.png"),
    );
    expect(resolveUploadRoot("custom/uploads")).toBe(path.resolve(process.cwd(), "custom", "uploads"));
    expect(resolveUploadRoot(path.join(tempRoot, "abs"))).toBe(path.resolve(tempRoot, "abs"));
  });
});

describe("素材服务", () => {
  it("上传、排序、读取与删除素材", async () => {
    const project = await createProject({ title: "素材项目", body: "正文" });
    const first = await uploadAsset(project.id, {
      filename: "first.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    const second = await uploadAsset(project.id, {
      filename: "second.jpg",
      mimeType: "image/jpeg",
      bytes: JPEG_BYTES,
    });
    expect(first.sortOrder).toBe(0);
    expect(second.sortOrder).toBe(1);
    expect(first.storagePath.startsWith(`${project.id}/`)).toBe(true);
    await expect(fs.stat(path.join(uploadDir, first.storagePath))).resolves.toBeTruthy();

    // 排序：把第二张上移到第一张之前。
    await moveAsset(project.id, second.id, "up");
    let items = await listAssets(project.id);
    expect(items.map((item) => item.filename)).toEqual(["second.jpg", "first.png"]);
    expect(items.map((item) => item.sortOrder)).toEqual([0, 1]);

    // 已在顶部再上移、已在底部再下移都是无操作。
    await moveAsset(project.id, second.id, "up");
    await moveAsset(project.id, first.id, "down");
    items = await listAssets(project.id);
    expect(items.map((item) => item.filename)).toEqual(["second.jpg", "first.png"]);

    const file = await getAssetFile(project.id, first.id);
    expect(file?.asset.filename).toBe("first.png");
    expect(Array.from(file?.bytes ?? [])).toEqual(Array.from(PNG_BYTES));

    await moveAsset(project.id, second.id, "down");
    items = await listAssets(project.id);
    expect(items.map((item) => item.filename)).toEqual(["first.png", "second.jpg"]);

    await deleteAsset(project.id, first.id);
    items = await listAssets(project.id);
    expect(items.map((item) => item.id)).toEqual([second.id]);
    await expect(fs.stat(path.join(uploadDir, first.storagePath))).rejects.toThrow();
    await expect(deleteAsset(project.id, first.id)).rejects.toThrow(AssetNotFoundError);
  });

  it("校验项目存在、项目归属与上传内容", async () => {
    const project = await createProject({ title: "归属项目", body: "正文" });
    const other = await createProject({ title: "另一个项目", body: "正文" });
    await expect(
      uploadAsset(randomUUID(), { filename: "a.png", mimeType: "image/png", bytes: PNG_BYTES }),
    ).rejects.toThrow(AssetNotFoundError);
    await expect(
      uploadAsset("not-a-uuid", { filename: "a.png", mimeType: "image/png", bytes: PNG_BYTES }),
    ).rejects.toThrow(AssetValidationError);
    await expect(
      uploadAsset(project.id, { filename: "a.svg", mimeType: "image/svg+xml", bytes: PNG_BYTES }),
    ).rejects.toThrow(AssetValidationError);

    const asset = await uploadAsset(project.id, {
      filename: "cover.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    await expect(moveAsset(other.id, asset.id, "up")).rejects.toThrow(AssetNotFoundError);
    await expect(deleteAsset(other.id, asset.id)).rejects.toThrow(AssetNotFoundError);
    expect(await getAssetFile(other.id, asset.id)).toBeNull();
    expect(await getAssetFile(project.id, asset.id)).not.toBeNull();
    expect(await getAssetFile(project.id, "../evil")).toBeNull();
  });

  it("删除项目时级联清理素材记录，并支持清理上传目录", async () => {
    const project = await createProject({ title: "删除项目", body: "正文" });
    const asset = await uploadAsset(project.id, {
      filename: "keep.png",
      mimeType: "image/png",
      bytes: PNG_BYTES,
    });
    await deleteProject(project.id);
    expect(await listAssets(project.id)).toEqual([]);
    await expect(fs.stat(path.join(uploadDir, asset.storagePath))).resolves.toBeTruthy();

    await deleteProjectAssets(project.id);
    await expect(fs.stat(path.join(uploadDir, project.id))).rejects.toThrow();
    await expect(deleteProjectAssets("../evil")).rejects.toThrow(AssetValidationError);
  });

  it("接受常见视频格式并读取时长，拒绝伪造视频内容", () => {
    const MP4_BYTES = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const MOV_BYTES = new Uint8Array([0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]);
    const WEBM_BYTES = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f]);

    const mp4 = validateAssetUpload({
      filename: "成片.mp4",
      mimeType: "video/mp4",
      bytes: MP4_BYTES,
      durationSeconds: 42.6,
    });
    expect(mp4).toMatchObject({
      kind: "video",
      extension: "mp4",
      mimeType: "video/mp4",
      durationSeconds: 43,
    });
    expect(
      validateAssetUpload({ filename: "成片.mov", mimeType: "video/quicktime", bytes: MOV_BYTES }).extension,
    ).toBe("mov");
    expect(
      validateAssetUpload({ filename: "成片.webm", mimeType: "video/webm", bytes: WEBM_BYTES }).extension,
    ).toBe("webm");
    expect(
      validateAssetUpload({ filename: "成片.mp4", mimeType: "video/mp4", bytes: MP4_BYTES, durationSeconds: -1 })
        .durationSeconds,
    ).toBeNull();
    expect(() =>
      validateAssetUpload({ filename: "伪造.mp4", mimeType: "video/mp4", bytes: PNG_BYTES }),
    ).toThrow("文件内容不是有效的视频格式");
    expect(() =>
      validateAssetUpload({ filename: "伪造.mov", mimeType: "video/quicktime", bytes: MP4_BYTES }),
    ).toThrow(AssetValidationError);
    expect(() =>
      validateAssetUpload({ filename: "假图片.mp4", mimeType: "video/mp4", bytes: PNG_BYTES }),
    ).toThrow(AssetValidationError);
  });

  it("同一作品最多上传 9 个素材，并可按作品汇总素材", async () => {
    const project = await createProject({ title: "素材上限项目", body: "正文" });
    for (let index = 0; index < MAX_PROJECT_ASSETS; index += 1) {
      await uploadAsset(project.id, {
        filename: `图${index}.png`,
        mimeType: "image/png",
        bytes: PNG_BYTES,
      });
    }
    await expect(
      uploadAsset(project.id, { filename: "第十个.png", mimeType: "image/png", bytes: PNG_BYTES }),
    ).rejects.toThrow(`最多添加 ${MAX_PROJECT_ASSETS} 个素材`);
    const grouped = await listAllAssetsByProject();
    expect(grouped.get(project.id)).toHaveLength(MAX_PROJECT_ASSETS);
  });
});
