import type { Page } from "playwright";
import { describe, expect, it, vi } from "vitest";
import { loadAdapterConfig } from "./adapters/common/config.ts";
import { ConnectorError } from "./adapters/common/errors.ts";
import type { NormalizedComment, PlatformAdapter } from "./adapters/common/types.ts";
import type { ConnectorCommentBatchPayload } from "./contract.ts";
import { runPlatformCommentsSync } from "./sync-comments.ts";

const config = loadAdapterConfig("xiaohongshu");

const SAMPLE_COMMENT: NormalizedComment = {
  commentId: "comment-1",
  workExternalId: "work-1",
  workTitle: "示例作品一",
  authorName: "用户A",
  content: "请问适合新手吗？",
  likeCount: 5,
  replyCount: 1,
  commentedAt: "2026-12-21T02:00:00.000Z",
  raw: { fields: { content: "请问适合新手吗？" } },
};

function fakeAdapter(options: {
  result?: { comments: NormalizedComment[]; emptyConfirmed: boolean };
  error?: unknown;
}) {
  const fetchOwnComments = vi.fn(async () => {
    if (options.error) {
      throw options.error;
    }
    return options.result ?? { comments: [SAMPLE_COMMENT], emptyConfirmed: false };
  });
  const adapter: PlatformAdapter = {
    platform: "xiaohongshu",
    config,
    checkLogin: vi.fn(async () => ({ status: "logged_in" as const, message: "" })),
    openLogin: vi.fn(async () => undefined),
    fetchOwnComments,
    prefillPublishPage: vi.fn(async () => {
      throw new Error("unused");
    }),
    detectReceipt: vi.fn(async () => ({
      status: "not_found" as const,
      candidateCount: 0,
      matched: null,
      message: "",
    })),
    fetchOwnMetrics: vi.fn(async () => ({ records: [], emptyConfirmed: true })),
  };
  return { adapter, fetchOwnComments };
}

function setup(options: Parameters<typeof fakeAdapter>[0]) {
  const { adapter, fetchOwnComments } = fakeAdapter(options);
  const ingest = vi.fn(async (payload: ConnectorCommentBatchPayload) => ({
    batchId: payload.batchId,
    status: payload.status,
    commentCount: payload.comments.length,
    duplicate: false,
  }));
  const getPage = vi.fn(async () => ({}) as Page);
  const now = () => new Date("2026-12-27T03:00:00.000Z");
  return { adapter, fetchOwnComments, ingest, getPage, now };
}

describe("评论同步编排", () => {
  it("提取评论后回传完整批次并汇总结果", async () => {
    const { adapter, ingest, getPage, now } = setup({});
    const { outcome, payload } = await runPlatformCommentsSync({
      adapter,
      getPage,
      trigger: "manual",
      now,
      ingest,
      makeBatchId: () => "00000000-0000-4000-8000-000000000001",
    });
    expect(payload).toMatchObject({
      batchId: "00000000-0000-4000-8000-000000000001",
      platform: "xiaohongshu",
      adapterVersion: config.adapterVersion,
      trigger: "manual",
      status: "succeeded",
      errorKind: null,
      errorMessage: null,
      comments: [SAMPLE_COMMENT],
    });
    expect(payload.startedAt).toBe("2026-12-27T03:00:00.000Z");
    expect(ingest).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({
      ok: true,
      platform: "xiaohongshu",
      adapterVersion: config.adapterVersion,
      status: "succeeded",
      commentCount: 1,
      errorKind: null,
    });
    expect(outcome.message).toContain("写入 1 条评论");
  });

  it("确认空评论时写入成功空批次并说明未写入新记录", async () => {
    const { adapter, ingest, getPage, now } = setup({
      result: { comments: [], emptyConfirmed: true },
    });
    const { outcome, payload } = await runPlatformCommentsSync({
      adapter,
      getPage,
      trigger: "scheduled",
      now,
      ingest,
    });
    expect(payload.status).toBe("succeeded");
    expect(payload.comments).toEqual([]);
    expect(outcome.ok).toBe(true);
    expect(outcome.commentCount).toBe(0);
    expect(outcome.message).toContain("账号暂无评论");
  });

  it("登录过期、风控、页面改版与提取异常均带空评论失败，并保留中文错误", async () => {
    const cases: Array<{
      error: unknown;
      status: ConnectorCommentBatchPayload["status"];
      kind: ConnectorCommentBatchPayload["errorKind"];
      payloadPart: string;
      outcomePart: string;
    }> = [
      {
        error: new ConnectorError("login_required", "平台登录已过期，请重新登录。"),
        status: "login_required",
        kind: "login_required",
        payloadPart: "登录已过期",
        outcomePart: "需重新登录",
      },
      {
        error: new ConnectorError("captcha_or_risk", "检测到验证码或风控提示。"),
        status: "failed",
        kind: "captcha_or_risk",
        payloadPart: "验证码或风控提示",
        outcomePart: "验证码或风控提示",
      },
      {
        error: new ConnectorError("selector_missing", "页面可能已改版。"),
        status: "failed",
        kind: "selector_missing",
        payloadPart: "页面可能已改版",
        outcomePart: "评论同步失败",
      },
      {
        error: new Error("未知异常"),
        status: "failed",
        kind: "parse_error",
        payloadPart: "解析平台页面数据失败",
        outcomePart: "解析平台页面数据失败",
      },
    ];
    for (const item of cases) {
      const { adapter, ingest, getPage, now } = setup({ error: item.error });
      const { outcome, payload } = await runPlatformCommentsSync({
        adapter,
        getPage,
        trigger: "manual",
        now,
        ingest,
      });
      expect(payload.status).toBe(item.status);
      expect(payload.errorKind).toBe(item.kind);
      expect(payload.errorMessage).toContain(item.payloadPart);
      expect(payload.comments).toEqual([]);
      expect(outcome.ok).toBe(false);
      expect(outcome.status).toBe(item.status);
      expect(outcome.message).toContain(item.outcomePart);
      expect(ingest).toHaveBeenCalledTimes(1);
    }
  });

  it("未确认空列表时保守失败，不发送成功空批次", async () => {
    const { adapter, ingest, getPage, now } = setup({
      result: { comments: [], emptyConfirmed: false },
    });
    const { outcome, payload } = await runPlatformCommentsSync({
      adapter,
      getPage,
      trigger: "manual",
      now,
      ingest,
    });
    expect(payload.status).toBe("failed");
    expect(payload.errorKind).toBe("parse_error");
    expect(payload.errorMessage).toContain("无法确认账号评论列表为空");
    expect(payload.comments).toEqual([]);
    expect(outcome.ok).toBe(false);
  });

  it("回传工作台失败时返回明确中文错误", async () => {
    const { adapter, getPage, now } = setup({});
    const ingest = vi.fn(async () => {
      throw new Error("无法连接工作台");
    });
    const { outcome } = await runPlatformCommentsSync({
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
