import { randomUUID } from "node:crypto";
import type { Page } from "playwright";
import {
  ConnectorError,
  toConnectorError,
} from "./adapters/common/errors.ts";
import type {
  ConnectorErrorKind,
  PlatformAdapter,
} from "./adapters/common/types.ts";
import {
  ERROR_KIND_LABELS,
  type ConnectorBatchTrigger,
  type ConnectorCommentBatchPayload,
  type ConnectorCommentPayload,
  type ConnectorCommentSyncOutcome,
  type IngestCommentsResponse,
} from "./contract.ts";

export type RunPlatformCommentsSyncInput = {
  adapter: PlatformAdapter;
  getPage: () => Promise<Page>;
  trigger: ConnectorBatchTrigger;
  now?: () => Date;
  ingest: (payload: ConnectorCommentBatchPayload) => Promise<IngestCommentsResponse>;
  makeBatchId?: () => string;
};

export type RunPlatformCommentsSyncResult = {
  outcome: ConnectorCommentSyncOutcome;
  payload: ConnectorCommentBatchPayload;
};

function statusForErrorKind(
  kind: ConnectorErrorKind,
): "failed" | "login_required" {
  return kind === "login_required" ? "login_required" : "failed";
}

export async function runPlatformCommentsSync(
  input: RunPlatformCommentsSyncInput,
): Promise<RunPlatformCommentsSyncResult> {
  const { adapter, trigger, ingest } = input;
  const clock = input.now ?? (() => new Date());
  const startedAt = clock();
  const batchId = (input.makeBatchId ?? randomUUID)();
  const adapterVersion = adapter.config.adapterVersion;

  let status: ConnectorCommentBatchPayload["status"] = "failed";
  let errorKind: ConnectorErrorKind | null = null;
  let errorMessage: string | null = null;
  let comments: ConnectorCommentPayload[] = [];

  try {
    const page = await input.getPage();
    const result = await adapter.fetchOwnComments(page, { now: clock() });
    if (result.comments.length === 0 && !result.emptyConfirmed) {
      throw new ConnectorError(
        "parse_error",
        "无法确认账号评论列表为空，已停止该平台评论同步并保留上次成功同步的数据。",
      );
    }
    status = "succeeded";
    comments = result.comments.map((comment) => ({
      commentId: comment.commentId,
      workExternalId: comment.workExternalId,
      workTitle: comment.workTitle,
      authorName: comment.authorName,
      content: comment.content,
      likeCount: comment.likeCount,
      replyCount: comment.replyCount,
      commentedAt: comment.commentedAt,
      raw: comment.raw,
    }));
  } catch (error) {
    const connectorError = toConnectorError(error);
    errorKind = connectorError.kind;
    status = statusForErrorKind(connectorError.kind);
    errorMessage = connectorError.message;
  }

  if (status !== "succeeded") {
    comments = [];
  }

  const finishedAt = clock();
  const payload: ConnectorCommentBatchPayload = {
    batchId,
    platform: adapter.platform,
    adapterVersion,
    trigger,
    status,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    errorKind,
    errorMessage,
    comments,
  };

  const kindLabel = errorKind ? ERROR_KIND_LABELS[errorKind] : "";

  try {
    const response = await ingest(payload);
    const ok = status === "succeeded";
    let message: string;
    if (status === "succeeded") {
      message =
        comments.length === 0
          ? "评论同步完成：已确认账号暂无评论，未写入新记录。"
          : `评论同步完成：写入 ${response.commentCount} 条评论。`;
    } else if (status === "login_required") {
      message = `需重新登录（${kindLabel}）：${errorMessage ?? "登录已过期"}`;
    } else {
      message = `评论同步失败（${kindLabel}）：${errorMessage ?? "未知错误"}`;
    }
    return {
      payload,
      outcome: {
        ok,
        platform: adapter.platform,
        batchId,
        adapterVersion,
        status,
        commentCount: response.commentCount,
        errorKind,
        errorMessage,
        message,
      },
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const ingestErrorKind: ConnectorErrorKind = errorKind ?? "network";
    const ingestErrorMessage = `评论同步结果回传工作台失败：${detail}`;
    return {
      payload,
      outcome: {
        ok: false,
        platform: adapter.platform,
        batchId,
        adapterVersion,
        status: "failed",
        commentCount: 0,
        errorKind: ingestErrorKind,
        errorMessage: ingestErrorMessage,
        message: `评论同步结果回传工作台失败：${detail}`,
      },
    };
  }
}
