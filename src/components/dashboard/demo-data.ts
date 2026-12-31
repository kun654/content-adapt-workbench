/**
 * UI 演示用确定性模拟数据。
 * 仅用于数据大屏的界面展示：不联网、不读数据库、不调用模型，也不代表任何真实平台数据。
 */
export const DEMO_DATA_SNAPSHOT_LABEL = "模拟快照 · 2026-12-29 09:30";
export const DEMO_DATA_NOTE =
  "演示数据：以下粉丝、互动、画像与内容表现均为界面模拟数据，不是真实平台数据；真实本地流量记录见下方「流量汇总」。";

export type DemoRangeDays = 7 | 30;

export type DemoFanPoint = {
  dateKey: string;
  label: string;
  value: number;
  gained: number;
};

export type DemoBreakdown = {
  label: string;
  value: number;
  share: number;
};

export type DemoPlatformProfile = {
  ageBreakdown: DemoBreakdown[];
  cityBreakdown: DemoBreakdown[];
};

export type DemoPlatformFans = {
  platformId: "xiaohongshu" | "wechat" | "douyin" | "shipinhao";
  name: string;
  followers: number;
  growth30d: number;
  views: number;
  profile: DemoPlatformProfile;
};

export type DemoTopContent = {
  id: string;
  title: string;
  platformId: DemoPlatformFans["platformId"];
  platformName: string;
  views: number;
  interactions: number;
  followerGain: number;
  engagementRate: number;
};

export type DemoDashboardData = {
  days: DemoRangeDays;
  rangeLabel: string;
  fanSeries: DemoFanPoint[];
  viewsSeries: DemoFanPoint[];
  fansTotal: number;
  fansGrowth: number;
  viewsTotal: number;
  viewsGrowthRate: number;
  engagementRate: number;
  engagementDelta: number;
  posts: number;
  platforms: DemoPlatformFans[];
  ageBreakdown: DemoBreakdown[];
  cityBreakdown: DemoBreakdown[];
  topContent: DemoTopContent[];
};

const ANCHOR_UTC = Date.UTC(2026, 11, 29);
const TOTAL_POINTS = 61;
const RANGE_START_INDEX = 30;

function dateParts(offsetFromAnchor: number): { dateKey: string; label: string } {
  const date = new Date(ANCHOR_UTC + offsetFromAnchor * 86_400_000);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return {
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    label: `${month}/${day}`,
  };
}

function buildFanSeries(): DemoFanPoint[] {
  const points: DemoFanPoint[] = [];
  for (let index = 0; index < TOTAL_POINTS; index += 1) {
    const relative = index - RANGE_START_INDEX;
    const wave = relative >= 0 ? 180 * Math.sin((relative * Math.PI) / 15) : 0;
    const value = Math.round(125_176 + relative * 109.4667 + wave);
    const previous =
      index === 0 ? value - 105 : Math.round(125_176 + (relative - 1) * 109.4667 + (relative - 1 >= 0 ? 180 * Math.sin(((relative - 1) * Math.PI) / 15) : 0));
    const { dateKey, label } = dateParts(index - TOTAL_POINTS + 1);
    points.push({ dateKey, label, value, gained: value - previous });
  }
  return points;
}

const FAN_SERIES = buildFanSeries();

function buildDailyViews(): number[] {
  return Array.from({ length: TOTAL_POINTS }, (_, index) => {
    const relative = index - RANGE_START_INDEX;
    return Math.round(
      108_000 +
        relative * 240 +
        9_500 * Math.sin((relative * Math.PI * 2) / 7) +
        4_200 * Math.cos((relative * Math.PI * 2) / 5),
    );
  });
}

const DAILY_VIEWS = buildDailyViews();

function buildViewsSeries(): DemoFanPoint[] {
  return DAILY_VIEWS.map((value, index) => {
    const previous = index === 0 ? value : DAILY_VIEWS[index - 1];
    const { dateKey, label } = dateParts(index - TOTAL_POINTS + 1);
    return { dateKey, label, value, gained: value - previous };
  });
}

const VIEWS_SERIES = buildViewsSeries();

function breakdown(entries: Array<[string, number]>): DemoBreakdown[] {
  return entries.map(([label, value]) => ({ label, value, share: value }));
}

