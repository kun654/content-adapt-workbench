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

export type DemoPlatformFans = {
  platformId: "xiaohongshu" | "wechat" | "douyin" | "shipinhao";
  name: string;
  followers: number;
  growth30d: number;
};

export type DemoBreakdown = {
  label: string;
  value: number;
  share: number;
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

const PLATFORMS: DemoPlatformFans[] = [
  { platformId: "xiaohongshu", name: "小红书", followers: 48_620, growth30d: 1_280 },
  { platformId: "wechat", name: "公众号", followers: 35_240, growth30d: 760 },
  { platformId: "douyin", name: "抖音", followers: 28_700, growth30d: 920 },
  { platformId: "shipinhao", name: "视频号", followers: 15_900, growth30d: 324 },
];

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

  return {
    days,
    rangeLabel: `近 ${days} 天`,
    fanSeries,
    fansTotal: lastPoint.value,
    fansGrowth,
    viewsTotal,
    viewsGrowthRate: Math.round(viewsGrowthRate * 10) / 10,
    engagementRate: days === 7 ? 6.8 : 6.4,
    engagementDelta: days === 7 ? 0.9 : 1.2,
    posts: days === 7 ? 5 : 18,
    platforms: PLATFORMS,
    ageBreakdown: AGE_BREAKDOWN,
    cityBreakdown: CITY_BREAKDOWN,
    topContent: TOP_CONTENT,
  };
}
