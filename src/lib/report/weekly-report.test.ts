import { describe, expect, it } from "vitest";
import { buildWeeklyReport } from "./weekly-report";
import type {
  WeeklyReportEntryInput,
  WeeklyReportReceiptInput,
} from "./types";
import type { TrafficSummaryRecord } from "@/lib/traffic/types";

function entry(overrides: Partial<WeeklyReportEntryInput> = {}): WeeklyReportEntryInput {
  return {
    id: "entry-1",
    projectId: "project-1",
    projectTitle: "早起方法",
    platform: "xiaohongshu",
    scheduledAt: "2026-12-22T02:00:00.000Z",
    receiptStatus: "published",
    receiptPublishedAt: "2026-12-22T03:00:00.000Z",
    receiptLink: "https://example.invalid/xhs/1",
    ...overrides,
  };
}

function receipt(overrides: Partial<WeeklyReportReceiptInput> = {}): WeeklyReportReceiptInput {
  return {
    projectId: "project-1",
    projectTitle: "早起方法",
    platform: "xiaohongshu",
    status: "published",
    publishedAt: "2026-12-22T03:00:00.000Z",
    link: "https://example.invalid/xhs/1",
    ...overrides,
  };
}

function traffic(overrides: Partial<TrafficSummaryRecord> = {}): TrafficSummaryRecord {
  return {
    id: overrides.id ?? "t1",
    statDate: "2026-12-22",
    platform: "xiaohongshu",
    contentProjectId: null,
    externalId: "note-1",
    title: "早起方法",
    link: null,
    views: 500,
    likes: 20,
    comments: 3,
    shares: 2,
    favorites: 5,
    followerDelta: 2,
    source: "connector",
    syncedAt: "2026-12-22T04:00:00.000Z",
    ...overrides,
  };
}

const WEEK = { weekStart: "2026-12-21", weekEnd: "2026-12-27" };

