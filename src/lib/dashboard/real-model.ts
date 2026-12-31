import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import {
  buildConclusions,
  buildKpis,
  buildMatrixRows,
  buildShare,
  buildTrend,
  buildTrendShares,
  resolvePlatformName,
  type DashboardDailyPoint,
  type DashboardDailySeries,
  type DashboardMatrixCell,
  type DashboardModel,
  type DashboardPlatformRow,
} from "@/lib/dashboard/analytics";
import { formatDateTime } from "@/lib/shared/format";
import { addDaysToDateKey, toDateKey } from "@/lib/shared/time";
import { summarizeTraffic } from "@/lib/traffic/summary";
import type { TrafficSource, TrafficSummaryRecord } from "@/lib/traffic/types";

function addDays(dateKey: string, days: number): string {
  return addDaysToDateKey(dateKey, days);
}

function labelOf(dateKey: string): string {
  return `${Number(dateKey.slice(5, 7))}/${Number(dateKey.slice(8, 10))}`;
}

function dateKeysBetween(startKey: string, endKey: string): string[] {
  const keys: string[] = [];
  let current = startKey;
  while (current <= endKey) {
    keys.push(current);
    current = addDays(current, 1);
  }
  return keys;
}

function sourceText(sources: TrafficSource[]): string {
  if (sources.length === 0) return "暂无数据";
  return sources.map((source) => TRAFFIC_SOURCE_LABELS[source]).join("、");
}

export function buildRealDashboardModel(
  records: TrafficSummaryRecord[],
  days: 7 | 30,
  now = new Date(),
): DashboardModel {
  const endKey = toDateKey(now);
  const rangeStartKey = addDays(endKey, -(days - 1));
  const sixtyStartKey = addDays(endKey, -59);
  const sixtyEndKey = endKey;
  const filtered = records.filter(
    (record) =>
      record.source !== "demo" &&
      record.statDate >= sixtyStartKey &&
      record.statDate <= sixtyEndKey,
  );
  const summary = summarizeTraffic(filtered, {
    startKey: rangeStartKey,
    endKey,
  });
  const summary60 = summarizeTraffic(filtered, {
    startKey: sixtyStartKey,
    endKey: sixtyEndKey,
  });
  const allDates = dateKeysBetween(sixtyStartKey, sixtyEndKey);
  const summary60ByPlatform = new Map(
    summary60.byPlatform.map((platform) => [platform.platform, platform]),
  );
  const series = {} as DashboardDailySeries;
  for (const platform of PLATFORM_IDS) {
    const platform60 = summary60ByPlatform.get(platform);
    const dailyByDate = new Map(platform60?.daily.map((point) => [point.date, point]) ?? []);
    const works = platform60?.works ?? [];
    series[platform] = allDates.map((dateKey) => {
      const point = dailyByDate.get(dateKey);
      const posts = works.filter((work) => work.statDate === dateKey).length;
      return {
        dateKey,
        label: labelOf(dateKey),
        views: point?.views ?? 0,
        interactions: point?.interactions ?? 0,
        followerDelta: point?.followerDelta ?? 0,
        posts,
      } satisfies DashboardDailyPoint;
    });
  }

  const platformRows: DashboardPlatformRow[] = summary.byPlatform.map((platform) => {
    const rangeDaily = platform.daily;
    const engagementRate =
      platform.hasData && platform.views > 0
        ? (platform.interactions / platform.views) * 100
        : null;
    return {
      platform: platform.platform,
      name: platform.displayName || resolvePlatformName(platform.platform),
      hasData: platform.hasData,
      views: platform.views,
      interactions: platform.interactions,
      engagementRate,
      followerDelta: platform.followerDelta,
      share: 0,
      spark: rangeDaily.map((point) => point.views),
      profile: null,
      sourcesText: platform.hasData ? sourceText(platform.sources) : "—",
      statDate: platform.latestStatDate,
      syncedAtLabel: platform.latestSyncedAt
        ? formatDateTime(new Date(platform.latestSyncedAt))
        : null,
      workCount: platform.workCount,
    };
  });
  const totalViews = summary.totals.views;
  const totalInteractions = summary.totals.interactions;
  const share = buildShare(platformRows);
  platformRows.forEach((row, index) => {
    row.share = share[index]?.share ?? 0;
  });
  const trend = buildTrend(series, days);
  const trendShares = buildTrendShares(trend);

  const episodeMap = new Map<
    string,
    { id: string; title: string; cells: Partial<Record<PlatformId, DashboardMatrixCell>> }
  >();
  for (const work of summary.works) {
    const key = work.contentProjectId ?? work.title ?? work.identity;
    const existing = episodeMap.get(key) ?? {
      id: key,
      title: work.title || "（无标题）",
      cells: {},
    };
    const cell = existing.cells[work.platform] ?? { views: 0, interactions: 0 };
    cell.views += work.views;
    cell.interactions += work.interactions;
    existing.cells[work.platform] = cell;
    episodeMap.set(key, existing);
  }
  const matrix = buildMatrixRows(Array.from(episodeMap.values()));

  const kpis = buildKpis(series, {
    fans: {
      label: "粉丝净增",
      value: summary.totals.followerDelta,
      testId: "dashboard-total-followers",
    },
    views: { value: summary.totals.views, testId: "dashboard-total-views" },
    engagement: {
      value: totalViews > 0 ? (totalInteractions / totalViews) * 100 : null,
      testId: "dashboard-engagement-rate",
    },
    posts: { value: summary.workCount, testId: "dashboard-work-count" },
  });
  const conclusions = buildConclusions({
    days,
    rows: platformRows,
    series,
    totalWorks: summary.workCount,
    totalInteractions,
    totalViews,
  });

  const dataTime = summary.hasData
    ? summary.latestStatDate
      ? `统计日期 ${summary.latestStatDate}${
          summary.latestSyncedAt
            ? ` · 同步于 ${formatDateTime(new Date(summary.latestSyncedAt))}`
            : ""
        }`
      : `近 ${days} 天`
    : `近 ${days} 天暂无数据`;

  return {
    mode: "real",
    days,
    rangeLabel: `近 ${days} 天`,
    dataTime,
    hasData: summary.hasData,
    totalWorks: summary.workCount,
    kpis,
    share,
    trend,
    trendShares,
    conclusions,
    platforms: platformRows,
    matrix,
  };
}
