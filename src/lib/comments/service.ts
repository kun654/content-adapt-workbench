import { and, desc, eq, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/lib/db";
import {
  commentInsights,
  connectorCommentBatches,
  connectorComments,
  contentProjects,
} from "@/lib/db/schema";
import type { PlatformId } from "@/lib/content/platforms";
import { CommentsError } from "./errors";
import type {
  CommentRecord,
  CommentSyncBatch,
  StoredCommentInsight,
} from "./types";

const commentColumns = {
  id: connectorComments.id,
  commentKey: connectorComments.commentKey,
  platform: connectorComments.platform,
  workExternalId: connectorComments.workExternalId,
  workTitle: connectorComments.workTitle,
  commentId: connectorComments.commentId,
  authorName: connectorComments.authorName,
  content: connectorComments.content,
  likeCount: connectorComments.likeCount,
  replyCount: connectorComments.replyCount,
  commentedAt: connectorComments.commentedAt,
  contentProjectId: connectorComments.contentProjectId,
  projectTitle: contentProjects.title,
  batchId: connectorComments.batchId,
  rawJson: connectorComments.rawJson,
  syncedAt: connectorComments.syncedAt,
};

export function listComments(
  db: Database,
  filter: {
    platform?: string;
    workExternalId?: string;
    contentProjectId?: string;
    keyword?: string;
    limit?: number;
  } = {},
): CommentRecord[] {
  const conditions: SQL[] = [];
  if (filter.platform) {
    conditions.push(eq(connectorComments.platform, filter.platform));
  }
  if (filter.workExternalId) {
    conditions.push(eq(connectorComments.workExternalId, filter.workExternalId));
  }
  if (filter.contentProjectId) {
    conditions.push(eq(connectorComments.contentProjectId, filter.contentProjectId));
  }
  const keyword = filter.keyword?.trim();
  if (keyword) {
    const pattern = `%${keyword.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    conditions.push(
      or(
        sql`${connectorComments.content} LIKE ${pattern} ESCAPE '\\'`,
        sql`${connectorComments.authorName} LIKE ${pattern} ESCAPE '\\'`,
        sql`${connectorComments.workTitle} LIKE ${pattern} ESCAPE '\\'`,
      )!,
    );
  }
  const limit = Math.min(Math.max(filter.limit ?? 200, 1), 5000);
  const base = db
    .select(commentColumns)
    .from(connectorComments)
    .leftJoin(contentProjects, eq(contentProjects.id, connectorComments.contentProjectId));
  const query =
    conditions.length > 0 ? base.where(and(...conditions)) : base;
  return query
    .orderBy(desc(connectorComments.syncedAt), desc(connectorComments.id))
    .limit(limit)
    .all();
}

const batchColumns = {
  id: connectorCommentBatches.id,
  platform: connectorCommentBatches.platform,
  adapterVersion: connectorCommentBatches.adapterVersion,
  status: connectorCommentBatches.status,
  trigger: connectorCommentBatches.trigger,
  startedAt: connectorCommentBatches.startedAt,
  finishedAt: connectorCommentBatches.finishedAt,
  commentCount: connectorCommentBatches.commentCount,
  errorKind: connectorCommentBatches.errorKind,
  errorMessage: connectorCommentBatches.errorMessage,
};

export function listCommentBatches(db: Database, limit = 20): CommentSyncBatch[] {
  return db
    .select(batchColumns)
    .from(connectorCommentBatches)
    .orderBy(desc(connectorCommentBatches.startedAt), desc(connectorCommentBatches.createdAt))
    .limit(limit)
    .all();
}

export function getCommentSyncOverview(db: Database): {
  latestByPlatform: Partial<Record<string, CommentSyncBatch>>;
} {
  const batches = listCommentBatches(db, 200);
  const latestByPlatform: Partial<Record<string, CommentSyncBatch>> = {};
  for (const batch of batches) {
    if (!latestByPlatform[batch.platform]) {
      latestByPlatform[batch.platform] = batch;
    }
  }
  return { latestByPlatform };
}

export function deleteComment(db: Database, id: string): void {
  const existing = db
    .select({ id: connectorComments.id })
    .from(connectorComments)
    .where(eq(connectorComments.id, id))
    .get();
  if (!existing) {
    throw new CommentsError("not_found", "评论不存在或已被删除。");
  }
  db.delete(connectorComments).where(eq(connectorComments.id, id)).run();
}

export function clearComments(db: Database): void {
  db.transaction((tx) => {
    tx.delete(connectorComments).run();
    tx.delete(commentInsights).run();
  });
}

export function insertCommentInsightSnapshot(
  db: Database,
  input: {
    id: string;
    algorithmVersion: string;
    commentCount: number;
    platforms: PlatformId[];
    latestSyncedAt: Date | null;
    insights: StoredCommentInsight["insights"];
    generatedAt: Date;
  },
): void {
  db.insert(commentInsights)
    .values({
      id: input.id,
      algorithmVersion: input.algorithmVersion,
      commentCount: input.commentCount,
      platformsJson: input.platforms,
      latestSyncedAt: input.latestSyncedAt,
      insightsJson: input.insights,
      generatedAt: input.generatedAt,
    })
    .run();
}

export function getLatestCommentInsights(db: Database): StoredCommentInsight | null {
  const row = db
    .select()
    .from(commentInsights)
    .orderBy(desc(commentInsights.generatedAt), desc(commentInsights.id))
    .limit(1)
    .get();
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    algorithmVersion: row.algorithmVersion,
    commentCount: row.commentCount,
    platforms: row.platformsJson as PlatformId[],
    latestSyncedAt: row.latestSyncedAt,
    insights: row.insightsJson,
    generatedAt: row.generatedAt,
  };
}
