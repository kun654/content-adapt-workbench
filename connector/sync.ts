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
  type ConnectorBatchPayload,
  type ConnectorBatchTrigger,
  type ConnectorRecordPayload,
  type ConnectorSyncOutcome,
  type IngestBatchResponse,
} from "./contract.ts";

export type RunPlatformSyncInput = {
  adapter: PlatformAdapter;
  getPage: () => Promise<Page>;
  trigger: ConnectorBatchTrigger;
  now?: () => Date;
  ingest: (payload: ConnectorBatchPayload) => Promise<IngestBatchResponse>;
  makeBatchId?: () => string;
};

export type RunPlatformSyncResult = {
  outcome: ConnectorSyncOutcome;
  payload: ConnectorBatchPayload;
};

function statusForErrorKind(
  kind: ConnectorErrorKind,
): "failed" | "login_required" {
  return kind === "login_required" ? "login_required" : "failed";
}

export async function runPlatformSync(
  input: RunPlatformSyncInput,
): Promise<RunPlatformSyncResult> {
  const { adapter, trigger, ingest } = input;
  const clock = input.now ?? (() => new Date());
  const startedAt = clock();
  const batchId = (input.makeBatchId ?? randomUUID)();
  const adapterVersion = adapter.config.adapterVersion;

  let status: ConnectorBatchPayload["status"] = "failed";
  let errorKind: ConnectorErrorKind | null = null;
  let errorMessage: string | null = null;
  let records: ConnectorRecordPayload[] = [];

  try {
    const page = await input.getPage();
    const login = await adapter.checkLogin(page);
    if (login.status === "logged_in") {
      const result = await adapter.fetchOwnMetrics(page, { now: clock() });
      if (result.records.length === 0 && !result.emptyConfirmed) {
        throw new ConnectorError(
          "parse_error",
          "无法确认账号作品列表为空，已停止该平台同步并保留上次成功同步的数据。",
        );
      }
      status = "succeeded";
      records = result.records.map((record) => ({
        statDate: record.statDate,
        externalId: record.externalId,
        title: record.title,
        link: record.link,
        publishedAt: record.publishedAt,
        views: record.views,
        likes: record.likes,
        comments: record.comments,
        shares: record.shares,
        favorites: record.favorites,
        followerDelta: record.followerDelta,
        raw: record.raw,
      }));
    } else if (login.status === "selector_missing") {
      errorKind = "selector_missing";
      errorMessage =
        login.message || "未能识别平台登录状态，页面可能已改版，已停止该平台同步。";
    } else {
      errorKind = login.status;
      status = login.status === "login_required" ? "login_required" : "failed";
      errorMessage =
        login.message ||
        (login.status === "login_required"
          ? "平台登录已过期，请重新登录后重试。"
          : "检测到验证码或风控提示，已停止该平台同步。");
    }
  } catch (error) {
    const connectorError = toConnectorError(error);
    errorKind = connectorError.kind;
    status = statusForErrorKind(connectorError.kind);
    errorMessage = connectorError.message;
  }

  if (status !== "succeeded") {
    records = [];
  }

  const finishedAt = clock();
  const payload: ConnectorBatchPayload = {
    batchId,
    platform: adapter.platform,
    adapterVersion,
    trigger,
    status,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    errorKind,
    errorMessage,
    records,
  };

  const kindLabel = errorKind ? ERROR_KIND_LABELS[errorKind] : "";

  try {
    const response = await ingest(payload);
    const ok = status === "succeeded";
    let message: string;
    if (status === "succeeded") {
      message =
        records.length === 0
          ? "同步完成：已确认账号暂无作品，未写入新记录。"
          : `同步完成：写入 ${response.recordCount} 条流量记录。`;
    } else if (status === "login_required") {
      message = `需重新登录（${kindLabel}）：${errorMessage ?? "登录已过期"}`;
    } else {
      message = `同步失败（${kindLabel}）：${errorMessage ?? "未知错误"}`;
    }
    return {
      payload,
      outcome: {
        ok,
        platform: adapter.platform,
        batchId,
        adapterVersion,
        status,
        recordCount: response.recordCount,
        errorKind,
        errorMessage,
        message,
      },
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const ingestErrorKind: ConnectorErrorKind = errorKind ?? "network";
    const ingestErrorMessage = `同步结果回传工作台失败：${detail}`;
    return {
      payload,
      outcome: {
        ok: false,
        platform: adapter.platform,
        batchId,
        adapterVersion,
        status: "failed",
        recordCount: 0,
        errorKind: ingestErrorKind,
        errorMessage: ingestErrorMessage,
        message: `同步结果回传工作台失败：${detail}`,
      },
    };
  }
}
