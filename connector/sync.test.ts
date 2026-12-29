import type { Page } from "playwright";
import { describe, expect, it, vi } from "vitest";
import { ConnectorError } from "./adapters/common/errors.ts";
import type {
  AdapterConfig,
  LoginCheckResult,
  PlatformAdapter,
} from "./adapters/common/types.ts";
import type { ConnectorBatchPayload } from "./contract.ts";
import { runPlatformSync } from "./sync.ts";

const baseConfig: AdapterConfig = {
  platform: "xiaohongshu",
  displayName: "小红书",
  adapterVersion: "1.2.3",
  verifiedAt: null,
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

const SAMPLE_RECORD = {
  statDate: "2026-12-27",
  externalId: "ext-1",
  title: "示例作品",
  link: "https://creator.xiaohongshu.com/work/ext-1",
  publishedAt: "2026-12-20T02:30:00.000Z",
  views: 12000,
  likes: 3456,
  comments: 88,
  shares: 12,
  favorites: 230,
  followerDelta: 15,
  raw: { fields: { views: "1.2万" } },
};

function fakeAdapter(options: {
  login?: LoginCheckResult;
  loginError?: unknown;
  fetchResult?: { records: typeof SAMPLE_RECORD[]; emptyConfirmed: boolean };
  fetchError?: unknown;
}) {
  const fetchOwnMetrics = vi.fn(async () => {
    if (options.fetchError) {
      throw options.fetchError;
    }
    return options.fetchResult ?? { records: [SAMPLE_RECORD], emptyConfirmed: false };
  });
  const adapter: PlatformAdapter = {
    platform: "xiaohongshu",
    config: baseConfig,
    checkLogin: vi.fn(async () => {
      if (options.loginError) {
        throw options.loginError;
      }
      return options.login ?? { status: "logged_in" as const, message: "" };
    }),
    openLogin: vi.fn(async () => undefined),
    fetchOwnComments: vi.fn(async () => ({ comments: [], emptyConfirmed: true })),
    fetchOwnMetrics,
    prefillPublishPage: vi.fn(async () => ({
      ok: true,
      platform: "xiaohongshu" as const,
      adapterVersion: "1.2.3",
      verifiedAt: null,
      fields: [],
      manualFields: [],
      errorKind: null,
      errorMessage: null,
      message: "",
      fallbackToAssistA: false,
    })),
    detectReceipt: vi.fn(async () => ({
      status: "not_found" as const,
      candidateCount: 0,
      matched: null,
      message: "",
    })),
  };
  return { adapter, fetchOwnMetrics };
}

function setup(options: Parameters<typeof fakeAdapter>[0]) {
  const { adapter, fetchOwnMetrics } = fakeAdapter(options);
  const ingest = vi.fn(async (payload: ConnectorBatchPayload) => ({
    batchId: payload.batchId,
    status: payload.status,
    recordCount: payload.records.length,
    duplicate: false,
  }));
  const getPage = vi.fn(async () => ({}) as Page);
  const now = () => new Date("2026-12-27T03:00:00.000Z");
  return { adapter, fetchOwnMetrics, ingest, getPage, now };
}

describe("平台同步编排", () => {
  it("登录检查通过后提取数据并回传完整批次，记录 adapterVersion", async () => {
    const { adapter, ingest, getPage, now } = setup({});
    const { outcome, payload } = await runPlatformSync({
      adapter,
      getPage,
      trigger: "manual",
      now,
      ingest,
      makeBatchId: () => "00000000-0000-4000-8000-000000000001",
    });
    expect(payload.adapterVersion).toBe("1.2.3");
    expect(payload.platform).toBe("xiaohongshu");
    expect(payload.trigger).toBe("manual");
    expect(payload.status).toBe("succeeded");
    expect(payload.records).toHaveLength(1);
    expect(payload.records[0].views).toBe(12000);
    expect(payload.errorKind).toBeNull();
    expect(payload.errorMessage).toBeNull();
    expect(Date.parse(payload.finishedAt)).toBeGreaterThanOrEqual(Date.parse(payload.startedAt));
    expect(ingest).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({
      ok: true,
      platform: "xiaohongshu",
      adapterVersion: "1.2.3",
      status: "succeeded",
      recordCount: 1,
      errorKind: null,
    });
    expect(outcome.message).toContain("写入 1 条流量记录");
  });

  it("区分未登录、验证码/风控、页面改版，失败批次不带任何记录且不进入数据提取", async () => {
    const cases: Array<{
      login: LoginCheckResult;
      status: ConnectorBatchPayload["status"];
      kind: ConnectorBatchPayload["errorKind"];
    }> = [
      {
        login: { status: "login_required", message: "平台登录已过期，请重新登录。" },
        status: "login_required",
        kind: "login_required",
      },
      {
        login: { status: "captcha_or_risk", message: "检测到验证码或风控提示。" },
        status: "failed",
        kind: "captcha_or_risk",
      },
      {
        login: { status: "selector_missing", message: "页面可能已改版。" },
        status: "failed",
        kind: "selector_missing",
      },
    ];
    for (const item of cases) {
      const { adapter, ingest, fetchOwnMetrics, getPage, now } = setup({ login: item.login });
      const { outcome, payload } = await runPlatformSync({
        adapter,
        getPage,
        trigger: "scheduled",
        now,
        ingest,
      });
      expect(fetchOwnMetrics).not.toHaveBeenCalled();
      expect(payload.status).toBe(item.status);
      expect(payload.errorKind).toBe(item.kind);
      expect(payload.errorMessage).toBe(item.login.message);
      expect(payload.records).toEqual([]);
      expect(payload.adapterVersion).toBe("1.2.3");
      expect(outcome.ok).toBe(false);
      expect(outcome.status).toBe(item.status);
      expect(ingest).toHaveBeenCalledTimes(1);
      expect(outcome.message).toContain(item.login.message);
    }
  });

  it("导航/网络异常与提取异常被归类并写入失败批次", async () => {
    const network = setup({ loginError: new ConnectorError("network", "无法访问平台页面") });
    const first = await runPlatformSync({
      adapter: network.adapter,
      getPage: network.getPage,
      trigger: "manual",
      now: network.now,
      ingest: network.ingest,
    });
    expect(first.payload).toMatchObject({
      status: "failed",
      errorKind: "network",
      errorMessage: "无法访问平台页面",
      records: [],
    });

    const parse = setup({
      fetchError: new ConnectorError("parse_error", "无法解析数值字段（views）"),
    });
    const second = await runPlatformSync({
      adapter: parse.adapter,
      getPage: parse.getPage,
      trigger: "manual",
      now: parse.now,
      ingest: parse.ingest,
    });
    expect(second.payload).toMatchObject({
      status: "failed",
      errorKind: "parse_error",
      records: [],
    });

    const loginExpiredDuringFetch = setup({
      fetchError: new ConnectorError("login_required", "平台登录已过期"),
    });
    const third = await runPlatformSync({
      adapter: loginExpiredDuringFetch.adapter,
      getPage: loginExpiredDuringFetch.getPage,
      trigger: "manual",
      now: loginExpiredDuringFetch.now,
      ingest: loginExpiredDuringFetch.ingest,
    });
    expect(third.payload.status).toBe("login_required");
    expect(third.outcome.status).toBe("login_required");
  });

  it("无法确认空列表时保守失败，不写入成功空批次", async () => {
    const { adapter, ingest, getPage, now } = setup({
      fetchResult: { records: [], emptyConfirmed: false },
    });
    const { outcome, payload } = await runPlatformSync({
      adapter,
      getPage,
      trigger: "manual",
      now,
      ingest,
    });
    expect(payload.status).toBe("failed");
    expect(payload.errorKind).toBe("parse_error");
    expect(payload.records).toEqual([]);
    expect(payload.errorMessage).toContain("无法确认");
    expect(outcome.ok).toBe(false);
  });

  it("确认空列表时写入成功空批次，不清空任何旧数据", async () => {
    const { adapter, ingest, getPage, now } = setup({
      fetchResult: { records: [], emptyConfirmed: true },
    });
    const { outcome, payload } = await runPlatformSync({
      adapter,
      getPage,
      trigger: "manual",
      now,
      ingest,
    });
    expect(payload.status).toBe("succeeded");
    expect(payload.records).toEqual([]);
    expect(outcome.ok).toBe(true);
    expect(outcome.message).toContain("账号暂无作品");
  });

  it("回传工作台失败时返回明确中文错误", async () => {
    const { adapter, getPage, now } = setup({});
    const ingest = vi.fn(async () => {
      throw new Error("无法连接工作台");
    });
    const { outcome } = await runPlatformSync({
      adapter,
      getPage,
      trigger: "manual",
      now,
      ingest,
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.status).toBe("failed");
    expect(outcome.message).toContain("回传工作台失败");
    expect(outcome.errorMessage).toContain("无法连接工作台");
  });
});
