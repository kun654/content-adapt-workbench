import {
  DEMO_HOT_ANGLES,
  DEMO_HOT_CATEGORIES,
  DEMO_HOT_PLATFORMS,
  MY_TRACK_CATEGORIES,
  MY_TRACK_TAGS,
  type DemoHotAngle,
  type DemoHotCategoryId,
  type DemoHotItem,
  type DemoHotPlatform,
  type DemoHotPlatformId,
  type DemoHotTrendType,
  type DemoNewsCategory,
  type DemoNewsItem,
} from "./demo-hot-data";

export type HotSort = "hot" | "rise" | "new";

export type HotFilterState = {
  platforms: DemoHotPlatformId[];
  category: DemoHotCategoryId | "all";
  tags: string[];
  myTrack: boolean;
  q: string;
  sort: HotSort;
};

export const DEFAULT_HOT_FILTER_STATE: HotFilterState = {
  platforms: [],
  category: "all",
  tags: [],
  myTrack: false,
  q: "",
  sort: "hot",
};

export function categoryLabel(id: DemoHotCategoryId | "all"): string {
  return DEMO_HOT_CATEGORIES.find((item) => item.id === id)?.label ?? id;
}

export function demoPlatformOf(id: DemoHotPlatformId): DemoHotPlatform {
  const platform = DEMO_HOT_PLATFORMS.find((item) => item.id === id);
  if (!platform) {
    return { id, name: id, mark: "?", color: "var(--color-brand)" };
  }
  return platform;
}

export function hotAnglesOf(categoryId: DemoHotCategoryId): DemoHotAngle[] {
  return DEMO_HOT_ANGLES[categoryId] ?? [];
}

export function trendTypeOf(item: Pick<DemoHotItem, "trend">): DemoHotTrendType {
  if (item.trend === "new") return "new";
  if (item.trend === "rising") return "up";
  return "flat";
}

export function isMyTrack(item: DemoHotItem): boolean {
  return (
    MY_TRACK_CATEGORIES.includes(item.categoryId) ||
    item.tags.some((tag) => MY_TRACK_TAGS.includes(tag))
  );
}

export function formatHeat(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)} 亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`;
  return value.toLocaleString("zh-CN");
}

export function filterAndSortHotItems(
  items: DemoHotItem[],
  state: HotFilterState,
): DemoHotItem[] {
  const q = state.q.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (
      state.platforms.length > 0 &&
      !item.platforms.some((platform) => state.platforms.includes(platform))
    ) {
      return false;
    }
    if (state.category !== "all" && item.categoryId !== state.category) return false;
    if (state.tags.length > 0 && !item.tags.some((tag) => state.tags.includes(tag))) {
      return false;
    }
    if (state.myTrack && !isMyTrack(item)) return false;
    if (q) {
      const haystack = `${item.title} ${item.summary} ${item.tags.join(" ")} ${categoryLabel(item.categoryId)}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const sorted = filtered.slice();
  if (state.sort === "rise") {
    sorted.sort((a, b) => b.rise - a.rise || a.rank - b.rank);
  } else if (state.sort === "new") {
    sorted.sort((a, b) => {
      const newDiff = (trendTypeOf(b) === "new" ? 1 : 0) - (trendTypeOf(a) === "new" ? 1 : 0);
      return newDiff || b.rise - a.rise || a.rank - b.rank;
    });
  } else {
    sorted.sort((a, b) => a.rank - b.rank);
  }
  return sorted;
}

export function buildHotTopicBody(item: DemoHotItem, angle?: DemoHotAngle): string {
  const platformNames = item.platforms.map((id) => demoPlatformOf(id).name).join("、");
  const lines = [
    item.summary,
    "",
    `来源：演示热榜 · ${platformNames} · ${categoryLabel(item.categoryId)} · 热度 ${formatHeat(item.heat)}（模拟数据，非真实榜单）`,
  ];
  if (angle) {
    lines.push(`选题角度：${angle.title} —— ${angle.desc}`);
  }
  lines.push(`标签：${item.tags.map((tag) => `#${tag}`).join(" ")}`);
  return lines.join("\n");
}

export function buildNewsTopicBody(item: DemoNewsItem): string {
  return [
    item.summary,
    "",
    `对创作者的影响：${item.takeaway}`,
    "",
    `来源：演示新闻 · ${item.source} · ${item.publishedAt}（模拟内容，非真实资讯）`,
    `标签：${item.tags.map((tag) => `#${tag}`).join(" ")}`,
  ].join("\n");
}

export function newsCategoryCount(
  items: DemoNewsItem[],
  category: DemoNewsCategory | "全部",
): number {
  if (category === "全部") return items.length;
  return items.filter((item) => item.category === category).length;
}