const PLATFORM_PROFILES: Record<DemoPlatformFans["platformId"], DemoPlatformProfile> = {
  xiaohongshu: {
    ageBreakdown: breakdown([
      ["18–24 岁", 34],
      ["25–34 岁", 44],
      ["35–44 岁", 17],
      ["45 岁以上", 5],
    ]),
    cityBreakdown: breakdown([
      ["上海", 19],
      ["北京", 14],
      ["杭州", 13],
      ["其他城市", 54],
    ]),
  },
  wechat: {
    ageBreakdown: breakdown([
      ["18–24 岁", 8],
      ["25–34 岁", 38],
      ["35–44 岁", 36],
      ["45 岁以上", 18],
    ]),
    cityBreakdown: breakdown([
      ["北京", 17],
      ["上海", 16],
      ["广州", 12],
      ["其他城市", 55],
    ]),
  },
  douyin: {
    ageBreakdown: breakdown([
      ["18–24 岁", 42],
      ["25–34 岁", 40],
      ["35–44 岁", 14],
      ["45 岁以上", 4],
    ]),
    cityBreakdown: breakdown([
      ["成都", 14],
      ["广州", 13],
      ["上海", 11],
      ["其他城市", 62],
    ]),
  },
  shipinhao: {
    ageBreakdown: breakdown([
      ["18–24 岁", 8],
      ["25–34 岁", 30],
      ["35–44 岁", 38],
      ["45 岁以上", 24],
    ]),
    cityBreakdown: breakdown([
      ["广州", 16],
      ["上海", 14],
      ["北京", 12],
      ["其他城市", 58],
    ]),
  },
};

const PLATFORM_VIEW_WEIGHTS: Record<DemoPlatformFans["platformId"], number> = {
  xiaohongshu: 0.36,
  wechat: 0.24,
  douyin: 0.28,
  shipinhao: 0.12,
};

const PLATFORMS: Array<Omit<DemoPlatformFans, "views">> = [
  {
    platformId: "xiaohongshu",
    name: "小红书",
    followers: 48_620,
    growth30d: 1_280,
    profile: PLATFORM_PROFILES.xiaohongshu,
  },
  {
    platformId: "wechat",
    name: "公众号",
    followers: 35_240,
    growth30d: 760,
    profile: PLATFORM_PROFILES.wechat,
  },
  {
    platformId: "douyin",
    name: "抖音",
    followers: 28_700,
    growth30d: 920,
    profile: PLATFORM_PROFILES.douyin,
  },
  {
    platformId: "shipinhao",
    name: "视频号",
    followers: 15_900,
    growth30d: 324,
    profile: PLATFORM_PROFILES.shipinhao,
  },
];

function allocatePlatformViews(total: number): Record<DemoPlatformFans["platformId"], number> {
  const result = {} as Record<DemoPlatformFans["platformId"], number>;
  let allocated = 0;
  PLATFORMS.forEach((platform, index) => {
    const value =
      index === PLATFORMS.length - 1
        ? total - allocated
        : Math.round(total * PLATFORM_VIEW_WEIGHTS[platform.platformId]);
    result[platform.platformId] = Math.max(0, value);
    allocated += result[platform.platformId];
  });
  return result;
}

const AGE_BREAKDOWN: DemoBreakdown[] = [
  { label: "18–24 岁", value: 22, share: 22 },
  { label: "25–34 岁", value: 46, share: 46 },
  { label: "35–44 岁", value: 24, share: 24 },
  { label: "45 岁以上", value: 8, share: 8 },
];

const CITY_BREAKDOWN: DemoBreakdown[] = [
  { label: "上海", value: 18, share: 18 },
  { label: "北京", value: 15, share: 15 },
  { label: "杭州", value: 12, share: 12 },
  { label: "成都", value: 10, share: 10 },
  { label: "广州", value: 9, share: 9 },
  { label: "其他城市", value: 36, share: 36 },
];

