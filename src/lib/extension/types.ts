import type { PlatformId } from "@/lib/content/platforms";

export const PUBLISH_JOB_STATUSES = [
  "queued",
  "running",
  "filled",
  "needs_user",
  "published",
  "submission_unknown",
  "failed",
  "cancelled",
] as const;
export type PublishJobStatus = (typeof PUBLISH_JOB_STATUSES)[number];

export const PUBLISH_JOB_MODES = ["fill", "publish"] as const;
export type PublishJobMode = (typeof PUBLISH_JOB_MODES)[number];

export const PUBLISH_JOB_SOURCES = ["manual", "schedule", "retry"] as const;
export type PublishJobSource = (typeof PUBLISH_JOB_SOURCES)[number];

export const PUBLISH_JOB_MEDIA_KINDS = ["image", "video"] as const;
export type PublishJobMediaKind = (typeof PUBLISH_JOB_MEDIA_KINDS)[number];

export const PUBLISH_JOB_ERROR_KINDS = [
  "login_required",
  "risk_control",
  "selector_missing",
  "upload_failed",
  "publish_button_missing",
  "submit_unconfirmed",
  "unsupported_media",
  "extension_error",
  "timeout",
  "content_invalid",
] as const;
export type PublishJobErrorKind = (typeof PUBLISH_JOB_ERROR_KINDS)[number];

export const PUBLISH_JOB_RESULT_STATUSES = [
  "published",
  "filled",
  "needs_user",
  "submission_unknown",
  "failed",
] as const;
export type PublishJobResultStatus = (typeof PUBLISH_JOB_RESULT_STATUSES)[number];

export const PUBLISH_JOB_BLOCKING_STATUSES: readonly PublishJobStatus[] = [
  "queued",
  "running",
  "filled",
  "needs_user",
  "submission_unknown",
];

export const PUBLISH_JOB_STATUS_LABELS: Record<PublishJobStatus, string> = {
  queued: "排队中",
  running: "执行中",
  filled: "已填好，待确认",
  needs_user: "需人工处理",
  published: "已发布",
  submission_unknown: "结果不确定",
  failed: "失败",
  cancelled: "已取消",
};

export const PUBLISH_JOB_ERROR_LABELS: Record<PublishJobErrorKind, string> = {
  login_required: "平台未登录",
  risk_control: "平台风控/验证",
  selector_missing: "页面结构不匹配",
  upload_failed: "素材上传失败",
  publish_button_missing: "找不到发布按钮",
  submit_unconfirmed: "提交结果未确认",
  unsupported_media: "素材类型不支持",
  extension_error: "扩展异常",
  timeout: "执行超时",
  content_invalid: "内容校验未通过",
};

export type ExtensionPlatformCapability = {
  platform: PlatformId;
  displayName: string;
  mediaKinds: readonly PublishJobMediaKind[];
  autoPublish: boolean;
  uploadsMedia: boolean;
  note: string;
  verifiedAt: string | null;
};

// 与 extension/adapters.js 中的平台能力保持一致；真实页面流程未经实测，verifiedAt 为 null。
export const EXTENSION_PLATFORM_CAPABILITIES: Record<
  PlatformId,
  ExtensionPlatformCapability
> = {
  xiaohongshu: {
    platform: "xiaohongshu",
    displayName: "小红书",
    mediaKinds: ["image", "video"],
    autoPublish: true,
    uploadsMedia: true,
    note: "支持图文与视频；自动发布前请确认页面无额外必填项",
    verifiedAt: null,
  },
  douyin: {
    platform: "douyin",
    displayName: "抖音",
    mediaKinds: ["image", "video"],
    autoPublish: true,
    uploadsMedia: true,
    note: "支持图文与视频；自动发布前请确认页面无额外必填项",
    verifiedAt: null,
  },
  shipinhao: {
    platform: "shipinhao",
    displayName: "视频号",
    mediaKinds: ["video"],
    autoPublish: true,
    uploadsMedia: true,
    note: "仅支持视频素材",
    verifiedAt: null,
  },
  wechat: {
    platform: "wechat",
    displayName: "公众号",
    mediaKinds: ["image"],
    autoPublish: false,
    uploadsMedia: false,
    note: "仅填写标题与正文，图片、封面与管理员扫码确认由用户手动完成",
    verifiedAt: null,
  },
};

export function isPublishJobStatus(value: string): value is PublishJobStatus {
  return (PUBLISH_JOB_STATUSES as readonly string[]).includes(value);
}

export function isPublishJobMode(value: string): value is PublishJobMode {
  return (PUBLISH_JOB_MODES as readonly string[]).includes(value);
}

export function isPublishJobResultStatus(value: string): value is PublishJobResultStatus {
  return (PUBLISH_JOB_RESULT_STATUSES as readonly string[]).includes(value);
}

export function isPublishJobErrorKind(value: string): value is PublishJobErrorKind {
  return (PUBLISH_JOB_ERROR_KINDS as readonly string[]).includes(value);
}

export function isPublishJobBlockingStatus(status: PublishJobStatus): boolean {
  return PUBLISH_JOB_BLOCKING_STATUSES.includes(status);
}

export type PublishJobView = {
  id: string;
  projectId: string;
  platform: string;
  mediaKind: PublishJobMediaKind;
  mode: PublishJobMode;
  source: PublishJobSource;
  calendarEntryId: string | null;
  status: PublishJobStatus;
  errorKind: PublishJobErrorKind | null;
  errorMessage: string | null;
  resultUrl: string | null;
  externalId: string | null;
  steps: string[];
  deviceId: string | null;
  createdAt: Date;
  updatedAt: Date;
  startedAt: Date | null;
  lastHeartbeatAt: Date | null;
  submittedAt: Date | null;
  finishedAt: Date | null;
};

export type ExtensionDeviceView = {
  id: string;
  name: string;
  extensionVersion: string | null;
  createdAt: Date;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
  online: boolean;
};

export type ExtensionStatus = {
  activeDevices: number;
  online: boolean;
  lastSeenAt: Date | null;
  devices: ExtensionDeviceView[];
};

export class ExtensionNotFoundError extends Error {}
export class ExtensionValidationError extends Error {}
export class ExtensionConflictError extends Error {
  readonly jobId: string;
  readonly status: PublishJobStatus;

  constructor(message: string, jobId: string, status: PublishJobStatus) {
    super(message);
    this.jobId = jobId;
    this.status = status;
  }
}
