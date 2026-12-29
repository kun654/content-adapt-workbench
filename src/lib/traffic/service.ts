import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getPlatformConfig, PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import { CSV_IMPORT_BATCH_ADAPTER_VERSION } from "@/lib/connector/types";
import { getDb } from "@/lib/db";
import {
  connectorSyncBatches,
  contentProjects,
  trafficRecords,
} from "@/lib/db/schema";
import {
  addDaysToDateKey,
  DEFAULT_TIME_ZONE,
  toDateKey,
} from "@/lib/shared/time";
import { analyzeCsvImport, type CsvProjectRef } from "./csv";
import { buildTrafficRecordKey } from "./keys";
import {
  getDateKeyRangeBounds,
  summarizeTraffic,
  type TrafficRangeDays,
  type TrafficSummary,
} from "./summary";
import {
  CsvImportError,
  TRAFFIC_SOURCES,
  TrafficNotFoundError,
  TrafficValidationError,
  type CsvBatchRecord,
  type CsvImportBatchResult,
  type CsvImportResult,
  type CsvMappingInput,
  type PlatformDataSourceInfo,
  type TrafficSource,
  type TrafficSummaryRecord,
} from "./types";

export function parseTrafficRangeDays(value: unknown): TrafficRangeDays {
  if (value === 30 || value === "30") {
    return 30;
  }
  return 7;
}

export function getRecentDateRange(
  days: TrafficRangeDays,
  now = new Date(),
  timeZone = DEFAULT_TIME_ZONE,
): { startKey: string; endKey: string } {
  const endKey = toDateKey(now, timeZone);
  return { startKey: addDaysToDateKey(endKey, -(days - 1)), endKey };
}

const summaryRecordColumns = {
  id: trafficRecords.id,
  statDate: trafficRecords.statDate,
  platform: trafficRecords.platform,
  contentProjectId: trafficRecords.contentProjectId,
  externalId: trafficRecords.externalId,
  title: trafficRecords.title,
  link: trafficRecords.link,
  views: trafficRecords.views,
  likes: trafficRecords.likes,
  comments: trafficRecords.comments,
  shares: trafficRecords.shares,
  favorites: trafficRecords.favorites,
  followerDelta: trafficRecords.followerDelta,
  source: trafficRecords.source,
  syncedAt: trafficRecords.syncedAt,
};

export async function listTrafficSummaryRecordsInRange(
  startKey: string,
  endKey: string,
): Promise<TrafficSummaryRecord[]> {
  if (startKey > endKey) {
    return [];
  }
  const db = await getDb();
  return db
    .select(summaryRecordColumns)
    .from(trafficRecords)
    .where(and(gte(trafficRecords.statDate, startKey), lte(trafficRecords.statDate, endKey)));
}

export async function getTrafficSummaryForRange(
  startKey: string,
  endKey: string,
): Promise<TrafficSummary> {
  const records = await listTrafficSummaryRecordsInRange(startKey, endKey);
  return summarizeTraffic(records, { startKey, endKey });
}

export async function getProjectTrafficSummary(
  projectId: string,
): Promise<TrafficSummary | null> {
  const db = await getDb();
  const records = await db
    .select(summaryRecordColumns)
    .from(trafficRecords)
    .where(eq(trafficRecords.contentProjectId, projectId));
  if (records.length === 0) {
    return null;
  }
  const dates = records.map((record) => record.statDate).sort();
  return summarizeTraffic(records, {
    startKey: dates[0],
    endKey: dates[dates.length - 1],
  });
}

export async function getDashboardTraffic(
  days: TrafficRangeDays,
  now = new Date(),
): Promise<TrafficSummary> {
  const { startKey, endKey } = getRecentDateRange(days, now);
  return getTrafficSummaryForRange(startKey, endKey);
}

export async function getPlatformDataSources(): Promise<PlatformDataSourceInfo[]> {
  const db = await getDb();
  const rows = await db
    .select({
      platform: trafficRecords.platform,
      source: trafficRecords.source,
      statDate: trafficRecords.statDate,
      syncedAt: trafficRecords.syncedAt,
    })
    .from(trafficRecords);

  return PLATFORM_IDS.map((platform) => {
    const platformRows = rows.filter((row) => row.platform === platform);
    const sourceSet = new Set<TrafficSource>(platformRows.map((row) => row.source));
    const latestStatDate = platformRows.reduce<string | null>(
      (latest, row) => (latest === null || row.statDate > latest ? row.statDate : latest),
      null,
    );
    const latestSyncedAt = platformRows.reduce<Date | null>((latest, row) => {
      if (!row.syncedAt) return latest;
      return latest === null || row.syncedAt.getTime() > latest.getTime()
        ? row.syncedAt
        : latest;
    }, null);
    return {
      platform,
      sources: TRAFFIC_SOURCES.filter((source) => sourceSet.has(source)),
      recordCount: platformRows.length,
      latestStatDate,
      latestSyncedAt,
    };
  });
}

