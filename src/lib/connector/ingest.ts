import { randomUUID } from "node:crypto";
import { desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  connectorSyncBatches,
  contentProjects,
  publishReceipts,
  trafficRecords,
} from "@/lib/db/schema";
import { buildTrafficRecordKey } from "@/lib/traffic/keys";
import { extractLinkTokens, normalizeHttpLink } from "@/lib/shared/links";
import {
  CSV_IMPORT_BATCH_ADAPTER_VERSION,
  ConnectorValidationError,
  type ConnectorBatchPayload,
  type ConnectorSyncBatch,
  type IngestBatchResponse,
  type TrafficRecord,
} from "./types";
import { parseConnectorBatchPayload } from "./validation";

// 只在唯一命中时返回项目 ID；链接相同优先，其次按链接路径/查询参数中的外部作品标识匹配。
export function matchContentProjectId(
  record: Pick<ConnectorBatchPayload["records"][number], "externalId" | "link">,
  receipts: { projectId: string; link: string | null }[],
): string | null {
  const recordLink = normalizeHttpLink(record.link);
  if (recordLink) {
    const exactProjects = new Set(
      receipts
        .filter(
          (receipt) => receipt.link && normalizeHttpLink(receipt.link) === recordLink,
        )
        .map((receipt) => receipt.projectId),
    );
    if (exactProjects.size === 1) {
      return [...exactProjects][0];
    }
    if (exactProjects.size > 1) {
      return null;
    }
  }

  const externalId = record.externalId?.trim();
  if (!externalId) {
    return null;
  }
  const externalProjects = new Set(
    receipts
      .filter(
        (receipt) => receipt.link && extractLinkTokens(receipt.link).includes(externalId),
      )
      .map((receipt) => receipt.projectId),
  );
  return externalProjects.size === 1 ? [...externalProjects][0] : null;
}

export async function ingestConnectorBatch(input: unknown): Promise<IngestBatchResponse> {
  let data: ConnectorBatchPayload;
  try {
    data = parseConnectorBatchPayload(input);
  } catch (error) {
    throw new ConnectorValidationError(
      error instanceof Error ? error.message : "同步批次数据格式不正确",
    );
  }

  const startedAt = new Date(data.startedAt);
  const finishedAt = new Date(data.finishedAt);
  const db = await getDb();

  return db.transaction((tx) => {
    const existing = tx
      .select({
        id: connectorSyncBatches.id,
        status: connectorSyncBatches.status,
        recordCount: connectorSyncBatches.recordCount,
      })
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, data.batchId))
      .get();
    if (existing) {
      return {
        batchId: existing.id,
        status: existing.status,
        recordCount: existing.recordCount,
        duplicate: true,
      };
    }

    const receipts = tx
      .select({
        projectId: publishReceipts.projectId,
        link: publishReceipts.link,
      })
      .from(publishReceipts)
      .where(eq(publishReceipts.platform, data.platform))
      .all();

    tx.insert(connectorSyncBatches)
      .values({
        id: data.batchId,
        platform: data.platform,
        adapterVersion: data.adapterVersion,
        status: data.status,
        trigger: data.trigger,
        startedAt,
        finishedAt,
        recordCount: 0,
        errorKind: data.errorKind,
        errorMessage: data.errorMessage,
      })
      .run();

    let writtenCount = 0;
    if (data.status === "succeeded" && data.records.length > 0) {
      const uniqueByKey = new Map<
        string,
        {
          record: ConnectorBatchPayload["records"][number];
          contentProjectId: string | null;
        }
      >();
      for (const record of data.records) {
        const contentProjectId = matchContentProjectId(record, receipts);
        const recordKey = buildTrafficRecordKey({
          platform: data.platform,
          statDate: record.statDate,
          externalId: record.externalId,
          contentProjectId,
          link: record.link,
          title: record.title,
        });
        uniqueByKey.set(recordKey, { record, contentProjectId });
      }

      const syncedAt = finishedAt;
      for (const [recordKey, { record, contentProjectId }] of uniqueByKey) {
        tx.insert(trafficRecords)
          .values({
            id: randomUUID(),
            recordKey,
            statDate: record.statDate,
            platform: data.platform,
            contentProjectId,
            externalId: record.externalId,
            title: record.title,
            link: record.link,
            publishedAt: record.publishedAt ? new Date(record.publishedAt) : null,
            views: record.views,
            likes: record.likes,
            comments: record.comments,
            shares: record.shares,
            favorites: record.favorites,
            followerDelta: record.followerDelta,
            source: "connector",
            batchId: data.batchId,
            rawJson: record.raw,
            syncedAt,
          })
          .onConflictDoUpdate({
            target: trafficRecords.recordKey,
            set: {
              platform: data.platform,
              contentProjectId,
              externalId: record.externalId,
              title: record.title,
              link: record.link,
              publishedAt: record.publishedAt ? new Date(record.publishedAt) : null,
              views: record.views,
              likes: record.likes,
              comments: record.comments,
              shares: record.shares,
              favorites: record.favorites,
              followerDelta: record.followerDelta,
              batchId: data.batchId,
              rawJson: record.raw,
              syncedAt,
            },
          })
          .run();
      }
      writtenCount = uniqueByKey.size;
      tx.update(connectorSyncBatches)
        .set({ recordCount: writtenCount })
        .where(eq(connectorSyncBatches.id, data.batchId))
        .run();
    }

    return {
      batchId: data.batchId,
      status: data.status,
      recordCount: writtenCount,
      duplicate: false,
    };
  });
}

