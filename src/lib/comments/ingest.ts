import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  connectorCommentBatches,
  connectorComments,
  publishReceipts,
} from "@/lib/db/schema";
import { matchContentProjectId } from "@/lib/connector/ingest";
import { ConnectorValidationError } from "@/lib/connector/types";
import { generateAndSaveCommentInsights } from "./insights";
import type { CommentBatchPayload, IngestCommentsResponse } from "./types";
import { parseCommentBatchPayload } from "./validation";

export async function ingestConnectorComments(
  input: unknown,
): Promise<IngestCommentsResponse> {
  let data: CommentBatchPayload;
  try {
    data = parseCommentBatchPayload(input);
  } catch (error) {
    throw new ConnectorValidationError(
      error instanceof Error ? error.message : "评论同步批次数据格式不正确",
    );
  }

  const startedAt = new Date(data.startedAt);
  const finishedAt = new Date(data.finishedAt);
  const db = await getDb();

  const result = db.transaction((tx) => {
    const existing = tx
      .select({
        id: connectorCommentBatches.id,
        status: connectorCommentBatches.status,
        commentCount: connectorCommentBatches.commentCount,
      })
      .from(connectorCommentBatches)
      .where(eq(connectorCommentBatches.id, data.batchId))
      .get();
    if (existing) {
      return {
        batchId: existing.id,
        status: existing.status,
        commentCount: existing.commentCount,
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

    tx.insert(connectorCommentBatches)
      .values({
        id: data.batchId,
        platform: data.platform,
        adapterVersion: data.adapterVersion,
        status: data.status,
        trigger: data.trigger,
        startedAt,
        finishedAt,
        commentCount: 0,
        errorKind: data.errorKind,
        errorMessage: data.errorMessage,
      })
      .run();

    let writtenCount = 0;
    if (data.status === "succeeded" && data.comments.length > 0) {
      const uniqueByKey = new Map<
        string,
        {
          comment: CommentBatchPayload["comments"][number];
          contentProjectId: string | null;
        }
      >();
      for (const comment of data.comments) {
        const contentProjectId = matchContentProjectId(
          { externalId: comment.workExternalId, link: null },
          receipts,
        );
        const commentKey = `${data.platform}:${comment.commentId}`;
        uniqueByKey.set(commentKey, { comment, contentProjectId });
      }

      const syncedAt = finishedAt;
      for (const [commentKey, { comment, contentProjectId }] of uniqueByKey) {
        const commentedAt = comment.commentedAt ? new Date(comment.commentedAt) : null;
        tx.insert(connectorComments)
          .values({
            id: randomUUID(),
            commentKey,
            platform: data.platform,
            workExternalId: comment.workExternalId,
            workTitle: comment.workTitle,
            commentId: comment.commentId,
            authorName: comment.authorName,
            content: comment.content,
            likeCount: comment.likeCount,
            replyCount: comment.replyCount,
            commentedAt,
            contentProjectId,
            batchId: data.batchId,
            rawJson: comment.raw,
            syncedAt,
          })
          .onConflictDoUpdate({
            target: connectorComments.commentKey,
            set: {
              platform: data.platform,
              workExternalId: comment.workExternalId,
              workTitle: comment.workTitle,
              commentId: comment.commentId,
              authorName: comment.authorName,
              content: comment.content,
              likeCount: comment.likeCount,
              replyCount: comment.replyCount,
              commentedAt,
              contentProjectId,
              batchId: data.batchId,
              rawJson: comment.raw,
              syncedAt,
            },
          })
          .run();
      }
      writtenCount = uniqueByKey.size;
      tx.update(connectorCommentBatches)
        .set({ commentCount: writtenCount })
        .where(eq(connectorCommentBatches.id, data.batchId))
        .run();
    }

    return {
      batchId: data.batchId,
      status: data.status,
      commentCount: writtenCount,
      duplicate: false,
    };
  });

  if (result.status === "succeeded" && !result.duplicate) {
    generateAndSaveCommentInsights(db, finishedAt);
  }
  return result;
}
