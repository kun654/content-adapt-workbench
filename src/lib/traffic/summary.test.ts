import { describe, expect, it } from "vitest";
import { summarizeTraffic } from "./summary";
import type { TrafficSummaryRecord } from "./types";

function record(overrides: Partial<TrafficSummaryRecord> = {}): TrafficSummaryRecord {
  return {
    id: overrides.id ?? `${overrides.platform ?? "xiaohongshu"}-${overrides.statDate ?? "2026-12-27"}-${overrides.title ?? "作品"}`,
    statDate: "2026-12-27",
    platform: "xiaohongshu",
    contentProjectId: null,
    externalId: null,
    title: "默认作品",
    link: null,
    views: 100,
    likes: 10,
    comments: 1,
    shares: 2,
    favorites: 3,
    followerDelta: 1,
    source: "connector",
    syncedAt: "2026-12-27T02:00:00.000Z",
    ...overrides,
  };
}

describe("流量混合来源汇总", () => {
  it("按区间与平台汇总播放/互动，同一作品取区间内最新快照，粉丝变化按记录累加", () => {
    const records: TrafficSummaryRecord[] = [
      record({
        platform: "xiaohongshu",
        statDate: "2026-12-22",
        externalId: "note-1",
        title: "旧快照",
        views: 50,
        likes: 5,
        comments: 1,
        shares: 1,
        favorites: 2,
        followerDelta: 2,
        source: "connector",
        syncedAt: "2026-12-22T02:00:00.000Z",
      }),
      record({
        platform: "xiaohongshu",
        statDate: "2026-12-25",
        externalId: "note-1",
        title: "最新快照",
        views: 200,
        likes: 20,
        comments: 3,
        shares: 4,
        favorites: 5,
        followerDelta: 4,
        source: "connector",
        syncedAt: "2026-12-25T02:00:00.000Z",
      }),
      record({
        platform: "xiaohongshu",
        statDate: "2026-12-26",
        externalId: "note-2",
        title: "第二作品",
        views: 80,
        likes: 8,
        comments: 2,
        shares: 1,
        favorites: 1,
        followerDelta: -1,
        source: "csv",
        syncedAt: "2026-12-26T02:00:00.000Z",
      }),
      record({
        platform: "douyin",
        statDate: "2026-12-24",
        contentProjectId: "project-1",
        title: "项目作品",
        views: 300,
        likes: 30,
        comments: 5,
        shares: 6,
        favorites: null,
        followerDelta: 7,
        source: "demo",
        syncedAt: "2026-12-24T02:00:00.000Z",
      }),
      // 区间外记录不参与统计
      record({
        platform: "xiaohongshu",
        statDate: "2026-12-19",
        externalId: "note-0",
        title: "区间外",
        views: 9999,
        source: "connector",
      }),
    ];

    const summary = summarizeTraffic(records, {
      startKey: "2026-12-21",
      endKey: "2026-12-27",
    });

    expect(summary.hasData).toBe(true);
    expect(summary.recordCount).toBe(4);
    expect(summary.workCount).toBe(3);
    expect(summary.totals).toEqual({
      views: 580,
      likes: 58,
      comments: 10,
      shares: 11,
      favorites: 6,
      interactions: 85,
      followerDelta: 12,
    });
    expect(summary.sources).toEqual(["connector", "csv", "demo"]);

    const xhs = summary.byPlatform.find((item) => item.platform === "xiaohongshu");
    expect(xhs).toMatchObject({
      hasData: true,
      recordCount: 3,
      workCount: 2,
      views: 280,
      interactions: 44,
      followerDelta: 5,
      sources: ["connector", "csv"],
      latestStatDate: "2026-12-26",
    });
    expect(xhs?.works[0]).toMatchObject({
      identity: "ext:note-1",
      title: "最新快照",
      views: 200,
      interactions: 32,
      source: "connector",
    });

    // 粉丝变化按区间内全部记录累加（2 + 4 - 1），区别于快照指标
    expect(xhs?.followerDelta).toBe(5);

    const douyin = summary.byPlatform.find((item) => item.platform === "douyin");
    expect(douyin).toMatchObject({
      hasData: true,
      views: 300,
      favorites: 0,
      interactions: 41,
      sources: ["demo"],
    });

    expect(summary.missingPlatforms).toEqual(["wechat", "shipinhao"]);
    expect(summary.topContent?.title).toBe("项目作品");
    expect(summary.byPlatform.find((item) => item.platform === "wechat")?.hasData).toBe(false);
    expect(xhs?.daily).toHaveLength(7);
    expect(xhs?.daily.find((point) => point.date === "2026-12-25")).toMatchObject({
      recordCount: 1,
      views: 200,
    });
    expect(xhs?.daily.find((point) => point.date === "2026-12-21")).toMatchObject({
      recordCount: 0,
      views: 0,
    });
  });

  it("同一作品同一天以同步时间较新的记录为准", () => {
    const summary = summarizeTraffic(
      [
        record({
          externalId: "same",
          statDate: "2026-12-27",
          views: 100,
          syncedAt: "2026-12-27T01:00:00.000Z",
        }),
        record({
          externalId: "same",
          statDate: "2026-12-27",
          views: 150,
          syncedAt: "2026-12-27T05:00:00.000Z",
        }),
      ],
      { startKey: "2026-12-27", endKey: "2026-12-27" },
    );
    expect(summary.byPlatform[0].views).toBe(150);
    expect(summary.workCount).toBe(1);
  });

  it("无流量数据时返回空汇总与 4 个缺失平台，不编造数字", () => {
    const summary = summarizeTraffic([], {
      startKey: "2026-12-21",
      endKey: "2026-12-27",
    });
    expect(summary.hasData).toBe(false);
    expect(summary.recordCount).toBe(0);
    expect(summary.workCount).toBe(0);
    expect(summary.totals).toMatchObject({
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      favorites: 0,
      interactions: 0,
      followerDelta: 0,
    });
    expect(summary.missingPlatforms).toEqual(["xiaohongshu", "wechat", "douyin", "shipinhao"]);
    expect(summary.topContent).toBeNull();
    expect(summary.sources).toEqual([]);
    expect(summary.latestStatDate).toBeNull();
    expect(summary.latestSyncedAt).toBeNull();
    expect(summary.byPlatform.every((platform) => !platform.hasData)).toBe(true);
    expect(summary.byPlatform[0].daily).toHaveLength(7);
  });

  it("支持限定平台列表并校验日期区间", () => {
    const summary = summarizeTraffic(
      [
        record({ platform: "xiaohongshu", statDate: "2026-12-27", views: 100 }),
        record({ platform: "douyin", statDate: "2026-12-27", views: 200 }),
      ],
      { startKey: "2026-12-27", endKey: "2026-12-27", platforms: ["xiaohongshu"] },
    );
    expect(summary.platforms).toEqual(["xiaohongshu"]);
    expect(summary.byPlatform).toHaveLength(1);
    expect(summary.totals.views).toBe(100);
    expect(summary.missingPlatforms).toEqual([]);

    expect(() =>
      summarizeTraffic([], { startKey: "2026-12-32", endKey: "2026-12-27" }),
    ).toThrow(/日期范围格式不正确/);
  });

  it("缺失粉丝变化保留为 null，不伪装成 0，合计只累加已知记录", () => {
    const summary = summarizeTraffic(
      [
        record({ externalId: "note-1", followerDelta: null, views: 100 }),
        record({ externalId: "note-2", followerDelta: 4, views: 50 }),
      ],
      { startKey: "2026-12-27", endKey: "2026-12-27" },
    );
    expect(summary.byPlatform[0].works.map((work) => work.followerDelta)).toEqual([
      null,
      4,
    ]);
    expect(summary.byPlatform[0].followerDelta).toBe(4);
    expect(summary.totals.followerDelta).toBe(4);
  });

  it("按项目 → 外部标识 → 归一化链接 → 标题确定作品身份，连接器与 CSV 同项目合并且不重复累加", () => {
    const summary = summarizeTraffic(
      [
        record({
          externalId: "ext-1",
          contentProjectId: "p1",
          title: "连接器作品",
          statDate: "2026-12-27",
          views: 100,
          source: "connector",
          syncedAt: "2026-12-27T02:00:00.000Z",
        }),
        record({
          externalId: null,
          contentProjectId: "p1",
          title: "CSV 作品",
          statDate: "2026-12-27",
          views: 120,
          source: "csv",
          syncedAt: "2026-12-27T03:00:00.000Z",
        }),
        record({ contentProjectId: "p2", title: "C", statDate: "2026-12-27", views: 80, platform: "douyin" }),
        record({ contentProjectId: "p2", title: "D", statDate: "2026-12-27", views: 90, platform: "douyin" }),
        record({ externalId: "ext-only", title: "仅外部标识", statDate: "2026-12-27", views: 45, platform: "douyin" }),
        record({ link: "https://example.invalid/work/1", title: "E", statDate: "2026-12-27", views: 60, platform: "wechat" }),
        record({ link: "https://example.invalid/work/1", title: "F", statDate: "2026-12-27", views: 70, platform: "wechat" }),
        record({ title: "同名", statDate: "2026-12-27", views: 40, platform: "shipinhao" }),
        record({ title: "同名", statDate: "2026-12-27", views: 50, platform: "shipinhao" }),
      ],
      { startKey: "2026-12-27", endKey: "2026-12-27" },
    );
    expect(summary.workCount).toBe(5);
    expect(summary.byPlatform.find((item) => item.platform === "xiaohongshu")?.views).toBe(120);
    expect(summary.byPlatform.find((item) => item.platform === "douyin")?.views).toBe(135);
  });
});