const batchColumns = {
  id: connectorSyncBatches.id,
  platform: connectorSyncBatches.platform,
  adapterVersion: connectorSyncBatches.adapterVersion,
  status: connectorSyncBatches.status,
  trigger: connectorSyncBatches.trigger,
  startedAt: connectorSyncBatches.startedAt,
  finishedAt: connectorSyncBatches.finishedAt,
  recordCount: connectorSyncBatches.recordCount,
  errorKind: connectorSyncBatches.errorKind,
  errorMessage: connectorSyncBatches.errorMessage,
};

export async function listSyncBatches(limit = 20): Promise<ConnectorSyncBatch[]> {
  const db = await getDb();
  return db
    .select(batchColumns)
    .from(connectorSyncBatches)
    .where(ne(connectorSyncBatches.adapterVersion, CSV_IMPORT_BATCH_ADAPTER_VERSION))
    .orderBy(desc(connectorSyncBatches.startedAt), desc(connectorSyncBatches.createdAt))
    .limit(limit);
}

export async function getSyncOverview(): Promise<{
  latestByPlatform: Partial<Record<string, ConnectorSyncBatch>>;
  lastSuccessAtByPlatform: Partial<Record<string, Date>>;
}> {
  const batches = await listSyncBatches(500);
  const latestByPlatform: Partial<Record<string, ConnectorSyncBatch>> = {};
  const lastSuccessAtByPlatform: Partial<Record<string, Date>> = {};
  for (const batch of batches) {
    if (!latestByPlatform[batch.platform]) {
      latestByPlatform[batch.platform] = batch;
    }
    if (
      batch.status === "succeeded" &&
      !lastSuccessAtByPlatform[batch.platform] &&
      batch.finishedAt
    ) {
      lastSuccessAtByPlatform[batch.platform] = batch.finishedAt;
    }
  }
  return { latestByPlatform, lastSuccessAtByPlatform };
}

const trafficRecordColumns = {
  id: trafficRecords.id,
  recordKey: trafficRecords.recordKey,
  statDate: trafficRecords.statDate,
  platform: trafficRecords.platform,
  contentProjectId: trafficRecords.contentProjectId,
  externalId: trafficRecords.externalId,
  title: trafficRecords.title,
  link: trafficRecords.link,
  publishedAt: trafficRecords.publishedAt,
  views: trafficRecords.views,
  likes: trafficRecords.likes,
  comments: trafficRecords.comments,
  shares: trafficRecords.shares,
  favorites: trafficRecords.favorites,
  followerDelta: trafficRecords.followerDelta,
  source: trafficRecords.source,
  batchId: trafficRecords.batchId,
  rawJson: trafficRecords.rawJson,
  syncedAt: trafficRecords.syncedAt,
};

export async function listTrafficRecords(limit = 20): Promise<TrafficRecord[]> {
  const db = await getDb();
  return db
    .select({
      ...trafficRecordColumns,
      projectTitle: contentProjects.title,
    })
    .from(trafficRecords)
    .leftJoin(contentProjects, eq(contentProjects.id, trafficRecords.contentProjectId))
    .orderBy(desc(trafficRecords.statDate), desc(trafficRecords.syncedAt), desc(trafficRecords.id))
    .limit(limit);
}
