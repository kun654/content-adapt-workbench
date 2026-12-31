import {
  buildConclusions,
  buildKpis,
  buildMatrixRows,
  buildShare,
  buildTrend,
  buildTrendShares,
  sliceLastDays,
  sumMetric,
  type DashboardModel,
  type DashboardPlatformRow,
} from "@/lib/dashboard/analytics";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import {
  getDemoDashboardData,
  getDemoDailySeries,
  getDemoEpisodes,
} from "./demo-data";

export function buildDemoDashboardModel(days: 7 | 30): DashboardModel {
  const data = getDemoDashboardData(days);
  const series = getDemoDailySeries();
  const rangePoints = (platform: (typeof PLATFORM_IDS)[number]) =>
    sliceLastDays(series[platform], days);

  const platformRows: DashboardPlatformRow[] = data.platforms.map((platform) => {
    const points = rangePoints(platform.platformId);
    const views = sumMetric(points, "views");
    const interactions = sumMetric(points, "interactions");
    return {
      platform: platform.platformId,
      name: platform.name,
      hasData: true,
      views,
      interactions,
      engagementRate: views > 0 ? (interactions / views) * 100 : null,
      followerDelta: sumMetric(points, "followerDelta"),
      share: 0,
      spark: points.map((point) => point.views),
      profile: platform.profile,
      sourcesText: "演示数据",
      statDate: points[points.length - 1]?.dateKey ?? null,
      syncedAtLabel: null,
      workCount: undefined,
    };
  });
  const totalViews = platformRows.reduce((sum, row) => sum + row.views, 0);
  const totalInteractions = platformRows.reduce((sum, row) => sum + row.interactions, 0);
  const share = buildShare(platformRows);
  platformRows.forEach((row, index) => {
    row.share = share[index]?.share ?? 0;
  });
  const trend = buildTrend(series, days);
  const trendShares = buildTrendShares(trend);
  const matrix = buildMatrixRows(getDemoEpisodes());
  const totalPosts = rangePoints("xiaohongshu").length
    ? PLATFORM_IDS.reduce((sum, platform) => sum + sumMetric(rangePoints(platform), "posts"), 0)
    : 0;
  const kpis = buildKpis(series, {
    fans: { label: "粉丝总量", value: data.fansTotal, testId: "demo-kpi-fans" },
    views: { value: totalViews, testId: "demo-kpi-views" },
    engagement: {
      value: totalViews > 0 ? (totalInteractions / totalViews) * 100 : null,
      testId: "demo-kpi-engagement",
    },
    posts: { value: totalPosts, testId: "demo-kpi-posts" },
  });
  const conclusions = buildConclusions({
    days,
    rows: platformRows,
    series,
    totalWorks: matrix.length,
    totalInteractions,
    totalViews,
  });

  return {
    mode: "demo",
    days,
    rangeLabel: data.rangeLabel,
    dataTime: "模拟快照 · 2026-12-29 09:30",
    hasData: true,
    totalWorks: matrix.length,
    kpis,
    share,
    trend,
    trendShares,
    conclusions,
    platforms: platformRows,
    matrix,
  };
}
