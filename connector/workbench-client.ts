import {
  normalizeSyncSchedule,
  type SyncScheduleSettings,
} from "./sync-schedule.ts";
import type {
  ConnectorBatchPayload,
  ConnectorCommentBatchPayload,
  ConnectorReceiptPayload,
  ConnectorReceiptResponse,
  IngestBatchResponse,
  IngestCommentsResponse,
} from "./contract.ts";

export class WorkbenchClientError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "WorkbenchClientError";
    this.status = status;
  }
}

export function getWorkbenchUrl(): string {
  const value = process.env.WORKBENCH_URL?.trim() || "http://127.0.0.1:3000";
  return value.replace(/\/+$/, "");
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const data: unknown = await response.json();
    return typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function errorMessageFrom(data: Record<string, unknown> | null, fallback: string): string {
  if (!data) {
    return fallback;
  }
  if (typeof data.error === "string" && data.error.trim()) {
    return data.error;
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message;
  }
  return fallback;
}

async function postJson(
  pathname: string,
  body: unknown,
  options: { token?: string; timeoutMs: number },
): Promise<Record<string, unknown>> {
  const url = `${getWorkbenchUrl()}${pathname}`;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (options.token) {
    headers.authorization = `Bearer ${options.token}`;
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "";
    throw new WorkbenchClientError(
      `无法连接工作台（${getWorkbenchUrl()}），请确认工作台已启动且 WORKBENCH_URL 配置正确${detail ? `：${detail}` : ""}`,
    );
  }
  const data = await readJsonResponse(response);
  if (!response.ok) {
    const fallback =
      response.status === 401
        ? "连接器令牌无效或已撤销，请重新配对。"
        : `工作台返回错误（HTTP ${response.status}）。`;
    throw new WorkbenchClientError(errorMessageFrom(data, fallback), response.status);
  }
  if (!data) {
    throw new WorkbenchClientError("工作台返回了无法解析的响应。", response.status);
  }
  return data;
}

export async function fetchSyncSchedule(token: string): Promise<SyncScheduleSettings> {
  const url = `${getWorkbenchUrl()}/api/connector/schedule`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "";
    throw new WorkbenchClientError(
      `无法连接工作台（${getWorkbenchUrl()}），请确认工作台已启动且 WORKBENCH_URL 配置正确${detail ? `：${detail}` : ""}`,
    );
  }
  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw new WorkbenchClientError(
      errorMessageFrom(data, `工作台返回错误（HTTP ${response.status}）。`),
      response.status,
    );
  }
  return normalizeSyncSchedule(data);
}

export async function pairWithWorkbench(
  code: string,
): Promise<{ token: string; tokenId: string }> {
  const data = await postJson("/api/connector/pair", { code }, { timeoutMs: 15_000 });
  const token = typeof data.token === "string" ? data.token : "";
  const tokenId = typeof data.tokenId === "string" ? data.tokenId : "";
  if (!token || !tokenId) {
    throw new WorkbenchClientError("工作台返回的配对结果缺少令牌信息。");
  }
  return { token, tokenId };
}

export async function ingestBatchToWorkbench(
  token: string,
  payload: ConnectorBatchPayload,
): Promise<IngestBatchResponse> {
  const data = await postJson("/api/connector/ingest", payload, {
    token,
    timeoutMs: 60_000,
  });
  const batchId = typeof data.batchId === "string" ? data.batchId : payload.batchId;
  const status = data.status;
  if (
    status !== "running" &&
    status !== "succeeded" &&
    status !== "failed" &&
    status !== "login_required"
  ) {
    throw new WorkbenchClientError("工作台返回的批次状态无效。");
  }
  return {
    batchId,
    status,
    recordCount: typeof data.recordCount === "number" ? data.recordCount : 0,
    duplicate: data.duplicate === true,
  };
}

export async function ingestCommentsToWorkbench(
  token: string,
  payload: ConnectorCommentBatchPayload,
): Promise<IngestCommentsResponse> {
  const data = await postJson("/api/connector/comments", payload, {
    token,
    timeoutMs: 60_000,
  });
  const batchId = typeof data.batchId === "string" ? data.batchId : payload.batchId;
  const status = data.status;
  if (
    status !== "running" &&
    status !== "succeeded" &&
    status !== "failed" &&
    status !== "login_required"
  ) {
    throw new WorkbenchClientError("工作台返回的评论批次状态无效。");
  }
  return {
    batchId,
    status,
    commentCount: typeof data.commentCount === "number" ? data.commentCount : 0,
    duplicate: data.duplicate === true,
  };
}

export async function submitReceiptToWorkbench(
  token: string,
  payload: ConnectorReceiptPayload,
): Promise<ConnectorReceiptResponse> {
  const data = await postJson("/api/connector/receipt", payload, {
    token,
    timeoutMs: 30_000,
  });
  const receipt = data.receipt;
  if (typeof receipt !== "object" || receipt === null) {
    throw new WorkbenchClientError("工作台返回的回执结果格式不正确。");
  }
  const record = receipt as Record<string, unknown>;
  return {
    receipt: {
      projectId: typeof record.projectId === "string" ? record.projectId : payload.projectId,
      platform: typeof record.platform === "string" ? record.platform : payload.platform,
      status: typeof record.status === "string" ? record.status : "published",
      publishedAt: typeof record.publishedAt === "string" ? record.publishedAt : null,
      link: typeof record.link === "string" ? record.link : null,
      source: typeof record.source === "string" ? record.source : "connector",
    },
  };
}