describe("确定性周报构建", () => {
  it("输入顺序不影响结果，相同输入重复构建的 Markdown 与汇总完全一致", () => {
    const entries = [
      entry(),
      entry({
        id: "entry-2",
        projectId: "project-2",
        projectTitle: "复盘方法",
        platform: "douyin",
        scheduledAt: "2026-12-23T06:00:00.000Z",
        receiptStatus: "pending",
        receiptPublishedAt: null,
        receiptLink: null,
      }),
    ];
    const receipts = [receipt()];
    const trafficRecords = [
      traffic(),
      traffic({
        id: "t2",
        platform: "douyin",
        externalId: "video-1",
        title: "复盘口播 | 竖版\n测试",
        statDate: "2026-12-23",
        views: 900,
        likes: 50,
        comments: 10,
        shares: 5,
        favorites: 0,
        followerDelta: 3,
        source: "csv",
        syncedAt: "2026-12-23T05:00:00.000Z",
      }),
    ];

    const first = buildWeeklyReport({
      ...WEEK,
      entries,
      receipts,
      trafficRecords,
    });
    const second = buildWeeklyReport({
      ...WEEK,
      entries: [...entries].reverse(),
      receipts: [...receipts].reverse(),
      trafficRecords: [...trafficRecords].reverse(),
    });

    expect(second.markdown).toBe(first.markdown);
    expect(second.summary).toEqual(first.summary);
    expect(first.markdown).not.toMatch(/生成时间|createdAt/);
  });

  it("汇总本周发布排期、回执、流量、最佳内容与缺失平台提示", () => {
    const { summary, markdown } = buildWeeklyReport({
      ...WEEK,
      entries: [
        entry(),
        entry({
          id: "entry-outside",
          projectTitle: "下周排期",
          scheduledAt: "2026-12-27T16:30:00.000Z", // 上海时间 12-28 00:30，属于下一周
        }),
      ],
      receipts: [
        receipt(),
        receipt({
          projectId: "project-old",
          projectTitle: "更早回执",
          platform: "wechat",
          publishedAt: "2026-12-20T03:00:00.000Z",
        }),
        receipt({
          projectId: "project-pending",
          projectTitle: "待发布回执",
          platform: "douyin",
          status: "pending",
          publishedAt: null,
        }),
      ],
      trafficRecords: [
        traffic(),
        traffic({
          id: "t2",
          platform: "douyin",
          externalId: "video-1",
          title: "复盘口播 | 竖版\n测试",
          statDate: "2026-12-23",
          views: 900,
          likes: 50,
          comments: 10,
          shares: 5,
          favorites: 0,
          followerDelta: 3,
          source: "csv",
          syncedAt: "2026-12-23T05:00:00.000Z",
        }),
        traffic({
          id: "t3",
          platform: "wechat",
          externalId: "old-1",
          title: "区间外",
          statDate: "2026-12-20",
          views: 9999,
          source: "connector",
        }),
      ],
    });

    expect(summary.publish).toMatchObject({
      scheduledCount: 1,
      publishedCount: 1,
      pendingCount: 0,
    });
    expect(summary.publish.entries[0]).toMatchObject({
      entryId: "entry-1",
      platform: "xiaohongshu",
      platformName: "小红书",
    });
    expect(summary.receipts).toMatchObject({
      total: 1,
      published: 1,
      partial: 0,
      pending: 0,
    });
    expect(summary.traffic.hasData).toBe(true);
    expect(summary.traffic.totals.views).toBe(1400);
    expect(summary.traffic.sources).toEqual(["connector", "csv"]);
    expect(summary.missingPlatforms).toEqual(["wechat", "shipinhao"]);
    expect(summary.notes.join("\n")).toContain("公众号、视频号");
    expect(summary.notes.join("\n")).toContain("尚未覆盖到本周结束（2026-12-27）");
    expect(summary.notes.join("\n")).toContain("CSV 兜底导入数据");
    expect(summary.suggestions.join("\n")).toContain("复盘本周表现最好的内容《复盘口播 | 竖版 测试》");

    expect(markdown).toContain("# 周报：2026-12-21 至 2026-12-27");
    expect(markdown).toContain("确定性汇总（manual），不调用模型");
    expect(markdown).toContain("## 一、本周发布与回执");
    expect(markdown).toContain("## 二、流量汇总");
    expect(markdown).toContain("## 三、表现最好的内容");
    expect(markdown).toContain("## 四、数据缺失与未同步平台提示");
    expect(markdown).toContain("## 五、基础待办建议");
    expect(markdown).toContain("早起方法");
    expect(markdown).toContain("https://example.invalid/xhs/1");
    expect(markdown).toContain("复盘口播 \\| 竖版 测试");
    expect(markdown).toContain("本周表现最好的内容：**《复盘口播 | 竖版 测试》**");
    expect(markdown).not.toContain("下周排期");
    expect(markdown).not.toContain("更早回执");
    expect(markdown).not.toContain("区间外");
    expect(markdown).not.toContain("9999");
  });

  it("无流量数据时不编造数字，并明确说明数据缺失", () => {
    const { summary, markdown } = buildWeeklyReport({
      ...WEEK,
      entries: [],
      receipts: [],
      trafficRecords: [],
    });

    expect(summary.traffic.hasData).toBe(false);
    expect(summary.traffic.missingPlatforms).toEqual([
      "xiaohongshu",
      "wechat",
      "douyin",
      "shipinhao",
    ]);
    expect(summary.traffic.topContent).toBeNull();
    expect(summary.publish.scheduledCount).toBe(0);
    expect(summary.receipts.total).toBe(0);
    expect(summary.notes[0]).toContain("四个平台均无流量数据");
    expect(summary.suggestions.join("\n")).toContain("补充流量");

    expect(markdown).toContain("本周没有发布排期。");
    expect(markdown).toContain("本周没有发布时间落在本周期内的回执。");
    expect(markdown).toContain("本周四个平台均无流量数据，无法给出播放、互动与涨粉数字。");
    expect(markdown).toContain("本周暂无流量数据，无法评选表现最好的内容。");
    expect(markdown).not.toMatch(/合计：播放\/阅读 \d+/);
    expect(markdown).not.toMatch(/本周表现最好的内容：\*\*/);
    expect(markdown).not.toContain("数据来源：连接器");
    expect(markdown).toContain("| 小红书 | — | — | — | — | — | — | — | — | — |");
  });

  it("提示待发布排期、缺失链接与演示数据，并给出对应建议", () => {
    const { summary, markdown } = buildWeeklyReport({
      ...WEEK,
      entries: [
        entry({
          receiptStatus: "pending",
          receiptPublishedAt: null,
          receiptLink: null,
        }),
      ],
      receipts: [
        receipt({
          status: "partial",
          link: null,
        }),
      ],
      trafficRecords: [
        traffic({
          source: "demo",
          statDate: "2026-12-27",
          title: "演示作品",
          views: 300,
          favorites: 0,
          followerDelta: 0,
          externalId: "demo-1",
          syncedAt: "2026-12-27T05:00:00.000Z",
        }),
      ],
    });

    expect(summary.notes.join("\n")).toContain("演示数据（source=demo）");
    expect(summary.suggestions.join("\n")).toContain("尚未标记已发布的排期回执");
    expect(summary.suggestions.join("\n")).toContain("为 1 条已发布回执补全发布链接");
    expect(summary.suggestions.join("\n")).toContain("建议用连接器同步或 CSV 导入真实数据替换演示数据");
    expect(summary.traffic.missingPlatforms).toEqual(["wechat", "douyin", "shipinhao"]);
    expect(markdown).toContain("部分发布");
    expect(markdown).toContain("演示数据");
  });

  it("按 Asia/Shanghai 的周一边界归属排期与回执", () => {
    const nextWeekEntry = entry({
      id: "entry-monday",
      projectTitle: "周一凌晨排期",
      scheduledAt: "2026-12-27T16:30:00.000Z",
      receiptStatus: "pending",
      receiptPublishedAt: null,
      receiptLink: null,
    });
    const current = buildWeeklyReport({
      ...WEEK,
      entries: [nextWeekEntry],
      receipts: [
        receipt({
          publishedAt: "2026-12-27T16:10:00.000Z",
          projectTitle: "周一凌晨回执",
        }),
      ],
      trafficRecords: [],
    });
    expect(current.summary.publish.scheduledCount).toBe(0);
    expect(current.summary.receipts.total).toBe(0);

    const next = buildWeeklyReport({
      weekStart: "2026-12-28",
      weekEnd: "2027-01-03",
      entries: [nextWeekEntry],
      receipts: [
        receipt({
          publishedAt: "2026-12-27T16:10:00.000Z",
          projectTitle: "周一凌晨回执",
        }),
      ],
      trafficRecords: [],
    });
    expect(next.summary.publish.scheduledCount).toBe(1);
    expect(next.summary.receipts.total).toBe(1);
    expect(next.markdown).toContain("周一凌晨排期");
    expect(next.markdown).toContain("周一凌晨回执");
  });
});
