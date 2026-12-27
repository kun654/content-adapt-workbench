import {
  addDaysToDateKey,
  DEFAULT_TIME_ZONE,
  isValidDateKey,
  parseDateKey,
  zonedDateTimeToUtc,
} from "@/lib/shared/time";
import { PLATFORM_IDS, getPlatformConfig, type PlatformId } from "@/lib/content/platforms";
import { buildTrafficIdentity } from "./keys";
import {
  TRAFFIC_SOURCES,
  type TrafficSource,
  type TrafficSummaryRecord,
} from "./types";

export const TRAFFIC_RANGE_DAYS = [7, 30] as const;
export type TrafficRangeDays = (typeof TRAFFIC_RANGE_DAYS)[number];

// 报表/仪表盘只接受 4 个平台的数据；未知平台不参与汇总。
const PLATFORM_ORDER = new Map(PLATFORM_IDS.map((platform, index) => [platform, index]));

export type TrafficDailyPoint = {
  date: string;
  recordCount: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
  interactions: number;
  followerDelta: number;
};

export type TrafficWorkSummary = {
  platform: PlatformId;
  identity: string;
  title: string;
  externalId: string | null;
  contentProjectId: string | null;
  link: string | null;
  statDate: string;
  source: TrafficSource;
  syncedAt: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
  interactions: number;
  followerDelta: number | null;
};

export type PlatformTrafficSummary = {
  platform: PlatformId;
  displayName: string;
  hasData: boolean;
  recordCount: number;
  workCount: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
  interactions: number;
  followerDelta: number;
  sources: TrafficSource[];
  latestStatDate: string | null;
  latestSyncedAt: string | null;
  daily: TrafficDailyPoint[];
  works: TrafficWorkSummary[];
};

export type TrafficSummary = {
  startKey: string;
  endKey: string;
  platforms: PlatformId[];
  hasData: boolean;
  recordCount: number;
  workCount: number;
  totals: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    favorites: number;
    interactions: number;
    followerDelta: number;
  };
  byPlatform: PlatformTrafficSummary[];
  missingPlatforms: PlatformId[];
  works: TrafficWorkSummary[];
  topContent: TrafficWorkSummary | null;
  sources: TrafficSource[];
  latestStatDate: string | null;
  latestSyncedAt: string | null;
};