export async function listCsvProjectRefs(): Promise<CsvProjectRef[]> {
  const db = await getDb();
  const rows = await db
    .select({ id: contentProjects.id, title: contentProjects.title })
    .from(contentProjects);
  return rows;
}

export async function previewCsvImport(input: {
  text: string;
  rawMapping?: CsvMappingInput;
  fileName?: string;
}) {
  const projects = await listCsvProjectRefs();
  return analyzeCsvImport({
    text: input.text,
    rawMapping: input.rawMapping,
    projects,
    fileName: input.fileName,
  });
}

export async function importCsvText(input: {
  text: string;
  rawMapping?: CsvMappingInput;
  fileName?: string;
  now?: Date;
}): Promise<CsvImportResult> {
  const now = input.now ?? new Date();
  const projects = await listCsvProjectRefs();
  const analysis = analyzeCsvImport({
    text: input.text,
    rawMapping: input.rawMapping,
    projects,
    fileName: input.fileName,
  });

  if (!analysis.mapping) {
    throw new CsvImportError("列映射缺少必填字段，请先完成列映射并预览。");
  }
  if (analysis.validRows.length === 0) {
    throw new CsvImportError(
      `CSV 中没有可导入的有效数据行（共 ${analysis.totalRows} 行，${analysis.errorRows.length} 行有错误）。`,
    );
  }

  const byPlatform = new Map<PlatformId, Map<string, (typeof analysis.validRows)[number]>>();
  for (const row of analysis.validRows) {
    const key = buildTrafficRecordKey({
      platform: row.platform,
      statDate: row.statDate,
      externalId: row.externalId,
      contentProjectId: row.contentProjectId,
      link: row.link,
      title: row.title,
    });
    const platformRows = byPlatform.get(row.platform) ?? new Map();
    platformRows.set(key, row);
    byPlatform.set(row.platform, platformRows);
  }

  const db = await getDb();
  let dedupedCount = 0;
  let importedCount = 0;
  const batches: CsvImportBatchResult[] = [];

  db.transaction((tx) => {
    for (const platform of PLATFORM_IDS) {
      const rowsByKey = byPlatform.get(platform);
      if (!rowsByKey || rowsByKey.size === 0) {
        continue;
      }
      const keys = [...rowsByKey.keys()];
      const existingKeys = new Set(
        tx
          .select({ recordKey: trafficRecords.recordKey })
          .from(trafficRecords)
          .where(inArray(trafficRecords.recordKey, keys))
          .all()
          .map((row) => row.recordKey),
      );

      const batchId = randomUUID();
      tx.insert(connectorSyncBatches)
        .values({
          id: batchId,
          platform,
          adapterVersion: CSV_IMPORT_BATCH_ADAPTER_VERSION,
          status: "succeeded",
          trigger: "manual",
          startedAt: now,
          finishedAt: now,
          recordCount: rowsByKey.size,
          errorKind: null,
          errorMessage: null,
          createdAt: now,
        })
        .run();

      for (const [recordKey, row] of rowsByKey) {
        tx.insert(trafficRecords)
          .values({
            id: randomUUID(),
            recordKey,
            statDate: row.statDate,
            platform: row.platform,
            contentProjectId: row.contentProjectId,
            externalId: row.externalId,
            title: row.title,
            link: row.link,
            publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
            views: row.views,
            likes: row.likes,
            comments: row.comments,
            shares: row.shares,
            favorites: row.favorites,
            followerDelta: row.followerDelta,
            source: "csv",
            batchId,
            rawJson: row.raw,
            syncedAt: now,
          })
          .onConflictDoUpdate({
            target: trafficRecords.recordKey,
            set: {
              platform: row.platform,
              contentProjectId: row.contentProjectId,
              externalId: row.externalId,
              title: row.title,
              link: row.link,
              publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
              views: row.views,
              likes: row.likes,
              comments: row.comments,
              shares: row.shares,
              favorites: row.favorites,
              followerDelta: row.followerDelta,
              source: "csv",
              batchId,
              rawJson: row.raw,
              syncedAt: now,
            },
          })
          .run();
      }

      const batchDeduped =
        analysis.validRows.filter((row) => row.platform === platform).length -
        rowsByKey.size +
        existingKeys.size;
      dedupedCount += batchDeduped;
      importedCount += rowsByKey.size;
      batches.push({ id: batchId, platform, recordCount: rowsByKey.size });
    }
  });

  return {
    headers: analysis.headers,
    mapping: analysis.mapping,
    selectedMapping: analysis.selectedMapping,
    sampleRows: analysis.sampleRows,
    totalRows: analysis.totalRows,
    validRowCount: analysis.validRows.length,
    importedCount,
    dedupedCount,
    errorRows: analysis.errorRows,
    batches,
  };
}

