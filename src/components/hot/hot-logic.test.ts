import { describe, expect, it } from "vitest";
import {
  DEMO_HOT_ITEMS,
  DEMO_NEWS_ITEMS,
  type DemoHotItem,
} from "./demo-hot-data";
import {
  DEFAULT_HOT_FILTER_STATE,
  buildHotTopicBody,
  buildNewsTopicBody,
  filterAndSortHotItems,
  formatHeat,
  hotAnglesOf,
  isMyTrack,
  newsCategoryCount,
  trendTypeOf,
} from "./hot-logic";

describe("hot-logic", () => {
  it("格式化热度并按趋势映射徽标类型", () => {
    expect(formatHeat(4_286_000)).toBe("428.6 万");
    expect(formatHeat(12_000)).toBe("1.2 万");
    expect(formatHeat(860)).toBe("860");
    expect(trendTypeOf({ trend: "rising" })).toBe("up");
    expect(trendTypeOf({ trend: "new" })).toBe("new");
    expect(trendTypeOf({ trend: "steady" })).toBe("flat");
    expect(trendTypeOf({ trend: "falling" })).toBe("flat");
  });

  it("按平台多选、赛道、标签、只看我的赛道与搜索组合筛选", () => {
    const xhs = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      platforms: ["xiaohongshu"],
    });
    expect(xhs.length).toBe(11);
    expect(xhs.every((item) => item.platforms.includes("xiaohongshu"))).toBe(true);

    const ai = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      category: "ai",
    });
    expect(ai.map((item) => item.id)).toEqual(["hot-4", "hot-12"]);

    const tags = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      tags: ["口播", "旅行攻略"],
    });
    expect(tags.map((item) => item.id)).toEqual(["hot-2", "hot-7", "hot-11"]);

    const myTrack = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      myTrack: true,
    });
    expect(myTrack.length).toBeGreaterThan(0);
    expect(myTrack.every(isMyTrack)).toBe(true);
    expect(myTrack.some((item) => item.categoryId === "travel")).toBe(false);

    const search = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      q: "AI 工具",
    });
    expect(search.map((item) => item.id)).toEqual(["hot-4", "hot-12"]);
  });

  it("按综合热度、上升最快与新上榜排序", () => {
    const hot = filterAndSortHotItems(DEMO_HOT_ITEMS, DEFAULT_HOT_FILTER_STATE);
    expect(hot.map((item) => item.rank)).toEqual(hot.map((item) => item.rank).sort((a, b) => a - b));

    const rise = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      sort: "rise",
    });
    expect(rise[0].id).toBe("hot-3");
    expect(rise[0].rise).toBe(16);

    const fresh = filterAndSortHotItems(DEMO_HOT_ITEMS, {
      ...DEFAULT_HOT_FILTER_STATE,
      sort: "new",
    });
    expect(fresh.slice(0, 3).map((item) => item.id)).toEqual(["hot-3", "hot-11", "hot-14"]);
    expect(fresh.every((item, index) => index < 3 || trendTypeOf(item) !== "new")).toBe(true);
  });

  it("每个赛道都有两个可用的选题角度", () => {
    for (const id of ["career", "content", "ai", "sidejob", "consumer", "lifestyle", "travel"] as const) {
      expect(hotAnglesOf(id)).toHaveLength(2);
    }
  });

  it("组装选题正文包含演示来源、角度与标签，不伪造真实来源", () => {
    const item = DEMO_HOT_ITEMS[0] as DemoHotItem;
    const withoutAngle = buildHotTopicBody(item);
    expect(withoutAngle).toContain(item.summary);
    expect(withoutAngle).toContain("来源：演示热榜");
    expect(withoutAngle).toContain("模拟数据，非真实榜单");
    expect(withoutAngle).not.toContain("选题角度：");

    const angle = hotAnglesOf(item.categoryId)[0];
    const withAngle = buildHotTopicBody(item, angle);
    expect(withAngle).toContain(`选题角度：${angle.title} —— ${angle.desc}`);
    expect(withAngle).toContain("#年终总结");
  });

  it("新闻分类计数与新闻选题正文", () => {
    expect(newsCategoryCount(DEMO_NEWS_ITEMS, "全部")).toBe(8);
    expect(newsCategoryCount(DEMO_NEWS_ITEMS, "平台政策")).toBe(3);
    expect(newsCategoryCount(DEMO_NEWS_ITEMS, "工具动态")).toBe(1);
    const news = DEMO_NEWS_ITEMS[0];
    const body = buildNewsTopicBody(news);
    expect(body).toContain("对创作者的影响：");
    expect(body).toContain("演示新闻");
    expect(body).toContain("模拟内容，非真实资讯");
    expect(body).not.toContain("http");
  });
});
