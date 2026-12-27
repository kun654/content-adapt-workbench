import { describe, expect, it } from "vitest";
import { ConnectorError } from "./errors.ts";
import { matchReceiptRecord } from "./receipt-match.ts";
import type { NormalizedTrafficRecord } from "./types.ts";

function record(overrides: Partial<NormalizedTrafficRecord>): NormalizedTrafficRecord {
  return {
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
    ...overrides,
  };
}

const WINDOW = {
  title: "示例作品",
  link: null,
  windowStart: "2026-12-26T00:00:00.000Z",
  windowEnd: "2026-12-28T00:00:00.000Z",
};

describe("回执匹配（唯一命中才写入）", () => {
  it("有链接时优先按归一化链接精确匹配，唯一命中即成功", () => {
    const result = matchReceiptRecord(
      [record({ externalId: "a", title: "旧标题" }), record({ externalId: "b", link: "https://example.com/other" })],
      { ...WINDOW, link: "HTTPS://CREATOR.XIAOHONGSHU.COM/work/ext-1/" },
    );
    expect(result.status).toBe("matched");
    expect(result.candidateCount).toBe(1);
    expect(result.matched?.externalId).toBe("a");
  });

  it("无链接或链接未命中时按标题（折叠空白）+ 发布时间窗口匹配", () => {
    const result = matchReceiptRecord(
      [
        record({ externalId: "in", title: "  示例   作品 ", publishedAt: "2026-12-27T02:00:00.000Z" }),
        record({ externalId: "out", title: "示例作品", publishedAt: "2026-12-20T02:00:00.000Z" }),
      ],
      { ...WINDOW, title: "示例 作品", link: "https://example.com/not-found" },
    );
    expect(result.status).toBe("matched");
    expect(result.matched?.externalId).toBe("in");
  });

  it("多个候选视为歧义、不返回 matched；窗口内无作品视为未命中", () => {
    const ambiguous = matchReceiptRecord(
      [
        record({ externalId: "a", title: "示例作品" }),
        record({ externalId: "b", title: "示例作品", publishedAt: "2026-12-27T03:00:00.000Z" }),
      ],
      WINDOW,
    );
    expect(ambiguous.status).toBe("ambiguous");
    expect(ambiguous.candidateCount).toBe(2);
    expect(ambiguous.matched).toBeNull();

    const notFound = matchReceiptRecord(
      [record({ title: "示例作品", publishedAt: "2026-12-01T00:00:00.000Z" })],
      WINDOW,
    );
    expect(notFound.status).toBe("not_found");
    expect(notFound.candidateCount).toBe(0);

    const missingTime = matchReceiptRecord(
      [record({ title: "示例作品", publishedAt: null })],
      WINDOW,
    );
    expect(missingTime.status).toBe("not_found");
  });

  it("时间窗口非法时报错", () => {
    expect(() => matchReceiptRecord([], { ...WINDOW, windowStart: "bad" })).toThrow(ConnectorError);
    expect(() =>
      matchReceiptRecord([], {
        ...WINDOW,
        windowStart: "2026-12-29T00:00:00.000Z",
        windowEnd: "2026-12-28T00:00:00.000Z",
      }),
    ).toThrow(ConnectorError);
  });
});