export async function listCsvBatches(): Promise<CsvBatchRecord[]> {
  const db = await getDb();
  const batches = await db
    .select({
      id: connectorSyncBatches.id,
      platform: connectorSyncBatches.platform,
      importedAt: connectorSyncBatches.finishedAt,
      startedAt: connectorSyncBatches.startedAt,
      createdAt: connectorSyncBatches.createdAt,
    })
    .from(connectorSyncBatches)
    .where(eq(connectorSyncBatches.adapterVersion, CSV_IMPORT_BATCH_ADAPTER_VERSION))
    .orderBy(desc(connectorSyncBatches.startedAt), desc(connectorSyncBatches.createdAt));

  if (batches.length === 0) {
    return [];
  }

  const counts = await db
    .select({ batchId: trafficRecords.batchId, id: trafficRecords.id })
    .from(trafficRecords)
    .where(
      and(
        eq(trafficRecords.source, "csv"),
        inArray(
          trafficRecords.batchId,
          batches.map((batch) => batch.id),
        ),
      ),
    );
  const countByBatch = new Map<string, number>();
  for (const row of counts) {
    if (row.batchId) {
      countByBatch.set(row.batchId, (countByBatch.get(row.batchId) ?? 0) + 1);
    }
  }

  return batches.map((batch) => ({
    id: batch.id,
    platform: batch.platform as PlatformId,
    recordCount: countByBatch.get(batch.id) ?? 0,
    importedAt: batch.importedAt ?? batch.startedAt,
    createdAt: batch.createdAt,
  }));
}

export async function deleteCsvBatch(batchId: string): Promise<{ id: string; deletedRecords: number }> {
  if (!batchId || typeof batchId !== "string") {
    throw new TrafficValidationError("CSV 导入批次 ID 无效");
  }
  const db = await getDb();
  return db.transaction((tx) => {
    const batch = tx
      .select({
        id: connectorSyncBatches.id,
        adapterVersion: connectorSyncBatches.adapterVersion,
      })
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, batchId))
      .get();
    if (!batch || batch.adapterVersion !== CSV_IMPORT_BATCH_ADAPTER_VERSION) {
      throw new TrafficNotFoundError("CSV 导入批次不存在");
    }
    const removed = tx
      .delete(trafficRecords)
      .where(and(eq(trafficRecords.batchId, batchId), eq(trafficRecords.source, "csv")))
      .run();
    tx.delete(connectorSyncBatches).where(eq(connectorSyncBatches.id, batchId)).run();
    return { id: batchId, deletedRecords: removed.changes };
  });
}

const DEMO_BASES: Record<
  PlatformId,
  { views: number; likes: number; comments: number; shares: number; favorites: number; followerDelta: number }
> = {
  xiaohongshu: { views: 1800, likes: 126, comments: 18, shares: 9, favorites: 42, followerDelta: 6 },
  wechat: { views: 960, likes: 48, comments: 7, shares: 22, favorites: 15, followerDelta: 3 },
  douyin: { views: 2600, likes: 168, comments: 24, shares: 31, favorites: 20, followerDelta: 8 },
  shipinhao: { views: 1320, likes: 74, comments: 11, shares: 26, favorites: 13, followerDelta: 4 },
};

export const DEMO_TRAFFIC_DAYS = 7;

export async function loadDemoTraffic(
  now = new Date(),
): Promise<{ recordCount: number; platforms: number; days: number }> {
  const { startKey } = getRecentDateRange(DEMO_TRAFFIC_DAYS, now);
  const db = await getDb();
  let recordCount = 0;

  db.transaction((tx) => {
    tx.delete(trafficRecords).where(eq(trafficRecords.source, "demo")).run();
    PLATFORM_IDS.forEach((platform, platformIndex) => {
      const base = DEMO_BASES[platform];
      for (let dayIndex = 0; dayIndex < DEMO_TRAFFIC_DAYS; dayIndex += 1) {
        const statDate = addDaysToDateKey(startKey, dayIndex);
        const platformName = getPlatformConfig(platform)?.name ?? platform;
        const title = `${platformName}演示作品`;
        const externalId = `demo-${platform}-1`;
        const recordKey = buildTrafficRecordKey({
          platform,
          statDate,
          externalId,
          contentProjectId: null,
          link: null,
          title,
        });
        tx.insert(trafficRecords)
          .values({
            id: randomUUID(),
            recordKey,
            statDate,
            platform,
            contentProjectId: null,
            externalId,
            title,
            link: null,
            publishedAt: null,
            views: base.views + dayIndex * (110 + platformIndex * 20),
            likes: base.likes + dayIndex * (6 + platformIndex),
            comments: base.comments + dayIndex * 2,
            shares: base.shares + dayIndex,
            favorites: base.favorites + dayIndex * 3,
            followerDelta: base.followerDelta + (dayIndex % 3),
            source: "demo",
            batchId: null,
            rawJson: { demo: true, platform, dayIndex },
            syncedAt: now,
          })
          .run();
        recordCount += 1;
      }
    });
  });

  return { recordCount, platforms: PLATFORM_IDS.length, days: DEMO_TRAFFIC_DAYS };
}

// 供边界测试与调用方使用：日期区间对应的 UTC 起止边界。
export { getDateKeyRangeBounds };
