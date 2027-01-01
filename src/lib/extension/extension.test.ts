import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as connectPost } from "@/app/api/extension/connect/route";
import { POST as disconnectPost } from "@/app/api/extension/disconnect/route";
import { POST as pollPost } from "@/app/api/extension/poll/route";
import { POST as eventsPost } from "@/app/api/extension/jobs/[id]/events/route";
import { POST as resultPost } from "@/app/api/extension/jobs/[id]/result/route";
import { GET as assetGet } from "@/app/api/extension/jobs/[id]/assets/[assetId]/route";
import { uploadAsset } from "@/lib/assets/service";
import { initializeVariant } from "@/lib/content/service";
import { saveVariantWithSpecCheck } from "@/lib/content/rules/service";
import { clearAllData } from "@/lib/data/clear";
import { closeDatabase, getDb } from "@/lib/db";
import { extensionDevices } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createProject, getProject } from "@/lib/projects/service";
import { listProjectReceipts } from "@/lib/publish/receipts";
import {
  EXTENSION_PLATFORM_CAPABILITIES,
  ExtensionConflictError,
  ExtensionNotFoundError,
  ExtensionValidationError,
} from "./types";
import {
  getPublishJob,
  listProjectPublishJobs,
  recoverStalePublishJobs,
  claimNextPublishJob,
  buildPublishJobPayload,
  recordPublishJobEvent,
  finishPublishJob,
  completePublishJobManually,
  cancelPublishJob,
  retryPublishJob,
  createPublishJob,
} from "./jobs";
import {
  authenticateExtensionToken,
  getExtensionStatus,
  listExtensionDevices,
  registerExtensionDevice,
  revokeExtensionDevice,
} from "./devices";

const requireExtension = createRequire(import.meta.url);
const shared = requireExtension("../../../extension/shared.js") as {
  normalizeBaseUrl: (value?: string) => string;
  buildBaseUrlCandidates: (saved?: string) => string[];
  buildBodyText: (fields: unknown, adapter: unknown) => string;
  detectBlocker: (input: {
    url: string;
    hasPasswordInput: boolean;
    bodyText: string;
    adapter: unknown;
  }) => { kind: string; message: string } | null;
  isPublishSuccess: (input: { url: string; bodyText: string }, adapter: unknown) => boolean;
  validateAdapter: (adapter: unknown) => string[];
};
const adaptersModule = requireExtension("../../../extension/adapters.js") as {
  adapters: Record<string, Record<string, unknown> & { platform: string; autoPublish: boolean; verifiedAt: string | null }>;
};

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const MP4_BYTES = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);

let tempRoot: string;
let uploadDir: string;
const originalDb = process.env.DATABASE_PATH;
const originalUploadDir = process.env.UPLOAD_DIR;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-extension-"));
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

beforeEach(async () => {
  await clearAllData({ uploadDir });
});