const TOP_CONTENT: DemoTopContent[] = [
  {
    id: "demo-top-1",
    title: "下班后 2 小时，我如何把副业做成第二收入",
    platformId: "xiaohongshu",
    platformName: "小红书",
    views: 428_000,
    interactions: 35_600,
    followerGain: 1_120,
    engagementRate: 8.3,
  },
  {
    id: "demo-top-2",
    title: "2026 年终总结模板：把一年讲成一个故事",
    platformId: "wechat",
    platformName: "公众号",
    views: 186_000,
    interactions: 14_200,
    followerGain: 640,
    engagementRate: 7.6,
  },
  {
    id: "demo-top-3",
    title: "为什么你的口播留不住人？前 3 秒拆解",
    platformId: "douyin",
    platformName: "抖音",
    views: 512_000,
    interactions: 41_800,
    followerGain: 980,
    engagementRate: 8.2,
  },
  {
    id: "demo-top-4",
    title: "县城咖啡店观察：年轻人为什么愿意为情绪买单",
    platformId: "shipinhao",
    platformName: "视频号",
    views: 214_000,
    interactions: 16_800,
    followerGain: 540,
    engagementRate: 7.8,
  },
  {
    id: "demo-top-5",
    title: "AI 工具做内容，哪些环节真的能省时间",
    platformId: "xiaohongshu",
    platformName: "小红书",
    views: 298_000,
    interactions: 22_400,
    followerGain: 760,
    engagementRate: 7.5,
  },
];

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function getDemoDashboardData(days: DemoRangeDays): DemoDashboardData {
  const startIndex = TOTAL_POINTS - days;
  const fanSeries = FAN_SERIES.slice(startIndex);
  const firstPoint = fanSeries[0];
  const lastPoint = fanSeries[fanSeries.length - 1];
  const previousPoint = FAN_SERIES[startIndex - 1] ?? firstPoint;
  const fansGrowth = lastPoint.value - previousPoint.value;

  const currentViews = DAILY_VIEWS.slice(startIndex);
  const previousViews = DAILY_VIEWS.slice(Math.max(0, startIndex - days), startIndex);
  const viewsTotal = sum(currentViews);
  const previousViewsTotal = sum(previousViews);
  const viewsGrowthRate =
    previousViewsTotal > 0
      ? ((viewsTotal - previousViewsTotal) / previousViewsTotal) * 100
      : 0;
  const platformViews = allocatePlatformViews(viewsTotal);

  return {
    days,
    rangeLabel: `近 ${days} 天`,
    fanSeries,
    viewsSeries: VIEWS_SERIES.slice(startIndex),
    fansTotal: lastPoint.value,
    fansGrowth,
    viewsTotal,
    viewsGrowthRate: Math.round(viewsGrowthRate * 10) / 10,
    engagementRate: days === 7 ? 6.8 : 6.4,
    engagementDelta: days === 7 ? 0.9 : 1.2,
    posts: days === 7 ? 5 : 18,
    platforms: PLATFORMS.map((platform) => ({
      ...platform,
      views: platformViews[platform.platformId],
    })),
    ageBreakdown: AGE_BREAKDOWN,
    cityBreakdown: CITY_BREAKDOWN,
    topContent: TOP_CONTENT,
  };
}

/* ---------- 数据页视觉升级（票 34）：统一演示日序列与每期 × 平台矩阵 ---------- */

import type { PlatformId } from "@/lib/content/platforms";
import type {
  DashboardDailyPoint,
  DashboardDailySeries,
  DashboardMatrixCell,
} from "@/lib/dashboard/analytics";

const DEMO_DAY_PLATFORM_WEIGHTS: Record<PlatformId, number> = {
  xiaohongshu: 0.39,
  wechat: 0.23,
  douyin: 0.28,
  shipinhao: 0.1,
};

const DEMO_PLATFORM_INTERACTION_RATES: Record<PlatformId, number> = {
  xiaohongshu: 11.8,
  wechat: 5.2,
  douyin: 4.4,
  shipinhao: 6.0,
};

function allocateDay(
  total: number,
  weights: Record<PlatformId, number>,
  primary: PlatformId,
): Record<PlatformId, number> {
  const result: Record<PlatformId, number> = {
    xiaohongshu: 0,
    wechat: 0,
    douyin: 0,
    shipinhao: 0,
  };
  let allocated = 0;
  for (const platform of ["wechat", "douyin", "shipinhao"] as const) {
    const value = Math.floor(total * weights[platform]);
    result[platform] = value;
    allocated += value;
  }
  result[primary] = Math.max(0, total - allocated);
  return result;
}

