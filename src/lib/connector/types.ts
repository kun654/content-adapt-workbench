import type { PlatformId } from "@/lib/content/platforms";
import type { TrafficSource } from "@/lib/traffic/types";

export type { TrafficSource } from "@/lib/traffic/types";

// CSV 兜底导入复用 connector_sync_batches 记录批次（traffic_records.batch_id 外键需要），
// 用固定的 adapterVersion 与连接器同步批次区分，连接器查询会排除这些行。
export const CSV_IMPORT_BATCH_ADAPTER_VERSION = "csv-import";

export const CONNECTOR_BATCH_STATUSES = [
  "running",
  "succeeded",
  "failed",
  "login_required",
] as const;
export type ConnectorBatchStatus = (typeof CONNECTOR_BATCH_STATUSES)[number];

export const CONNECTOR_BATCH_TRIGGERS = ["manual", "scheduled"] as const;
export type ConnectorBatchTrigger = (typeof CONNECTOR_BATCH_TRIGGERS)[number];

export const CONNECTOR_ERROR_KINDS = [
  "login_required",
  "captcha_or_risk",
  "selector_missing",
  "network",
  "parse_error",
] as const;
export type ConnectorErrorKind = (typeof CONNECTOR_ERROR_KINDS)[number];

export const TRAFFIC_SOURCE_LABELS: Record<TrafficSource, string> = {
  connector: "连接器",
  csv: "CSV",
  demo: "演示数据",
};

export type ConnectionState =
  | "connector_offline"
  | "disconnected"
  | "connected"
  | "login_required";

export const CONNECTION_STATE_LABELS: Record<ConnectionState, string> = {
  connector_offline: "尚未连接平台",
  disconnected: "未连接",
  connected: "已连接",
  login_required: "需重新登录",
};

export const CONNECTOR_BATCH_STATUS_LABELS: Record<ConnectorBatchStatus, string> = {
  running: "同步中",
  succeeded: "成功",
  failed: "失败",
  login_required: "需重新登录",
};

export const CONNECTOR_BATCH_TRIGGER_LABELS: Record<ConnectorBatchTrigger, string> = {
  manual: "手动",
  scheduled: "定时",
};

export const CONNECTOR_ERROR_KIND_LABELS: Record<ConnectorErrorKind, string> = {
  login_required: "登录过期",
  captcha_or_risk: "验证码/风控",
  selector_missing: "页面改版/选择器缺失",
  network: "网络失败",
  parse_error: "解析失败",
};

export const CONNECTOR_PAIRING_TTL_MS = 10 * 60 * 1000;

export class ConnectorAuthError extends Error {}
export class ConnectorValidationError extends Error {
  readonly issues?: string[];
  constructor(message: string, issues?: string[]) {
    super(message);
    this.issues = issues;
  }
}
export class ConnectorNotFoundError extends Error {}

export type ConnectorAdapterStatus = {
  platform: PlatformId;
  displayName: string;
  adapterVersion: string;
  verifiedAt: string | null;
};

export type ConnectorStatusResponse = {
  running: boolean;
  riskAccepted: boolean;
  paired: boolean;
  tokenId: string | null;
  browserOpen: boolean;
  adapters: ConnectorAdapterStatus[];
  configErrors?: Partial<Record<PlatformId, string>>;
  disabledPlatforms: PlatformId[];
  scheduler: {
    enabled: boolean;
    stoppedForLogin: boolean;
  };
};

export type ConnectorTokenView = {
  id: string;
  fingerprint: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
};

export type ConnectorPairingCode = {
  code: string;
  expiresAt: Date;
};

export type ConnectorSyncBatch = {
  id: string;
  platform: string;
  adapterVersion: string;
  status: ConnectorBatchStatus;
  trigger: ConnectorBatchTrigger;
  startedAt: Date;
  finishedAt: Date | null;
  recordCount: number;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
};