function jsonRequest(
  pathname: string,
  body: unknown,
  options: { token?: string; host?: string; headers?: Record<string, string> } = {},
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host: options.host ?? "127.0.0.1:3000",
    ...(options.headers ?? {}),
  };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  return new Request(`http://127.0.0.1:3000${pathname}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function makeProject(title = "扩展测试作品") {
  return createProject({ title, body: "这是一段用于扩展测试的作品正文。" });
}

async function addImage(projectId: string, filename = "cover.png") {
  return uploadAsset(projectId, {
    filename,
    mimeType: "image/png",
    bytes: PNG_BYTES,
  });
}

async function addVideo(projectId: string, filename = "clip.mp4") {
  return uploadAsset(projectId, {
    filename,
    mimeType: "video/mp4",
    bytes: MP4_BYTES,
  });
}

async function addValidVariant(projectId: string, platform = "xiaohongshu") {
  await initializeVariant({ projectId, platform, mode: "master" });
  await saveVariantWithSpecCheck(projectId, platform, {
    titleCandidates: ["简短标题", "备用标题二", "备用标题三"],
    selectedTitleIndex: 0,
    body: "这是一段简短且合规的平台正文内容。",
    tags: ["测试", "效率"],
    intro: "简介",
    coverText: "封面文案",
  });
}

const CONNECT_HEADERS = { "x-workbench-extension-client": "1" };

async function connectDevice(name = "扩展测试设备") {
  const res = await connectPost(
    jsonRequest("/api/extension/connect", { name, extensionVersion: "1.0.0" }, { headers: CONNECT_HEADERS }),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as { token: string; deviceId: string };
}

describe("扩展自动连接与设备", () => {
  it("自动连接创建设备令牌，令牌只存哈希，可鉴权与撤销", async () => {
    const now = new Date("2027-01-01T00:00:00.000Z");
    const device = await registerExtensionDevice({ name: "测试浏览器", extensionVersion: "1.0.0" }, now);
    expect(device.token).toMatch(/^wbex_/);
    const db = await getDb();
    const row = await db
      .select()
      .from(extensionDevices)
      .where(eq(extensionDevices.id, device.deviceId))
      .get();
    expect(row?.tokenHash).not.toBe(device.token);
    expect(row?.tokenHash).toMatch(/^[a-f0-9]{64}$/);

    expect(await authenticateExtensionToken(device.token, new Date("2027-01-01T00:01:00.000Z"))).toMatchObject({
      deviceId: device.deviceId,
      name: "测试浏览器",
    });
    expect(
      await authenticateExtensionToken(device.token, new Date("2027-01-01T00:02:00.000Z")),
    ).not.toBeNull();

    const devices = await listExtensionDevices(new Date("2027-01-01T00:02:10.000Z"));
    expect(devices).toHaveLength(1);
    expect(devices[0]).toMatchObject({ name: "测试浏览器", extensionVersion: "1.0.0", online: true });
    const status = await getExtensionStatus(new Date("2027-01-01T00:02:10.000Z"));
    expect(status.online).toBe(true);
    expect(status.activeDevices).toBe(1);
    const staleStatus = await getExtensionStatus(new Date("2027-01-01T00:10:00.000Z"));
    expect(staleStatus.online).toBe(false);

    await revokeExtensionDevice(device.deviceId);
    expect(await authenticateExtensionToken(device.token)).toBeNull();
  });

  it("自动连接接口只允许本机回环与扩展标识头，拒绝网页 Origin；断开后令牌失效", async () => {
    const blockedByHeader = await connectPost(jsonRequest("/api/extension/connect", {}));
    expect(blockedByHeader.status).toBe(403);

    const blockedByOrigin = await connectPost(
      jsonRequest("/api/extension/connect", {}, { headers: { ...CONNECT_HEADERS, origin: "https://evil.example.com" } }),
    );
    expect(blockedByOrigin.status).toBe(403);

    const blockedByHost = await connectPost(
      jsonRequest("/api/extension/connect", {}, {
        host: "192.168.1.8:3000",
        headers: CONNECT_HEADERS,
      }),
    );
    expect(blockedByHost.status).toBe(403);

    const ok = await connectPost(
      jsonRequest("/api/extension/connect", { name: "Chrome 扩展", extensionVersion: "1.0.0" }, {
        headers: { ...CONNECT_HEADERS, origin: "chrome-extension://abcdefghijklmnop" },
      }),
    );
    expect(ok.status).toBe(200);
    const data = (await ok.json()) as { token: string; deviceId: string };
    expect(data.token).toMatch(/^wbex_/);
    expect(data.deviceId).toBeTruthy();

    const blockedPoll = await pollPost(
      jsonRequest("/api/extension/poll", { waitSeconds: 0 }, { host: "evil.example.com" }),
    );
    expect(blockedPoll.status).toBe(401);

    const disconnected = await disconnectPost(
      jsonRequest("/api/extension/disconnect", {}, { token: data.token }),
    );
    expect(disconnected.status).toBe(200);
    expect(await authenticateExtensionToken(data.token)).toBeNull();
  });
});

describe("扩展发布任务服务", () => {
  it("校验内容与素材：缺内容、硬上限、媒体不兼容、公众号自动发布与重复活跃任务被拒绝", async () => {
    const project = await makeProject("校验作品");
    await addImage(project.id);

    await expect(
      createPublishJob({ projectId: project.id, platform: "xiaohongshu", mode: "fill" }),
    ).rejects.toBeInstanceOf(ExtensionValidationError);

    await addValidVariant(project.id, "xiaohongshu");
    const job = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "fill",
    });
    expect(job).toMatchObject({ status: "queued", mediaKind: "image" });
    await expect(
      createPublishJob({ projectId: project.id, platform: "xiaohongshu", mode: "publish" }),
    ).rejects.toBeInstanceOf(ExtensionConflictError);

    const wechatProject = await makeProject("公众号校验");
    await addValidVariant(wechatProject.id, "wechat");
    await expect(
      createPublishJob({ projectId: wechatProject.id, platform: "wechat", mode: "publish" }),
    ).rejects.toBeInstanceOf(ExtensionValidationError);
    const wechatJob = await createPublishJob({
      projectId: wechatProject.id,
      platform: "wechat",
      mode: "fill",
    });
    expect(wechatJob.mediaKind).toBe("image");

    const shipinhaoProject = await makeProject("视频号校验");
    await addImage(shipinhaoProject.id);
    await addValidVariant(shipinhaoProject.id, "shipinhao");
    await expect(
      createPublishJob({ projectId: shipinhaoProject.id, platform: "shipinhao", mode: "fill" }),
    ).rejects.toThrow("仅支持视频");
    await addVideo(shipinhaoProject.id);
    const videoJob = await createPublishJob({
      projectId: shipinhaoProject.id,
      platform: "shipinhao",
      mode: "publish",
    });
    expect(videoJob.mediaKind).toBe("video");

    const longProject = await makeProject("这是一条超过二十个字的小红书硬上限标题用于触发检查");
    await addImage(longProject.id);
    await initializeVariant({ projectId: longProject.id, platform: "xiaohongshu", mode: "master" });
    await expect(
      createPublishJob({ projectId: longProject.id, platform: "xiaohongshu", mode: "publish" }),
    ).rejects.toThrow("硬性上限");
  });

  it("领取互斥、鉴权归属、结果幂等与发布回执写入", async () => {
    const device = await connectDevice();
    const other = await connectDevice();
    const project = await makeProject("领取与回报");
    await addImage(project.id);
    await addValidVariant(project.id);
    const job = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "publish",
    });

    await expect(
      finishPublishJob(other.deviceId, job.id, { status: "published" }),
    ).rejects.toBeInstanceOf(ExtensionNotFoundError);

    const claimed = await claimNextPublishJob(device.deviceId);
    expect(claimed?.id).toBe(job.id);
    expect(claimed?.status).toBe("running");
    expect(await claimNextPublishJob(device.deviceId)).toBeNull();

    const payload = await buildPublishJobPayload(claimed!);
    expect(payload.fields.title).toBe("简短标题");
    expect(payload.fields.tags).toEqual(["测试", "效率"]);
    expect(payload.assets).toHaveLength(1);
    expect(payload.assets[0]?.downloadUrl).toBe(`/api/extension/jobs/${job.id}/assets/${payload.assets[0]?.id}`);
    const assetId = payload.assets[0]!.id;
    const ownAsset = await assetGet(
      new Request(`http://127.0.0.1:3000${payload.assets[0]!.downloadUrl}`, {
        headers: { host: "127.0.0.1:3000", authorization: `Bearer ${device.token}` },
      }),
      { params: Promise.resolve({ id: job.id, assetId }) },
    );
    expect(ownAsset.status).toBe(200);
    expect(ownAsset.headers.get("content-type")).toBe("image/png");
    const otherAsset = await assetGet(
      new Request(`http://127.0.0.1:3000${payload.assets[0]!.downloadUrl}`, {
        headers: { host: "127.0.0.1:3000", authorization: `Bearer ${other.token}` },
      }),
      { params: Promise.resolve({ id: job.id, assetId }) },
    );
    expect(otherAsset.status).toBe(404);

    await recordPublishJobEvent(device.deviceId, job.id, { step: "uploading" });
    await recordPublishJobEvent(device.deviceId, job.id, { heartbeat: true });
    await recordPublishJobEvent(device.deviceId, job.id, { step: "click_publish" });
    const submitted = await getPublishJob(job.id);
    expect(submitted?.submittedAt).not.toBeNull();

    const published = await finishPublishJob(device.deviceId, job.id, {
      status: "published",
      resultUrl: "https://www.xiaohongshu.com/explore/abc123",
    });
    expect(published.status).toBe("published");
    const again = await finishPublishJob(device.deviceId, job.id, { status: "published" });
    expect(again.status).toBe("published");
    const receipts = await listProjectReceipts(project.id);
    expect(receipts[0]).toMatchObject({
      platform: "xiaohongshu",
      status: "published",
      source: "extension",
      link: "https://www.xiaohongshu.com/explore/abc123",
    });
    expect((await getProject(project.id))?.status).toBe("published");
  });

  it("填好/需人工不写回执，支持手动确认、取消和不确定结果确认后重试", async () => {
    const device = await connectDevice();
    const project = await makeProject("状态流转");
    await addImage(project.id);
    await addValidVariant(project.id);
    const job = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "fill",
    });
    await claimNextPublishJob(device.deviceId);
    const filled = await finishPublishJob(device.deviceId, job.id, { status: "filled" });
    expect(filled.status).toBe("filled");
    expect((await listProjectReceipts(project.id))[0]?.status).toBe("pending");
    await expect(cancelPublishJob(job.id)).resolves.toMatchObject({ status: "cancelled" });

    const job2 = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "fill",
    });
    await claimNextPublishJob(device.deviceId);
    await finishPublishJob(device.deviceId, job2.id, { status: "needs_user", errorKind: "risk_control", errorMessage: "请完成验证" });
    const completed = await completePublishJobManually(job2.id, { link: "https://example.com/p/1" });
    expect(completed.status).toBe("published");
    expect((await listProjectReceipts(project.id))[0]).toMatchObject({
      status: "published",
      source: "extension",
      link: "https://example.com/p/1",
    });

    const job3 = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "publish",
    });
    await claimNextPublishJob(device.deviceId);
    await finishPublishJob(device.deviceId, job3.id, {
      status: "submission_unknown",
      errorKind: "submit_unconfirmed",
      errorMessage: "未确认",
    });
    expect((await getProject(project.id))?.status).toBe("published");
    await expect(retryPublishJob(job3.id)).rejects.toThrow("确认未发布");
    const retried = await retryPublishJob(job3.id, { confirmNotPublished: true });
    expect(retried).toMatchObject({ status: "queued", source: "retry", platform: "xiaohongshu" });
    expect((await getPublishJob(job3.id))?.status).toBe("cancelled");
  });

  it("租约超时：未提交记失败，已提交记结果不确定且不自动重试", async () => {
    const device = await connectDevice();
    const project = await makeProject("租约回收");
    await addImage(project.id);
    await addValidVariant(project.id);

    const unsubmitted = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "fill",
    });
    const started = new Date("2027-01-01T00:00:00.000Z");
    await claimNextPublishJob(device.deviceId, started);
    await recoverStalePublishJobs(new Date("2027-01-01T00:06:00.000Z"));
    expect(await getPublishJob(unsubmitted.id)).toMatchObject({
      status: "failed",
      errorKind: "timeout",
    });

    const submittedJob = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "publish",
    });
    await claimNextPublishJob(device.deviceId, new Date("2027-01-01T01:00:00.000Z"));
    await recordPublishJobEvent(
      device.deviceId,
      submittedJob.id,
      { step: "click_publish" },
      new Date("2027-01-01T01:00:10.000Z"),
    );
    await recoverStalePublishJobs(new Date("2027-01-01T01:06:00.000Z"));
    expect(await getPublishJob(submittedJob.id)).toMatchObject({
      status: "submission_unknown",
      errorKind: "submit_unconfirmed",
    });
    expect(await listProjectPublishJobs(project.id)).toHaveLength(2);
  });
});

