import { PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";

/** 数据页共享模型：演示模式与真实模式都先归一到该模型，再由同一套组件渲染。 */

export type DashboardDailyPoint = {
  dateKey: string;
  label: string;
  views: number;
  interactions: number;
  followerDelta: number;
  posts: number;
};

export type DashboardDailySeries = Record<PlatformId, DashboardDailyPoint[]>;

export type DashboardBreakdown = {
  label: string;
  value: number;
  share: number;
};

export type DashboardProfile = {
  ageBreakdown: DashboardBreakdown[];
  cityBreakdown: DashboardBreakdown[];
} | null;

export type DashboardPlatformRow = {
  platform: PlatformId;
  name: string;
  hasData: boolean;
  views: number;
  interactions: number;
  engagementRate: number | null;
  followerDelta: number;
  share: number;
  spark: number[];
  profile: DashboardProfile;
  sourcesText?: string;
  statDate?: string | null;
  syncedAtLabel?: string | null;
  workCount?: number;
};

export type DashboardKpiKey = "fans" | "views" | "engagement" | "posts";
export type DashboardDeltaUnit = "count" | "percent" | "pp";

export type DashboardKpi = {
  key: DashboardKpiKey;
  label: string;
  value: number;
  valueKind: "int" | "compact" | "percent";
  valueTestId: string;
  deltaUnit: DashboardDeltaUnit;
  deltas: { today: number; week: number; month: number };
};

export type DashboardShareItem = {
  platform: PlatformId;
  name: string;
  value: number;
  share: number;
};

export type DashboardTrendPoint = {
  dateKey: string;
  label: string;
  total: number;
  values: Record<PlatformId, number>;
};

export type DashboardConclusionSegment = {
  text: string;
  bold?: boolean;
};

export type DashboardConclusionLine = DashboardConclusionSegment[];

export type DashboardMatrixCell = {
  views: number;
  interactions: number;
};

export type DashboardMatrixRow = {
  id: string;
  title: string;
  cells: Partial<Record<PlatformId, DashboardMatrixCell>>;
  totalViews: number;
  totalInteractions: number;
  engagementRate: number | null;
};

export type DashboardModel = {
  mode: "demo" | "real";
  days: 7 | 30;
  rangeLabel: string;
  dataTime: string;
  hasData: boolean;
  totalWorks: number;
  kpis: DashboardKpi[];
  share: DashboardShareItem[];
  trend: DashboardTrendPoint[];
  trendShares: DashboardShareItem[];
  conclusions: DashboardConclusionLine[];
  platforms: DashboardPlatformRow[];
  matrix: DashboardMatrixRow[];
};

export function sumMetric(
  points: DashboardDailyPoint[],
  metric: "views" | "interactions" | "followerDelta" | "posts",
): number {
  return points.reduce((total, point) => total + point[metric], 0);
}

export function sliceLastDays<T>(items: T[], days: number): T[] {
  return items.slice(Math.max(0, items.length - days));
}

function sumSeriesWindow(
  series: DashboardDailySeries,
  metric: "views" | "interactions" | "followerDelta" | "posts",
  start: number,
  end: number,
): number {
  let total = 0;
  for (const platform of PLATFORM_IDS) {
    const points = series[platform] ?? [];
    for (const point of points.slice(start, end)) {
      total += point[metric];
    }
  }
  return total;
}

function seriesLength(series: DashboardDailySeries): number {
  return Math.max(0, ...PLATFORM_IDS.map((platform) => series[platform]?.length ?? 0));
}

/** 计算窗口值与上一等长窗口值的差额（count：差值；percent：百分比变化；pp：互动率百分点差）。 */
export function windowDelta(
  series: DashboardDailySeries,
  metric: "fans" | "views" | "engagement" | "posts",
  windowDays: number,
): number {
  const length = seriesLength(series);
  if (length < windowDays) return 0;
  const currentStart = length - windowDays;
  const previousStart = Math.max(0, length - windowDays * 2);
  if (metric === "engagement") {
    const currentViews = sumSeriesWindow(series, "views", currentStart, length);
    const currentInteractions = sumSeriesWindow(series, "interactions", currentStart, length);
    const previousViews = sumSeriesWindow(series, "views", previousStart, currentStart);
    const previousInteractions = sumSeriesWindow(
      series,
      "interactions",
      previousStart,
      currentStart,
    );
    const currentRate = currentViews > 0 ? (currentInteractions / currentViews) * 100 : 0;
    const previousRate = previousViews > 0 ? (previousInteractions / previousViews) * 100 : 0;
    return round1(currentRate - previousRate);
  }
  if (metric === "views") {
    const current = sumSeriesWindow(series, "views", currentStart, length);
    const previous = sumSeriesWindow(series, "views", previousStart, currentStart);
    if (previous <= 0) return current > 0 ? 100 : 0;
    return round1(((current - previous) / previous) * 100);
  }
  const key = metric === "fans" ? "followerDelta" : "posts";
  const current = sumSeriesWindow(series, key, currentStart, length);
  const previous = sumSeriesWindow(series, key, previousStart, currentStart);
  return current - previous;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export type DashboardKpiValues = {
  fans: { label: string; value: number; testId: string };
  views: { value: number; testId: string };
  engagement: { value: number | null; testId: string };
  posts: { value: number; testId: string };
};

export function buildKpis(
  series: DashboardDailySeries,
  values: DashboardKpiValues,
): DashboardKpi[] {
  return [
    {
      key: "fans",
      label: values.fans.label,
      value: values.fans.value,
      valueKind: "int",
      valueTestId: values.fans.testId,
      deltaUnit: "count",
      deltas: {
        today: windowDelta(series, "fans", 1),
        week: windowDelta(series, "fans", 7),
        month: windowDelta(series, "fans", 30),
      },
    },
    {
      key: "views",
      label: "播放 / 阅读总量",
      value: values.views.value,
      valueKind: "compact",
      valueTestId: values.views.testId,
      deltaUnit: "percent",
      deltas: {
        today: windowDelta(series, "views", 1),
        week: windowDelta(series, "views", 7),
        month: windowDelta(series, "views", 30),
      },
    },
    {
      key: "engagement",
      label: "互动率",
      value: values.engagement.value ?? 0,
      valueKind: "percent",
      valueTestId: values.engagement.testId,
      deltaUnit: "pp",
      deltas: {
        today: windowDelta(series, "engagement", 1),
        week: windowDelta(series, "engagement", 7),
        month: windowDelta(series, "engagement", 30),
      },
    },
    {
      key: "posts",
      label: "发布数",
      value: values.posts.value,
      valueKind: "int",
      valueTestId: values.posts.testId,
      deltaUnit: "count",
      deltas: {
        today: windowDelta(series, "posts", 1),
        week: windowDelta(series, "posts", 7),
        month: windowDelta(series, "posts", 30),
      },
    },
  ];
}

export function buildShare(rows: DashboardPlatformRow[]): DashboardShareItem[] {
  const total = rows.reduce((sum, row) => sum + row.views, 0);
  return rows.map((row) => ({
    platform: row.platform,
    name: row.name,
    value: row.views,
    share: total > 0 ? (row.views / total) * 100 : 0,
  }));
}

export function buildTrend(
  series: DashboardDailySeries,
  days: number,
): DashboardTrendPoint[] {
  const byDate = new Map<string, DashboardTrendPoint>();
  for (const platform of PLATFORM_IDS) {
    const points = sliceLastDays(series[platform] ?? [], days);
    for (const point of points) {
      const existing =
        byDate.get(point.dateKey) ??
        ({
          dateKey: point.dateKey,
          label: point.label,
          total: 0,
          values: {
            xiaohongshu: 0,
            wechat: 0,
            douyin: 0,
            shipinhao: 0,
          },
        } as DashboardTrendPoint);
      existing.values[platform] += point.views;
      existing.total += point.views;
      byDate.set(point.dateKey, existing);
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

export function buildTrendShares(trend: DashboardTrendPoint[]): DashboardShareItem[] {
  const totals = new Map<PlatformId, number>();
  for (const platform of PLATFORM_IDS) totals.set(platform, 0);
  for (const point of trend) {
    for (const platform of PLATFORM_IDS) {
      totals.set(platform, (totals.get(platform) ?? 0) + point.values[platform]);
    }
  }
  const grandTotal = Array.from(totals.values()).reduce((sum, value) => sum + value, 0);
  return PLATFORM_IDS.map((platform) => ({
    platform,
    name: resolvePlatformName(platform),
    value: totals.get(platform) ?? 0,
    share:
      grandTotal > 0 ? ((totals.get(platform) ?? 0) / grandTotal) * 100 : 0,
  }));
}

export function buildConclusions(input: {
  days: number;
  rows: DashboardPlatformRow[];
  series: DashboardDailySeries;
  totalWorks: number;
  totalInteractions: number;
  totalViews: number;
}): DashboardConclusionLine[] {
  const lines: DashboardConclusionLine[] = [];
  const { rows, days, series } = input;

  // 1. 涨粉最多平台与合计占比
  const fansTotal = rows.reduce((sum, row) => sum + row.followerDelta, 0);
  const topFans = [...rows].sort((a, b) => b.followerDelta - a.followerDelta)[0];
  if (topFans && topFans.followerDelta > 0 && fansTotal > 0) {
    const share = Math.round((topFans.followerDelta / fansTotal) * 100);
    lines.push([
      { text: `近 ${days} 天涨粉最多的是` },
      { text: topFans.name, bold: true },
      { text: " " },
      { text: `+${formatInt(topFans.followerDelta)}`, bold: true },
      { text: "，占合计 " },
      { text: `+${formatInt(fansTotal)}`, bold: true },
      { text: " 的 " },
      { text: `${share}%`, bold: true },
    ]);
  }

  // 2. 播放占比最高平台
  const topViews = [...rows].sort((a, b) => b.views - a.views)[0];
  if (topViews && input.totalViews > 0 && topViews.views > 0) {
    const share = Math.round((topViews.views / input.totalViews) * 100);
    const activePlatforms = rows.filter((row) => row.views > 0).length;
    if (activePlatforms === 1) {
      lines.push([
        { text: `近 ${days} 天全部播放来自` },
        { text: topViews.name, bold: true },
        { text: "，合计 " },
        { text: formatCompact(input.totalViews), bold: true },
      ]);
    } else if (share >= 15) {
      lines.push([
        { text: `${share}%`, bold: true },
        { text: " 的播放来自 " },
        { text: topViews.name, bold: true },
      ]);
    }
  }

  // 3. 互动率最高 / 最低平台
  const withRate = rows.filter((row) => row.engagementRate !== null && row.views > 0);
  if (withRate.length >= 2) {
    const sorted = [...withRate].sort(
      (a, b) => (b.engagementRate ?? 0) - (a.engagementRate ?? 0),
    );
    const highest = sorted[0];
    const lowest = sorted[sorted.length - 1];
    lines.push([
      { text: "互动率最高的是" },
      { text: highest.name, bold: true },
      { text: " " },
      { text: `${(highest.engagementRate ?? 0).toFixed(1)}%`, bold: true },
      { text: "，最低的是" },
      { text: lowest.name, bold: true },
      { text: " " },
      { text: `${(lowest.engagementRate ?? 0).toFixed(1)}%`, bold: true },
    ]);
  }

  // 4. 近 7 天播放环比
  const weekDelta = windowDelta(series, "views", 7);
  if (weekDelta !== 0) {
    const direction = weekDelta > 0 ? "增长" : "下降";
    lines.push([
      { text: "近 7 天播放较前 7 天" },
      { text: `${direction} ${Math.abs(weekDelta).toFixed(1)}%`, bold: true },
    ]);
  }

  // 不足 3 条时补充作品与互动总量，保证有数据时至少 3 条
  if (lines.length < 3 && input.totalWorks > 0) {
    lines.push([
      { text: `近 ${days} 天共发布 ` },
      { text: `${input.totalWorks}`, bold: true },
      { text: " 期内容，合计互动 " },
      { text: formatInt(input.totalInteractions), bold: true },
      { text: " 次" },
    ]);
  }

  return lines.slice(0, 4);
}

export function formatInt(value: number): string {
  return value.toLocaleString("zh-CN");
}

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 100_000_000) {
    return `${(value / 100_000_000).toFixed(1)} 亿`;
  }
  if (Math.abs(value) >= 10_000) {
    return `${(value / 10_000).toFixed(1)} 万`;
  }
  return formatInt(value);
}

export function buildMatrixRows(
  entries: Array<{
    id: string;
    title: string;
    cells: Partial<Record<PlatformId, DashboardMatrixCell>>;
  }>,
): DashboardMatrixRow[] {
  return entries
    .map((entry) => {
      const cells = entry.cells;
      const totalViews = Object.values(cells).reduce((sum, cell) => sum + (cell?.views ?? 0), 0);
      const totalInteractions = Object.values(cells).reduce(
        (sum, cell) => sum + (cell?.interactions ?? 0),
        0,
      );
      return {
        id: entry.id,
        title: entry.title,
        cells,
        totalViews,
        totalInteractions,
        engagementRate: totalViews > 0 ? (totalInteractions / totalViews) * 100 : null,
      };
    })
    .sort((a, b) => b.totalViews - a.totalViews);
}

export function resolvePlatformName(platform: PlatformId): string {
  switch (platform) {
    case "xiaohongshu":
      return "小红书";
    case "wechat":
      return "公众号";
    case "douyin":
      return "抖音";
    case "shipinhao":
      return "视频号";
  }
}