const DEMO_POSTS_PER_DAY = (() => {
  const flags = new Array<boolean>(60).fill(false);
  for (let index = 0; index <= 28; index += 2) flags[index] = true;
  for (const index of [30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 51, 52]) {
    flags[index] = true;
  }
  for (const index of [53, 54, 55, 57, 59]) flags[index] = true;
  return flags;
})();

const DEMO_DAILY_SERIES: DashboardDailySeries = (() => {
  const series: DashboardDailySeries = {
    xiaohongshu: [],
    wechat: [],
    douyin: [],
    shipinhao: [],
  };
  // 取最近 60 天（DAILY_VIEWS 与 FAN_SERIES 的索引 1..60），支持 30 天 / 前 30 天对比。
  for (let index = 1; index <= 60; index += 1) {
    const viewsTotal = DAILY_VIEWS[index];
    const gainsTotal = FAN_SERIES[index].gained;
    const viewsByPlatform = allocateDay(viewsTotal, PLATFORM_VIEW_WEIGHTS, "xiaohongshu");
    const gainsByPlatform = allocateDay(
      gainsTotal,
      DEMO_DAY_PLATFORM_WEIGHTS,
      "xiaohongshu",
    );
    const postPlatform: PlatformId = (["xiaohongshu", "wechat", "douyin", "shipinhao"] as const)[
      (index - 1) % 4
    ];
    const { dateKey, label } = dateParts(index - TOTAL_POINTS + 1);
    for (const platform of ["xiaohongshu", "wechat", "douyin", "shipinhao"] as const) {
      const point: DashboardDailyPoint = {
        dateKey,
        label,
        views: viewsByPlatform[platform],
        interactions: Math.round(
          (viewsByPlatform[platform] * DEMO_PLATFORM_INTERACTION_RATES[platform]) / 100,
        ),
        followerDelta: gainsByPlatform[platform],
        posts: DEMO_POSTS_PER_DAY[index - 1] && postPlatform === platform ? 1 : 0,
      };
      series[platform].push(point);
    }
  }
  return series;
})();

export function getDemoDailySeries(): DashboardDailySeries {
  return DEMO_DAILY_SERIES;
}

export type DemoEpisode = {
  id: string;
  title: string;
  cells: Partial<Record<PlatformId, DashboardMatrixCell>>;
};

const DEMO_EPISODES: DemoEpisode[] = [
  {
    id: "demo-ep-1",
    title: "下班后 2 小时，我如何把副业做成第二收入",
    cells: {
      xiaohongshu: { views: 428_000, interactions: 50_504 },
      wechat: { views: 64_200, interactions: 3_338 },
      douyin: { views: 186_000, interactions: 8_184 },
      shipinhao: { views: 52_000, interactions: 3_120 },
    },
  },
  {
    id: "demo-ep-2",
    title: "2026 年终总结模板：把一年讲成一个故事",
    cells: {
      xiaohongshu: { views: 156_000, interactions: 18_408 },
      wechat: { views: 186_000, interactions: 9_672 },
      douyin: { views: 98_000, interactions: 4_312 },
      shipinhao: { views: 41_000, interactions: 2_460 },
    },
  },
  {
    id: "demo-ep-3",
    title: "为什么你的口播留不住人？前 3 秒拆解",
    cells: {
      xiaohongshu: { views: 132_000, interactions: 15_576 },
      wechat: { views: 48_000, interactions: 2_496 },
      douyin: { views: 512_000, interactions: 22_528 },
      shipinhao: { views: 76_000, interactions: 4_560 },
    },
  },
  {
    id: "demo-ep-4",
    title: "县城咖啡店观察：年轻人为什么愿意为情绪买单",
    cells: {
      xiaohongshu: { views: 88_000, interactions: 10_384 },
      wechat: { views: 52_000, interactions: 2_704 },
      douyin: { views: 72_000, interactions: 3_168 },
      shipinhao: { views: 214_000, interactions: 12_840 },
    },
  },
  {
    id: "demo-ep-5",
    title: "AI 工具做内容，哪些环节真的能省时间",
    cells: {
      xiaohongshu: { views: 298_000, interactions: 35_164 },
      wechat: { views: 94_000, interactions: 4_888 },
      douyin: { views: 128_000, interactions: 5_632 },
      shipinhao: { views: 39_000, interactions: 2_340 },
    },
  },
];

export function getDemoEpisodes(): DemoEpisode[] {
  return DEMO_EPISODES;
}