describe("扩展 HTTP 接口流程", () => {
  it("配对 → 创建任务 → poll 领取 → events → result 回报", async () => {
    const paired = await connectDevice();
    const project = await makeProject("接口流程");
    await addImage(project.id);
    await addValidVariant(project.id);
    const job = await createPublishJob({
      projectId: project.id,
      platform: "xiaohongshu",
      mode: "fill",
    });

    const poll = await pollPost(
      jsonRequest("/api/extension/poll", { waitSeconds: 0, extensionVersion: "1.0.0" }, { token: paired.token }),
    );
    expect(poll.status).toBe(200);
    const pollData = (await poll.json()) as { job: { jobId: string; fields: { title: string } } };
    expect(pollData.job.jobId).toBe(job.id);
    expect(pollData.job.fields.title).toBe("简短标题");

    const eventRes = await eventsPost(
      jsonRequest(`/api/extension/jobs/${job.id}/events`, { step: "filling" }, { token: paired.token }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(eventRes.status).toBe(200);

    const resultRes = await resultPost(
      jsonRequest(`/api/extension/jobs/${job.id}/result`, { status: "filled" }, { token: paired.token }),
      { params: Promise.resolve({ id: job.id }) },
    );
    expect(resultRes.status).toBe(200);
    expect((await getPublishJob(job.id))?.status).toBe("filled");

    const noAuth = await pollPost(jsonRequest("/api/extension/poll", { waitSeconds: 0 }));
    expect(noAuth.status).toBe(401);
  });
});

describe("扩展适配器与纯逻辑", () => {
  it("4 平台适配器配置有效、能力与服务端一致，且均标注未实测", () => {
    for (const adapter of Object.values(adaptersModule.adapters)) {
      expect(shared.validateAdapter(adapter)).toEqual([]);
      expect(adapter.verifiedAt).toBeNull();
      const capability = EXTENSION_PLATFORM_CAPABILITIES[adapter.platform as keyof typeof EXTENSION_PLATFORM_CAPABILITIES];
      expect(capability).toBeTruthy();
      expect(capability.autoPublish).toBe(adapter.autoPublish);
    }
    expect(Object.keys(adaptersModule.adapters).sort()).toEqual(
      Object.keys(EXTENSION_PLATFORM_CAPABILITIES).sort(),
    );
  });

  it("纯函数：标签追加不重复、登录/风控识别、成功判定与地址规范化", () => {
    const xhs = adaptersModule.adapters.xiaohongshu;
    expect(
      shared.buildBodyText({ body: "正文内容", tags: ["效率", "测试"] }, xhs),
    ).toBe("正文内容\n\n#效率 #测试");
    expect(
      shared.buildBodyText({ body: "正文 #效率", tags: ["效率", "测试"] }, xhs),
    ).toBe("正文 #效率\n\n#测试");
    expect(shared.buildBodyText({ body: "正文", tags: ["x"] }, adaptersModule.adapters.wechat)).toBe("正文");

    expect(
      shared.detectBlocker({ url: "https://creator.xiaohongshu.com/login", hasPasswordInput: false, bodyText: "", adapter: xhs }),
    ).toMatchObject({ kind: "login_required" });
    expect(
      shared.detectBlocker({ url: "https://creator.xiaohongshu.com/publish/publish", hasPasswordInput: false, bodyText: "请完成安全验证", adapter: xhs }),
    ).toMatchObject({ kind: "risk_control" });
    expect(
      shared.detectBlocker({ url: "https://creator.xiaohongshu.com/publish/publish", hasPasswordInput: false, bodyText: "发布笔记", adapter: xhs }),
    ).toBeNull();
    expect(shared.isPublishSuccess({ url: "https://creator.xiaohongshu.com/publish/success", bodyText: "" }, xhs)).toBe(true);
    expect(shared.isPublishSuccess({ url: "https://creator.xiaohongshu.com/publish/publish", bodyText: "发布成功" }, xhs)).toBe(true);
    expect(shared.isPublishSuccess({ url: "https://creator.xiaohongshu.com/publish/publish", bodyText: "还有内容没填" }, xhs)).toBe(false);
    expect(shared.normalizeBaseUrl("http://127.0.0.1:3100/")).toBe("http://127.0.0.1:3100");
    expect(shared.normalizeBaseUrl("javascript:alert(1)")).toBe("http://127.0.0.1:3000");
    const candidates = shared.buildBaseUrlCandidates("http://127.0.0.1:3100/");
    expect(candidates[0]).toBe("http://127.0.0.1:3100");
    expect(new Set(candidates).size).toBe(candidates.length);
    expect(candidates).toContain("http://127.0.0.1:3000");
    expect(shared.buildBaseUrlCandidates()[0]).toBe("http://127.0.0.1:3000");
  });
});
