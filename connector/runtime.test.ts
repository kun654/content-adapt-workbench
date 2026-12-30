import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Page } from "playwright";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdapterConfig, PlatformAdapter } from "./adapters/common/types.ts";
import type { BrowserController } from "./browser.ts";
import type {
  ConnectorBatchPayload,
  ConnectorCommentBatchPayload,
} from "./contract.ts";
import {
  AdapterUnavailableError,
  createConnectorRuntime,
  type ConnectorRuntimeOptions,
} from "./runtime.ts";
import { ConnectorError } from "./adapters/common/errors.ts";
import { acceptRisk, loadState, savePairedToken } from "./state.ts";

const tempDirs: string[] = [];

function tempStatePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connector-runtime-"));
  tempDirs.push(dir);
  return path.join(dir, "state.json");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const config: AdapterConfig = {
  platform: "xiaohongshu",
  displayName: "小红书",
  adapterVersion: "2.0.0",
  verifiedAt: "2026-12-01",
  officialUrls: {
    login: "https://creator.xiaohongshu.com/login",
    works: "https://creator.xiaohongshu.com/creator/notes",
  },
  allowedHosts: ["creator.xiaohongshu.com"],
  structureMarkers: {
    urlPatterns: ["^https://creator\\.xiaohongshu\\.com/"],
    titleKeywords: ["小红书"],
    anchorSelectors: [".creator-sidebar"],
  },
  wait: { pageTimeoutMs: 1000, selectorTimeoutMs: 100 },
  selectors: {
    loggedIn: ".logged-in",
    loggedOut: ".logged-out",
    captchaOrRisk: ".risk",
    workItem: ".item",
    emptyState: ".empty",
  },
  fieldMap: {
    externalId: { selector: ".id", type: "text" },
    title: { selector: ".title", type: "text" },
    link: { selector: "a", attribute: "href", type: "url" },
    views: { selector: ".views", type: "number" },
    likes: { selector: ".likes", type: "number" },
    comments: { selector: ".comments", type: "number" },
    shares: { selector: ".shares", type: "number" },
  },
  publish: {
    url: "https://creator.xiaohongshu.com/publish/publish",
    structureMarkers: {
      urlPatterns: ["^https://creator\\.xiaohongshu\\.com/"],
      titleKeywords: ["小红书"],
      anchorSelectors: [".creator-sidebar"],
    },
    fields: {
      title: { selector: ".title-input", input: "input" },
    },
    fieldOrder: ["title"],
    manualFields: ["位置"],
  },
  comments: {
    url: "https://creator.xiaohongshu.com/creator/comments",
    structureMarkers: {
      urlPatterns: ["^https://creator\\.xiaohongshu\\.com/"],
      titleKeywords: ["小红书"],
      anchorSelectors: [".comment-list"],
    },
    selectors: {
      loggedIn: ".logged-in",
      loggedOut: ".logged-out",
      captchaOrRisk: ".risk",
      commentItem: ".comment",
      emptyState: ".empty",
      nextPage: ".next",
    },
    fieldMap: {
      commentId: { selector: ".id", type: "text" },
      workExternalId: { selector: ".work-id", type: "text" },
      workTitle: { selector: ".work-title", type: "text" },
      authorName: { selector: ".author", type: "text" },
      content: { selector: ".content", type: "text" },
      likeCount: { selector: ".likes", type: "number" },
      replyCount: { selector: ".replies", type: "number" },
      commentedAt: { selector: ".time", type: "datetime" },
    },
    limits: { maxPages: 2, maxComments: 100 },
  },
};

function fakeAdapter() {
  const page = {} as Page;
  const adapter: PlatformAdapter = {
    platform: "xiaohongshu",
    config,
    checkLogin: vi.fn(async () => ({ status: "logged_in" as const, message: "" })),
    openLogin: vi.fn(async () => undefined),
    fetchOwnComments: vi.fn(async () => ({ comments: [], emptyConfirmed: true })),
    prefillPublishPage: vi.fn(async () => ({
      ok: true,
      platform: "xiaohongshu" as const,
      adapterVersion: "2.0.0",
      verifiedAt: "2026-12-01",
      fields: [],
      manualFields: ["位置"],
      errorKind: null,
      errorMessage: null,
      message: "已预填",
      fallbackToAssistA: false,
    })),
    detectReceipt: vi.fn(async () => ({
      status: "not_found" as const,
      candidateCount: 0,
      matched: null,
      message: "未找到",
    })),
    fetchOwnMetrics: vi.fn(async () => ({
      emptyConfirmed: false,
      records: [
        {
          statDate: "2026-12-27",
          externalId: "ext-1",
          title: "示例作品",
          link: "https://creator.xiaohongshu.com/work/ext-1",
          publishedAt: null,
          views: 120,
          likes: 3,
          comments: 1,
          shares: 0,
          favorites: null,
          followerDelta: 0,
          raw: null,
        },
      ],
    })),
  };
  const browser: BrowserController = {
    getPage: vi.fn(async () => page),
    isOpen: vi.fn(() => true),
    close: vi.fn(async () => undefined),
  };
  return { adapter, page, browser };
}