export type TrafficRecord = {
  id: string;
  recordKey: string;
  statDate: string;
  platform: string;
  contentProjectId: string | null;
  projectTitle?: string | null;
  externalId: string | null;
  title: string;
  link: string | null;
  publishedAt: Date | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number | null;
  followerDelta: number | null;
  source: TrafficSource;
  batchId: string | null;
  rawJson: Record<string, unknown> | null;
  syncedAt: Date;
};

export type TrafficRecordInput = {
  statDate: string;
  externalId: string | null;
  title: string;
  link: string | null;
  publishedAt: string | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number | null;
  followerDelta: number | null;
  raw: Record<string, unknown> | null;
};

export type ConnectorBatchPayload = {
  batchId: string;
  platform: PlatformId;
  adapterVersion: string;
  trigger: ConnectorBatchTrigger;
  status: "succeeded" | "failed" | "login_required";
  startedAt: string;
  finishedAt: string;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  records: TrafficRecordInput[];
};

export type IngestBatchResponse = {
  batchId: string;
  status: ConnectorBatchStatus;
  recordCount: number;
  duplicate: boolean;
};

export type ConnectorSyncOutcome = {
  ok: boolean;
  platform: PlatformId;
  batchId: string;
  adapterVersion: string;
  status: ConnectorBatchStatus;
  recordCount: number;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  message: string;
};

export type ConnectorCommentSyncOutcome = {
  ok: boolean;
  platform: PlatformId;
  batchId: string;
  adapterVersion: string;
  status: ConnectorBatchStatus;
  commentCount: number;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  message: string;
};

// 连接器 /status 返回的适配器摘要，供设置页卡片展示版本与验证日期。
export function deriveConnectionState(input: {
  connectorReachable: boolean;
  riskAccepted: boolean;
  paired: boolean;
  latestBatchStatus?: ConnectorBatchStatus | null;
}): ConnectionState {
  if (!input.connectorReachable) {
    return "connector_offline";
  }
  if (!input.riskAccepted || !input.paired) {
    return "disconnected";
  }
  if (input.latestBatchStatus === "login_required") {
    return "login_required";
  }
  return "connected";
}

export const PREFILL_FIELD_STATUSES = ["filled", "skipped", "failed"] as const;
export type PrefillFieldStatusValue = (typeof PREFILL_FIELD_STATUSES)[number];

export const PREFILL_FIELD_STATUS_LABELS: Record<PrefillFieldStatusValue, string> = {
  filled: "已填",
  skipped: "跳过",
  failed: "失败",
};

export type PrefillFieldResult = {
  key: string;
  label: string;
  status: PrefillFieldStatusValue;
  reason?: string;
};

export type ConnectorPrefillRequest = {
  platform: PlatformId;
  projectId: string;
  fields: {
    title: string;
    body: string;
    tags: string[];
    intro: string;
    coverText: string;
  };
  assets: { filename: string; mimeType: string; storagePath: string }[];
};

export type ConnectorPrefillResult = {
  ok: boolean;
  platform: PlatformId;
  adapterVersion: string;
  verifiedAt: string | null;
  fields: PrefillFieldResult[];
  manualFields: string[];
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  message: string;
  fallbackToAssistA: boolean;
};

export type ConnectorReceiptDetectionRequest = {
  projectId: string;
  platform: PlatformId;
  title: string;
  link: string | null;
  windowStart: string;
  windowEnd: string;
};

export const RECEIPT_DETECTION_STATUSES = [
  "matched",
  "not_found",
  "ambiguous",
  "failed",
] as const;
export type ReceiptDetectionStatus = (typeof RECEIPT_DETECTION_STATUSES)[number];

export type ConnectorReceiptDetectionOutcome = {
  ok: boolean;
  platform: PlatformId;
  status: ReceiptDetectionStatus;
  message: string;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  adapterVersion: string;
  verifiedAt: string | null;
  candidateCount: number;
  receipt: {
    projectId: string;
    platform: string;
    status: string;
    publishedAt: string | null;
    link: string | null;
    source: string;
  } | null;
};
