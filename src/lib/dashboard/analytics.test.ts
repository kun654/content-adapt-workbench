import { describe, expect, it } from "vitest";
import { PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import {
  buildConclusions,
  buildKpis,
  buildMatrixRows,
  buildShare,
  buildTrend,
  buildTrendShares,
  windowDelta,
  type DashboardDailyPoint,
  type DashboardDailySeries,
  type DashboardPlatformRow,
} from "@/lib/dashboard/analytics";
import { buildRealDashboardModel } from "@/lib/dashboard/real-model";
import { buildDemoDashboardModel } from "@/components/dashboard/demo-model";
import type { TrafficSummaryRecord } from "@/lib/traffic/types";

function makeSeries(
  days: number,
  value: (platform: PlatformId, index: number) => Partial<DashboardDailyPoint>,
): DashboardDailySeries {
  const series = {} as DashboardDailySeries;
  for (const platform of PLATFORM_IDS) {
    series[platform] = Array.from({ length: days }, (_, index) => {
      const date = new Date(Date.UTC(2026, 10, 1 + index));
      const dateKey = date.toISOString().slice(0, 10);
      return {
        dateKey,
        label: `${date.getUTCMonth() + 1}/${date.getUTCDate()}`,
        views: 0,
        interactions: 0,
        followerDelta: 0,
        posts: 0,
        ...value(platform, index),
      };
    });
  }
  return series;
}

function makeRow(overrides: Partial<DashboardPlatformRow>): DashboardPlatformRow {
  return {
    platform: "xiaohongshu",
    name: "小红书",
    hasData: true,
    views: 0,
    interactions: 0,
    engagementRate: null,
    followerDelta: 0,
    share: 0,
    spark: [],
    profile: null,
    ...overrides,
  };
}

describe("dashboard analytics", () => {
  it("windowDelta 计算粉丝、播放、互动率与发布数变化", () => {
    const series = makeSeries(14, (platform, index) => {
      const current = index >= 7;
      return {
        views: current ? 200 : 100,
        interactions: current ? 40 : 10,
        followerDelta: current && platform === "xiaohongshu" ? 2 : 1,
        posts: current && platform === "xiaohongshu" ? 1 : 0,
      };
    });
    expect(windowDelta(series, "views", 7)).toBe(100);
    expect(windowDelta(series, "engagement", 7)).toBe(10);
    expect(windowDelta(series, "fans", 7)).toBe(7);
    expect(windowDelta(series, "posts", 7)).toBe(7);
  });

  it("buildKpis 产出 4 个指标且每个都有今日 / 近 7 天 / 近 30 天变化", () => {
    const series = makeSeries(60, () => ({ views: 10, interactions: 1 }));
    const kpis = buildKpis(series, {
      fans: { label: "粉丝总量", value: 100, testId: "fans" },
      views: { value: 600, testId: "views" },
      engagement: { value: 10, testId: "engagement" },
      posts: { value: 3, testId: "posts" },
    });
    expect(kpis.map((kpi) => kpi.key)).toEqual(["fans", "views", "engagement", "posts"]);
    for (const kpi of kpis) {
      expect(Object.keys(kpi.deltas)).toEqual(["today", "week", "month"]);
    }
  });

  it("buildShare 按播放量计算平台占比", () => {
    const share = buildShare([
      makeRow({ platform: "xiaohongshu", name: "小红书", views: 300 }),
      makeRow({ platform: "douyin", name: "抖音", views: 100 }),
    ]);
    expect(share[0]?.share).toBe(75);
    expect(share[1]?.share).toBe(25);
  });

  it("buildTrend 与 buildTrendShares 按日期聚合平台播放", () => {
    const series = makeSeries(7, (platform) => ({
      views: platform === "xiaohongshu" ? 30 : 10,
    }));
    const trend = buildTrend(series, 7);
    expect(trend).toHaveLength(7);
    expect(trend[0]?.total).toBe(60);
    const shares = buildTrendShares(trend);
    expect(shares.find((item) => item.platform === "xiaohongshu")?.share).toBe(50);
  });

  it("buildConclusions 从真实数据生成加粗关键词结论", () => {
    const rows = [
      makeRow({
        platform: "xiaohongshu",
        name: "小红书",
        views: 500,
        interactions: 59,
        engagementRate: 11.8,
        followerDelta: 239,
      }),
      makeRow({
        platform: "douyin",
        name: "抖音",
        views: 500,
        interactions: 12,
        engagementRate: 2.4,
        followerDelta: 0,
      }),
    ];
    const series = makeSeries(14, (platform, index) => ({
      views: platform === "xiaohongshu" ? (index >= 7 ? 700 : 500) / 7 : 100,
      interactions: platform === "xiaohongshu" ? 8 : 1,
    }));
    const lines = buildConclusions({
      days: 7,
      rows,
      series,
      totalWorks: 4,
      totalInteractions: 71,
      totalViews: 1000,
    });
    const texts = lines.map((line) => line.map((segment) => segment.text).join(""));
    expect(texts.length).toBeGreaterThanOrEqual(3);
    expect(texts.length).toBeLessThanOrEqual(4);
    expect(texts[0]).toContain("近 7 天涨粉最多的是小红书 +239");
    expect(texts[0]).toContain("占合计 +239 的 100%");
    expect(texts.join("\n")).toContain("50% 的播放来自 小红书");
    expect(texts.join("\n")).toContain("互动率最高的是小红书 11.8%，最低的是抖音 2.4%");
    expect(lines[0]?.some((segment) => segment.bold && segment.text === "小红书")).toBe(true);
  });

  it("buildMatrixRows 按期汇总并排序", () => {
    const rows = buildMatrixRows([
      {
        id: "a",
        title: "第一期",
        cells: { xiaohongshu: { views: 100, interactions: 10 } },
      },
      {
        id: "b",
        title: "第二期",
        cells: {
          xiaohongshu: { views: 500, interactions: 50 },
          douyin: { views: 500, interactions: 25 },
        },
      },
    ]);
    expect(rows[0]?.id).toBe("b");
    expect(rows[0]?.totalViews).toBe(1000);
    expect(rows[0]?.engagementRate).toBe(7.5);
    expect(rows[1]?.engagementRate).toBe(10);
  });
});

describe("dashboard models", () => {
  it("演示模型按 7 / 30 天产出同一形状", () => {
    for (const days of [7, 30] as const) {
      const model = buildDemoDashboardModel(days);
      expect(model.mode).toBe("demo");
      expect(model.hasData).toBe(true);
      expect(model.kpis).toHaveLength(4);
      expect(model.trend).toHaveLength(days);
      expect(model.platforms).toHaveLength(4);
      expect(model.conclusions.length).toBeGreaterThanOrEqual(3);
      expect(model.conclusions.length).toBeLessThanOrEqual(4);
      expect(model.matrix.length).toBeGreaterThan(0);
    }
  });

  it("真实模型过滤演示来源且不混入演示数据", () => {
    const now = new Date("2026-12-31T04:00:00Z");
    const base: Omit<TrafficSummaryRecord, "id" | "platform" | "source" | "views"> = {
      statDate: "2026-12-30",
      contentProjectId: "p1",
      externalId: null,
      title: "真实内容",
      link: null,
      likes: 3,
      comments: 2,
      shares: 1,
      favorites: null,
      followerDelta: 5,
      syncedAt: "2026-12-30T10:00:00Z",
    };
    const records: TrafficSummaryRecord[] = [
      { ...base, id: "r1", platform: "xiaohongshu", source: "csv", views: 1000 },
      { ...base, id: "r2", platform: "douyin", source: "demo", views: 99999 },
    ];
    const model = buildRealDashboardModel(records, 7, now);
    expect(model.mode).toBe("real");
    expect(model.hasData).toBe(true);
    expect(model.dataTime).toContain("统计日期");
    expect(model.kpis[0]?.label).toBe("粉丝净增");
    const xhs = model.platforms.find((row) => row.platform === "xiaohongshu");
    const douyin = model.platforms.find((row) => row.platform === "douyin");
    expect(xhs?.views).toBe(1000);
    expect(douyin?.hasData).toBe(false);
    expect(douyin?.views).toBe(0);
    expect(model.matrix[0]?.title).toBe("真实内容");
  });

  it("真实模型无数据时返回空状态模型", () => {
    const model = buildRealDashboardModel([], 30, new Date("2026-12-31T04:00:00Z"));
    expect(model.hasData).toBe(false);
    expect(model.dataTime).toContain("暂无数据");
    expect(model.conclusions).toEqual([]);
    expect(model.matrix).toEqual([]);
  });
});