function setup(overrides?: Partial<ConnectorRuntimeOptions>) {
  const statePath = tempStatePath();
  acceptRisk(statePath);
  savePairedToken(statePath, "wbct_secret_token", "token-1");
  const { adapter, browser, page } = fakeAdapter();
  const scheduler = {
    getState: vi.fn(() => ({ enabled: true, stoppedForLogin: false })),
    recordOutcome: vi.fn(),
    resume: vi.fn(),
  };
  const serialize = vi.fn(
    async <T,>(_platform: string, task: () => Promise<T>): Promise<T> => task(),
  );
  const pairClient = vi.fn(async () => ({ token: "wbct_new", tokenId: "token-2" }));
  const ingestClient = vi.fn(async (_token: string, payload: ConnectorBatchPayload) => ({
    batchId: payload.batchId,
    status: payload.status,
    recordCount: payload.records.length,
    duplicate: false,
  }));
  const commentIngestClient = vi.fn(
    async (_token: string, payload: ConnectorCommentBatchPayload) => ({
      batchId: payload.batchId,
      status: payload.status,
      commentCount: payload.comments.length,
      duplicate: false,
    }),
  );
  const receiptClient = vi.fn(async () => ({
    receipt: {
      projectId: "p",
      platform: "xiaohongshu",
      status: "published",
      publishedAt: null,
      link: null,
      source: "connector",
    },
  }));
  const options: ConnectorRuntimeOptions = {
    statePath,
    catalog: {
      adapters: new Map([["xiaohongshu", adapter]]),
      errors: new Map([["douyin", "douyin 配置校验失败：缺少 verifiedAt"]]),
    },
    browser,
    scheduler,
    serialize: serialize as ConnectorRuntimeOptions["serialize"],
    pairClient,
    ingestClient,
    commentIngestClient,
    receiptClient,
    now: () => new Date("2026-12-27T03:00:00.000Z"),
    ...overrides,
  };
  const runtime = createConnectorRuntime(options);
  return {
    runtime,
    statePath,
    adapter,
    browser,
    page,
    scheduler,
    serialize,
    pairClient,
    ingestClient,
    commentIngestClient,
    receiptClient,
  };
}