function timeOf(value: Date | string): number {
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function isoOf(value: Date | string): string {
  const time = timeOf(value);
  return new Date(time).toISOString();
}

function sortSources(values: Iterable<TrafficSource>): TrafficSource[] {
  const set = new Set(values);
  return TRAFFIC_SOURCES.filter((source) => set.has(source));
}

function interactionsOf(record: {
  likes: number;
  comments: number;
  shares: number;
  favorites: number | null;
}): number {
  return record.likes + record.comments + record.shares + (record.favorites ?? 0);
}

function toWorkSummary(
  platform: PlatformId,
  identity: string,
  record: TrafficSummaryRecord,
): TrafficWorkSummary {
  return {
    platform,
    identity,
    title: record.title,
    externalId: record.externalId,
    contentProjectId: record.contentProjectId,
    link: record.link,
    statDate: record.statDate,
    source: record.source,
    syncedAt: isoOf(record.syncedAt),
    views: record.views,
    likes: record.likes,
    comments: record.comments,
    shares: record.shares,
    favorites: record.favorites ?? 0,
    interactions: interactionsOf(record),
    followerDelta: record.followerDelta,
  };
}

function compareWorks(a: TrafficWorkSummary, b: TrafficWorkSummary): number {
  if (b.views !== a.views) return b.views - a.views;
  if (b.interactions !== a.interactions) return b.interactions - a.interactions;
  if (a.statDate !== b.statDate) return a.statDate < b.statDate ? 1 : -1;
  const platformDiff = (PLATFORM_ORDER.get(a.platform) ?? 0) - (PLATFORM_ORDER.get(b.platform) ?? 0);
  if (platformDiff !== 0) return platformDiff;
  return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
}

function listDateKeys(startKey: string, endKey: string): string[] {
  if (startKey > endKey) {
    return [];
  }
  const days: string[] = [];
  let current = startKey;
  while (current <= endKey) {
    days.push(current);
    current = addDaysToDateKey(current, 1);
  }
  return days;
}

export function getDateKeyRangeBounds(
  startKey: string,
  endKey: string,
  timeZone = DEFAULT_TIME_ZONE,
) {
  const start = parseDateKey(startKey);
  const end = parseDateKey(addDaysToDateKey(endKey, 1));
  return {
    start: zonedDateTimeToUtc(
      { year: start.year, month: start.month, day: start.day, hour: 0, minute: 0, second: 0 },
      timeZone,
    ),
    end: zonedDateTimeToUtc(
      { year: end.year, month: end.month, day: end.day, hour: 0, minute: 0, second: 0 },
      timeZone,
    ),
    startKey,
    endKey,
  };
}

export function summarizeTraffic(
  records: TrafficSummaryRecord[],
  options: {
    startKey: string;
    endKey: string;
    platforms?: readonly PlatformId[];
    timeZone?: string;
  },
): TrafficSummary {
  const platforms = [...(options.platforms ?? PLATFORM_IDS)];
  if (!isValidDateKey(options.startKey) || !isValidDateKey(options.endKey)) {
    throw new Error("统计日期范围格式不正确");
  }
  const dateKeys = listDateKeys(options.startKey, options.endKey);
  const platformSet = new Set(platforms);
  const filtered = records.filter(
    (record) =>
      platformSet.has(record.platform as PlatformId) &&
      record.statDate >= options.startKey &&
      record.statDate <= options.endKey,
  );

  const byPlatform: PlatformTrafficSummary[] = platforms.map((platform) => {
    const platformRecords = filtered.filter((record) => record.platform === platform);
    const worksByIdentity = new Map<string, { identity: string; record: TrafficSummaryRecord }>();

    for (const record of platformRecords) {
      const identity = buildTrafficIdentity(record);
      const existing = worksByIdentity.get(identity);
      if (
        !existing ||
        record.statDate > existing.record.statDate ||
        (record.statDate === existing.record.statDate &&
          timeOf(record.syncedAt) >= timeOf(existing.record.syncedAt))
      ) {
        worksByIdentity.set(identity, { identity, record });
      }
    }

    const works = [...worksByIdentity.values()]
      .map(({ identity, record }) => toWorkSummary(platform, identity, record))
      .sort(compareWorks);

    const totals = works.reduce(
      (sum, work) => ({
        views: sum.views + work.views,
        likes: sum.likes + work.likes,
        comments: sum.comments + work.comments,
        shares: sum.shares + work.shares,
        favorites: sum.favorites + work.favorites,
        interactions: sum.interactions + work.interactions,
      }),
      { views: 0, likes: 0, comments: 0, shares: 0, favorites: 0, interactions: 0 },
    );
    // 粉丝变化按区间内记录累加（其余指标为快照值，同一作品取区间内最新一条）；缺失值按 0 计入合计。
    const followerDelta = platformRecords.reduce(
      (sum, record) => sum + (record.followerDelta ?? 0),
      0,
    );

    const daily = dateKeys.map((date) => {
      const dayRecords = platformRecords.filter((record) => record.statDate === date);
      return {
        date,
        recordCount: dayRecords.length,
        views: dayRecords.reduce((sum, record) => sum + record.views, 0),
        likes: dayRecords.reduce((sum, record) => sum + record.likes, 0),
        comments: dayRecords.reduce((sum, record) => sum + record.comments, 0),
        shares: dayRecords.reduce((sum, record) => sum + record.shares, 0),
        favorites: dayRecords.reduce((sum, record) => sum + (record.favorites ?? 0), 0),
        interactions: dayRecords.reduce((sum, record) => sum + interactionsOf(record), 0),
        followerDelta: dayRecords.reduce(
          (sum, record) => sum + (record.followerDelta ?? 0),
          0,
        ),
      };
    });

    const latestStatDate = platformRecords.reduce<string | null>(
      (latest, record) => (latest === null || record.statDate > latest ? record.statDate : latest),
      null,
    );
    const latestSyncedAt = platformRecords.reduce<string | null>((latest, record) => {
      const iso = isoOf(record.syncedAt);
      return latest === null || iso > latest ? iso : latest;
    }, null);

    return {
      platform,
      displayName: getPlatformConfig(platform)?.name ?? platform,
      hasData: platformRecords.length > 0,
      recordCount: platformRecords.length,
      workCount: works.length,
      ...totals,
      followerDelta,
      sources: sortSources(platformRecords.map((record) => record.source)),
      latestStatDate,
      latestSyncedAt,
      daily,
      works,
    };
  });

  const allWorks = byPlatform.flatMap((platform) => platform.works).sort(compareWorks);
  const total = byPlatform.reduce(
    (sum, platform) => ({
      views: sum.views + platform.views,
      likes: sum.likes + platform.likes,
      comments: sum.comments + platform.comments,
      shares: sum.shares + platform.shares,
      favorites: sum.favorites + platform.favorites,
      interactions: sum.interactions + platform.interactions,
      followerDelta: sum.followerDelta + platform.followerDelta,
    }),
    {
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      favorites: 0,
      interactions: 0,
      followerDelta: 0,
    },
  );
  const latestStatDate = byPlatform.reduce<string | null>((latest, platform) => {
    if (!platform.latestStatDate) return latest;
    return latest === null || platform.latestStatDate > latest ? platform.latestStatDate : latest;
  }, null);
  const latestSyncedAt = byPlatform.reduce<string | null>((latest, platform) => {
    if (!platform.latestSyncedAt) return latest;
    return latest === null || platform.latestSyncedAt > latest ? platform.latestSyncedAt : latest;
  }, null);

  return {
    startKey: options.startKey,
    endKey: options.endKey,
    platforms,
    hasData: filtered.length > 0,
    recordCount: filtered.length,
    workCount: allWorks.length,
    totals: total,
    byPlatform,
    missingPlatforms: byPlatform.filter((platform) => !platform.hasData).map((platform) => platform.platform),
    works: allWorks,
    topContent: allWorks[0] ?? null,
    sources: sortSources(filtered.map((record) => record.source)),
    latestStatDate,
    latestSyncedAt,
  };
}
