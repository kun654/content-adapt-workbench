import type {
  ConnectorErrorKind,
  ConnectorPlatformId,
  NormalizedComment,
  PrefillFields,
  PrefillFieldStatus,
  PrefillResult,
} from "./adapters/common/types.ts";

export type ConnectorBatchTrigger = "manual" | "scheduled";

export type ConnectorRecordPayload = {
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
  platform: ConnectorPlatformId;
  adapterVersion: string;
  trigger: ConnectorBatchTrigger;
  status: "succeeded" | "failed" | "login_required";
  startedAt: string;
  finishedAt: string;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  records: ConnectorRecordPayload[];
};

export type IngestBatchResponse = {
  batchId: string;
  status: "running" | "succeeded" | "failed" | "login_required";
  recordCount: number;
  duplicate: boolean;
};

export type ConnectorSyncOutcome = {
  ok: boolean;
  platform: ConnectorPlatformId;
  batchId: string;
  adapterVersion: string;
  status: "running" | "succeeded" | "failed" | "login_required";
  recordCount: number;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  message: string;
};

export type ConnectorAdapterStatus = {
  platform: ConnectorPlatformId;
  displayName: string;
  adapterVersion: string;
  verifiedAt: string | null;
};

export type ConnectorStatusPayload = {
  running: true;
  riskAccepted: boolean;
  paired: boolean;
  tokenId: string | null;
  browserOpen: boolean;
  adapters: ConnectorAdapterStatus[];
  configErrors?: Partial<Record<ConnectorPlatformId, string>>;
  disabledPlatforms: ConnectorPlatformId[];
  scheduler: {
    enabled: boolean;
    stoppedForLogin: boolean;
  };
};

export const ERROR_KIND_LABELS: Record<ConnectorErrorKind, string> = {
  login_required: "登录过期",
  captcha_or_risk: "验证码/风控",
  selector_missing: "页面改版/选择器缺失",
  network: "网络失败",
  parse_error: "解析失败",
};

export type ConnectorPrefillPayload = {
  platform: ConnectorPlatformId;
  projectId: string;
  fields: PrefillFields;
  assets: { filename: string; mimeType: string; storagePath: string }[];
};

export type ConnectorPrefillOutcome = PrefillResult;

export type ConnectorReceiptRequest = {
  projectId: string;
  platform: ConnectorPlatformId;
  title: string;
  link: string | null;
  windowStart: string;
  windowEnd: string;
};

export type ConnectorReceiptPayload = {
  projectId: string;
  platform: ConnectorPlatformId;
  status: "published";
  publishedAt: string | null;
  link: string | null;
  source: "connector";
};

export type ConnectorReceiptOutcome = {
  ok: boolean;
  platform: ConnectorPlatformId;
  status: "matched" | "not_found" | "ambiguous" | "failed";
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

export type ConnectorReceiptResponse = {
  receipt: {
    projectId: string;
    platform: string;
    status: string;
    publishedAt: string | null;
    link: string | null;
    source: string;
  };
};

export type PrefillFieldStatusPayload = PrefillFieldStatus;

export type ConnectorCommentPayload = NormalizedComment;

export type ConnectorCommentBatchPayload = {
  batchId: string;
  platform: ConnectorPlatformId;
  adapterVersion: string;
  trigger: ConnectorBatchTrigger;
  status: "succeeded" | "failed" | "login_required";
  startedAt: string;
  finishedAt: string;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  comments: ConnectorCommentPayload[];
};

export type IngestCommentsResponse = {
  batchId: string;
  status: "running" | "succeeded" | "failed" | "login_required";
  commentCount: number;
  duplicate: boolean;
};

export type ConnectorCommentSyncOutcome = {
  ok: boolean;
  platform: ConnectorPlatformId;
  batchId: string;
  adapterVersion: string;
  status: "running" | "succeeded" | "failed" | "login_required";
  commentCount: number;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  message: string;
};