describe("连接器运行时", () => {
  it("状态接口汇总适配器版本、验证日期、配置错误与调度状态", () => {
    const { runtime } = setup();
    const status = runtime.getStatus();
    expect(status).toMatchObject({
      running: true,
      riskAccepted: true,
      paired: true,
      tokenId: "token-1",
      browserOpen: true,
      adapters: [
        {
          platform: "xiaohongshu",
          displayName: "小红书",
          adapterVersion: "2.0.0",
          verifiedAt: "2026-12-01",
        },
      ],
      configErrors: { douyin: "douyin 配置校验失败：缺少 verifiedAt" },
      scheduler: { enabled: true, stoppedForLogin: false },
    });
  });

  it("禁用平台持久化到状态文件，拒绝登录与同步，启用后恢复", async () => {
    const { runtime, statePath, browser, adapter } = setup();
    runtime.setPlatformDisabled("xiaohongshu", true);
    expect(loadState(statePath).disabledPlatforms).toEqual(["xiaohongshu"]);
    expect(runtime.getStatus().disabledPlatforms).toEqual(["xiaohongshu"]);
    await expect(runtime.openLogin("xiaohongshu")).rejects.toThrow(/已禁用/);
    await expect(runtime.sync("xiaohongshu", "manual")).rejects.toThrow(/已禁用/);
    expect(browser.getPage).not.toHaveBeenCalled();

    runtime.setPlatformDisabled("xiaohongshu", false);
    expect(runtime.getStatus().disabledPlatforms).toEqual([]);
    await runtime.openLogin("xiaohongshu");
    expect(adapter.openLogin).toHaveBeenCalled();
  });

  it("配对成功后把令牌保存到连接器本地状态文件", async () => {
    const { runtime, statePath, pairClient } = setup();
    const result = await runtime.pair("ABCD1234");
    expect(pairClient).toHaveBeenCalledWith("ABCD1234");
    expect(result).toEqual({ tokenId: "token-2" });
    const state = loadState(statePath);
    expect(state).toMatchObject({
      riskAccepted: true,
      token: "wbct_new",
      tokenId: "token-2",
    });
  });

  it("未配对时拒绝同步且不打开浏览器；配对后按平台串行执行并通知调度器", async () => {
    const unpairedPath = tempStatePath();
    acceptRisk(unpairedPath);
    const { browser, adapter } = fakeAdapter();
    const ingestClient = vi.fn(async () => ({
      batchId: "unused",
      status: "succeeded" as const,
      recordCount: 0,
      duplicate: false,
    }));
    const runtime = createConnectorRuntime({
      statePath: unpairedPath,
      catalog: {
        adapters: new Map([["xiaohongshu", adapter]]),
        errors: new Map(),
      },
      browser,
      scheduler: {
        getState: () => ({ enabled: true, stoppedForLogin: false }),
        recordOutcome: vi.fn(),
        resume: vi.fn(),
      },
      serialize: async (_platform, task) => task(),
      pairClient: vi.fn(),
      ingestClient,
    });
    const blocked = await runtime.sync("xiaohongshu", "manual");
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain("尚未配对");
    expect(browser.getPage).not.toHaveBeenCalled();
    expect(ingestClient).not.toHaveBeenCalled();

    const paired = setup();
    const outcome = await paired.runtime.sync("xiaohongshu", "scheduled");
    expect(outcome).toMatchObject({
      ok: true,
      status: "succeeded",
      adapterVersion: "2.0.0",
      recordCount: 1,
    });
    expect(paired.serialize).toHaveBeenCalledWith("xiaohongshu", expect.any(Function));
    expect(paired.ingestClient).toHaveBeenCalledWith(
      "wbct_secret_token",
      expect.objectContaining({ trigger: "scheduled", adapterVersion: "2.0.0" }),
    );
    expect(paired.scheduler.recordOutcome).toHaveBeenCalledWith(outcome);
  });

  it("配置错误的平台明确失败且不进入数据提取；打开登录使用该平台页面并恢复定时同步", async () => {
    const { runtime, adapter, browser, page, scheduler } = setup();
    await expect(runtime.sync("douyin", "manual")).rejects.toBeInstanceOf(
      AdapterUnavailableError,
    );
    await expect(runtime.sync("douyin", "manual")).rejects.toThrow(
      /douyin 配置校验失败/,
    );
    expect(browser.getPage).not.toHaveBeenCalled();

    await runtime.openLogin("xiaohongshu");
    expect(browser.getPage).toHaveBeenCalledWith("xiaohongshu");
    expect(adapter.openLogin).toHaveBeenCalledWith(page);
    expect(scheduler.resume).toHaveBeenCalledTimes(1);
    await expect(runtime.openLogin("douyin")).rejects.toBeInstanceOf(
      AdapterUnavailableError,
    );
    expect(scheduler.resume).toHaveBeenCalledTimes(1);
  });

  it("预填：未确认风险或未配对时拒绝且不打开浏览器；已配对时按平台串行执行并返回适配器版本", async () => {
    const request = {
      platform: "xiaohongshu" as const,
      projectId: "11111111-1111-4111-8111-111111111111",
      fields: { title: "标题", body: "正文", tags: ["标签"], intro: "", coverText: "" },
      assets: [],
    };
    const unacceptedPath = tempStatePath();
    const unaccepted = setup({ statePath: unacceptedPath });
    const riskBlocked = await unaccepted.runtime.prefill(request);
    expect(riskBlocked.ok).toBe(false);
    expect(riskBlocked.fallbackToAssistA).toBe(true);
    expect(riskBlocked.message).toContain("风险告知");
    expect(unaccepted.browser.getPage).not.toHaveBeenCalled();

    const unpairedPath = tempStatePath();
    acceptRisk(unpairedPath);
    const unpaired = setup({ statePath: unpairedPath });
    const unpairedOutcome = await unpaired.runtime.prefill(request);
    expect(unpairedOutcome.ok).toBe(false);
    expect(unpairedOutcome.message).toContain("尚未配对");
    expect(unpaired.browser.getPage).not.toHaveBeenCalled();

    const paired = setup();
    const outcome = await paired.runtime.prefill(request);
    expect(outcome).toMatchObject({
      ok: true,
      adapterVersion: "2.0.0",
      verifiedAt: "2026-12-01",
      manualFields: ["位置"],
    });
    expect(paired.serialize).toHaveBeenCalledWith("xiaohongshu", expect.any(Function));
    expect(paired.browser.getPage).toHaveBeenCalledWith("xiaohongshu");
    expect(paired.adapter.prefillPublishPage).toHaveBeenCalledWith(
      paired.page,
      request,
      expect.objectContaining({ uploadsRoot: undefined }),
    );
  });

  it("回执检测：未命中/歧义不调用工作台回写，唯一命中才带令牌写回，回写失败明确报错", async () => {
    const input = {
      projectId: "11111111-1111-4111-8111-111111111111",
      platform: "xiaohongshu" as const,
      title: "示例作品",
      link: null,
      windowStart: "2026-12-26T00:00:00.000Z",
      windowEnd: "2026-12-28T00:00:00.000Z",
    };
    const receiptClient = vi.fn(async () => ({
      receipt: {
        projectId: input.projectId,
        platform: "xiaohongshu",
        status: "published",
        publishedAt: "2026-12-27T02:00:00.000Z",
        link: "https://creator.xiaohongshu.com/work/ext-1",
        source: "connector",
      },
    }));
    const { runtime, adapter } = setup({ receiptClient });

    vi.mocked(adapter.detectReceipt).mockResolvedValueOnce({
      status: "not_found",
      candidateCount: 0,
      matched: null,
      message: "未找到匹配作品",
    });
    const notFound = await runtime.detectReceipt(input);
    expect(notFound.status).toBe("not_found");
    expect(notFound.ok).toBe(false);
    expect(receiptClient).not.toHaveBeenCalled();

    vi.mocked(adapter.detectReceipt).mockResolvedValueOnce({
      status: "ambiguous",
      candidateCount: 2,
      matched: null,
      message: "找到 2 个候选作品",
    });
    const ambiguous = await runtime.detectReceipt(input);
    expect(ambiguous.status).toBe("ambiguous");
    expect(ambiguous.candidateCount).toBe(2);
    expect(receiptClient).not.toHaveBeenCalled();

    vi.mocked(adapter.detectReceipt).mockResolvedValueOnce({
      status: "matched",
      candidateCount: 1,
      matched: {
        statDate: "2026-12-27",
        externalId: "ext-1",
        title: "示例作品",
        link: "https://creator.xiaohongshu.com/work/ext-1",
        publishedAt: "2026-12-27T02:00:00.000Z",
        views: 10,
        likes: 1,
        comments: 0,
        shares: 0,
        favorites: null,
        followerDelta: null,
        raw: null,
      },
      message: "已唯一匹配",
    });
    const matched = await runtime.detectReceipt(input);
    expect(matched).toMatchObject({
      ok: true,
      status: "matched",
      adapterVersion: "2.0.0",
      verifiedAt: "2026-12-01",
      receipt: { source: "connector" },
    });
    expect(receiptClient).toHaveBeenCalledWith("wbct_secret_token", {
      projectId: input.projectId,
      platform: "xiaohongshu",
      status: "published",
      publishedAt: "2026-12-27T02:00:00.000Z",
      link: "https://creator.xiaohongshu.com/work/ext-1",
      source: "connector",
    });

    const failingClient = vi.fn(async () => {
      throw new Error("令牌已撤销");
    });
    const failing = setup({ receiptClient: failingClient });
    vi.mocked(failing.adapter.detectReceipt).mockResolvedValueOnce({
      status: "matched",
      candidateCount: 1,
      matched: {
        statDate: "2026-12-27",
        externalId: "ext-1",
        title: "示例作品",
        link: "https://creator.xiaohongshu.com/work/ext-1",
        publishedAt: "2026-12-27T02:00:00.000Z",
        views: 10,
        likes: 1,
        comments: 0,
        shares: 0,
        favorites: null,
        followerDelta: null,
        raw: null,
      },
      message: "已唯一匹配",
    });
    const failed = await failing.runtime.detectReceipt(input);
    expect(failed.status).toBe("failed");
    expect(failed.errorKind).toBe("network");
    expect(failed.message).toContain("回写工作台失败");
    expect(failed.message).toContain("令牌已撤销");

    vi.mocked(failing.adapter.detectReceipt).mockRejectedValueOnce(
      new ConnectorError("login_required", "登录已过期"),
    );
    const loginFailed = await failing.runtime.detectReceipt(input);
    expect(loginFailed.status).toBe("failed");
    expect(loginFailed.errorKind).toBe("login_required");
    expect(loginFailed.message).toContain("登录");
  });

  it("评论同步：未配对、缺少回传客户端或适配器配置错误时失败且不打开浏览器", async () => {
    const unpairedPath = tempStatePath();
    acceptRisk(unpairedPath);
    const { browser, adapter } = fakeAdapter();
    const commentIngestClient = vi.fn(async () => ({
      batchId: "unused",
      status: "succeeded" as const,
      commentCount: 0,
      duplicate: false,
    }));
    const runtime = createConnectorRuntime({
      statePath: unpairedPath,
      catalog: {
        adapters: new Map([["xiaohongshu", adapter]]),
        errors: new Map([["douyin", "douyin 配置校验失败：缺少 verifiedAt"]]),
      },
      browser,
      scheduler: {
        getState: () => ({ enabled: true, stoppedForLogin: false }),
        recordOutcome: vi.fn(),
        resume: vi.fn(),
      },
      serialize: async (_platform, task) => task(),
      pairClient: vi.fn(),
      ingestClient: vi.fn(),
      commentIngestClient,
    });
    const blocked = await runtime.syncComments("xiaohongshu", "manual");
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain("尚未配对");
    expect(browser.getPage).not.toHaveBeenCalled();
    expect(commentIngestClient).not.toHaveBeenCalled();

    const noClient = setup({ commentIngestClient: undefined });
    const missing = await noClient.runtime.syncComments("xiaohongshu", "manual");
    expect(missing.ok).toBe(false);
    expect(missing.message).toContain("评论回传客户端");
    expect(noClient.browser.getPage).not.toHaveBeenCalled();

    await expect(noClient.runtime.syncComments("douyin", "manual")).rejects.toBeInstanceOf(
      AdapterUnavailableError,
    );
  });

  it("评论同步：配对后按平台串行执行，成功回传评论且不通知流量调度器；登录过期返回明确状态", async () => {
    const paired = setup();
    vi.mocked(paired.adapter.fetchOwnComments).mockResolvedValueOnce({
      comments: [
        {
          commentId: "c-1",
          workExternalId: "ext-1",
          workTitle: "示例作品",
          authorName: "用户A",
          content: "请问适合新手吗？",
          likeCount: 3,
          replyCount: 0,
          commentedAt: "2026-12-21T02:00:00.000Z",
          raw: null,
        },
      ],
      emptyConfirmed: false,
    });
    const outcome = await paired.runtime.syncComments("xiaohongshu", "manual");
    expect(outcome).toMatchObject({
      ok: true,
      platform: "xiaohongshu",
      adapterVersion: "2.0.0",
      status: "succeeded",
      commentCount: 1,
      errorKind: null,
    });
    expect(outcome.message).toContain("写入 1 条评论");
    expect(paired.serialize).toHaveBeenCalledWith("xiaohongshu", expect.any(Function));
    expect(paired.browser.getPage).toHaveBeenCalledWith("xiaohongshu");
    expect(paired.commentIngestClient).toHaveBeenCalledWith(
      "wbct_secret_token",
      expect.objectContaining({
        trigger: "manual",
        platform: "xiaohongshu",
        comments: [expect.objectContaining({ commentId: "c-1" })],
      }),
    );
    expect(paired.scheduler.recordOutcome).not.toHaveBeenCalled();

    const failing = setup();
    vi.mocked(failing.adapter.fetchOwnComments).mockRejectedValueOnce(
      new ConnectorError("login_required", "平台登录已过期"),
    );
    const login = await failing.runtime.syncComments("xiaohongshu", "scheduled");
    expect(login).toMatchObject({
      ok: false,
      status: "login_required",
      errorKind: "login_required",
      commentCount: 0,
    });
    expect(login.message).toContain("需重新登录");
  });
});
