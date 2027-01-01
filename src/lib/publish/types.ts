export const PROJECT_STATUSES = ["draft", "pending", "published"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const RECEIPT_STATUSES = ["pending", "published", "partial"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const RECEIPT_SOURCES = ["manual", "connector", "automation", "extension"] as const;
export type ReceiptSource = (typeof RECEIPT_SOURCES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "草稿",
  pending: "待发布",
  published: "已发布",
};

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  pending: "待发布",
  published: "已发布",
  partial: "部分发布",
};

export const RECEIPT_SOURCE_LABELS: Record<ReceiptSource, string> = {
  manual: "手动",
  connector: "连接器",
  automation: "自动",
  extension: "浏览器扩展",
};

export function projectStatusLabel(status: string): string {
  return PROJECT_STATUS_LABELS[status as ProjectStatus] ?? status;
}

export function receiptStatusLabel(status: string): string {
  return RECEIPT_STATUS_LABELS[status as ReceiptStatus] ?? status;
}

export function receiptSourceLabel(source: string): string {
  return RECEIPT_SOURCE_LABELS[source as ReceiptSource] ?? source;
}

export type PublishFieldErrors = {
  projectId?: string;
  platform?: string;
  platforms?: string;
  autoPublish?: string;
  scheduledAt?: string;
  id?: string;
  status?: string;
  publishedAt?: string;
  link?: string;
  source?: string;
};

export class PublishNotFoundError extends Error {}

export class PublishValidationError extends Error {
  readonly fieldErrors: PublishFieldErrors;

  constructor(fieldErrors: PublishFieldErrors) {
    super("发布计划校验失败");
    this.fieldErrors = fieldErrors;
  }
}

export type CalendarEntryRecord = {
  id: string;
  projectId: string;
  platform: string;
  scheduledAt: Date;
  autoPublish: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type CalendarEntry = {
  id: string;
  projectId: string;
  projectTitle: string;
  platform: string;
  scheduledAt: Date;
  autoPublish: boolean;
  receiptStatus: ReceiptStatus;
  receiptPublishedAt: Date | null;
  receiptLink: string | null;
  receiptSource: ReceiptSource;
  createdAt: Date;
  updatedAt: Date;
};

export type ProjectReceipt = {
  id: string | null;
  projectId: string;
  platform: string;
  status: ReceiptStatus;
  publishedAt: Date | null;
  link: string | null;
  source: ReceiptSource;
  updatedAt: Date | null;
};
