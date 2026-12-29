import type { Page } from "playwright";

export const CONNECTOR_PLATFORM_IDS = [
  "xiaohongshu",
  "wechat",
  "douyin",
  "shipinhao",
] as const;
export type ConnectorPlatformId = (typeof CONNECTOR_PLATFORM_IDS)[number];

export const CONNECTOR_ERROR_KINDS = [
  "login_required",
  "captcha_or_risk",
  "selector_missing",
  "network",
  "parse_error",
] as const;
export type ConnectorErrorKind = (typeof CONNECTOR_ERROR_KINDS)[number];

export type SelectorRuleType = "text" | "number" | "url" | "date" | "datetime";

export type SelectorRule = {
  selector: string;
  attribute?: string;
  type: SelectorRuleType;
};

export const PUBLISH_FIELD_KEYS = [
  "title",
  "body",
  "tags",
  "intro",
  "coverText",
] as const;
export type PublishFieldKey = (typeof PUBLISH_FIELD_KEYS)[number];

export type PublishFieldInputKind = "input" | "textarea" | "contenteditable";

export type PublishFieldConfig = {
  selector: string;
  input: PublishFieldInputKind;
  maxLength?: number;
  maxItems?: number;
  dependsOnUpload?: boolean;
  required?: boolean;
};

export type PublishUploadConfig = {
  inputSelector: string;
  kind: "image" | "video" | "any";
  accept: string[];
  waitForSelector?: string;
  waitTimeoutMs: number;
};

export type PublishConfig = {
  url: string;
  structureMarkers: {
    urlPatterns: string[];
    titleKeywords: string[];
    anchorSelectors: string[];
  };
  fields: Partial<Record<PublishFieldKey, PublishFieldConfig>>;
  upload?: PublishUploadConfig;
  fieldOrder: PublishFieldKey[];
  manualFields: string[];
};

export type CommentsConfig = {
  url: string;
  structureMarkers: {
    urlPatterns: string[];
    titleKeywords: string[];
    anchorSelectors: string[];
  };
  selectors: {
    loggedIn: string;
    loggedOut: string;
    captchaOrRisk: string;
    commentItem: string;
    emptyState: string;
    nextPage?: string;
  };
  fieldMap: {
    commentId: SelectorRule;
    workExternalId: SelectorRule;
    workTitle: SelectorRule;
    authorName: SelectorRule;
    content: SelectorRule;
    likeCount?: SelectorRule;
    replyCount?: SelectorRule;
    commentedAt?: SelectorRule;
  };
  limits: {
    maxPages: number;
    maxComments: number;
  };
};

export type AdapterConfig = {
  platform: ConnectorPlatformId;
  displayName: string;
  adapterVersion: string;
  verifiedAt: string | null;
  officialUrls: {
    login: string;
    works: string;
  };
  allowedHosts: string[];
  structureMarkers: {
    urlPatterns: string[];
    titleKeywords: string[];
    anchorSelectors: string[];
  };
  wait: {
    pageTimeoutMs: number;
    selectorTimeoutMs: number;
  };
  selectors: {
    loggedIn: string;
    loggedOut: string;
    captchaOrRisk: string;
    workItem: string;
    emptyState: string;
  };
  fieldMap: {
    externalId: SelectorRule;
    title: SelectorRule;
    link: SelectorRule;
    publishedAt?: SelectorRule;
    views: SelectorRule;
    likes: SelectorRule;
    comments: SelectorRule;
    shares: SelectorRule;
    favorites?: SelectorRule;
    followerDelta?: SelectorRule;
  };
  publish: PublishConfig;
  comments: CommentsConfig;
};

export type NormalizedTrafficRecord = {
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

export type LoginCheckStatus =
  | "logged_in"
  | "login_required"
  | "captcha_or_risk"
  | "selector_missing";

export type LoginCheckResult = {
  status: LoginCheckStatus;
  message: string;
};

export type FetchOwnMetricsResult = {
  records: NormalizedTrafficRecord[];
  emptyConfirmed: boolean;
};

export type NormalizedComment = {
  commentId: string;
  workExternalId: string;
  workTitle: string;
  authorName: string;
  content: string;
  likeCount: number | null;
  replyCount: number | null;
  commentedAt: string | null;
  raw: Record<string, unknown> | null;
};

export type FetchOwnCommentsResult = {
  comments: NormalizedComment[];
  emptyConfirmed: boolean;
};

export type PlatformAdapter = {
  platform: ConnectorPlatformId;
  config: AdapterConfig;
  checkLogin(page: Page): Promise<LoginCheckResult>;
  openLogin(page: Page): Promise<void>;
  fetchOwnMetrics(
    page: Page,
    options?: { now?: Date },
  ): Promise<FetchOwnMetricsResult>;
  fetchOwnComments(
    page: Page,
    options?: { now?: Date },
  ): Promise<FetchOwnCommentsResult>;
  prefillPublishPage(
    page: Page,
    request: PrefillRequest,
    options?: { uploadsRoot?: string },
  ): Promise<PrefillResult>;
  detectReceipt(
    page: Page,
    input: ReceiptMatchInput,
    options?: { now?: Date },
  ): Promise<ReceiptMatchResult>;
};

export type PrefillFields = {
  title: string;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
};

export type PrefillAsset = {
  filename: string;
  mimeType: string;
  storagePath: string;
};

export type PrefillRequest = {
  platform: ConnectorPlatformId;
  projectId: string;
  fields: PrefillFields;
  assets: PrefillAsset[];
};

export type PrefillFieldKey = PublishFieldKey | "assets";

export type PrefillFieldStatus = {
  key: PrefillFieldKey;
  label: string;
  status: "filled" | "skipped" | "failed";
  reason?: string;
};

export type PrefillResult = {
  ok: boolean;
  platform: ConnectorPlatformId;
  adapterVersion: string;
  verifiedAt: string | null;
  fields: PrefillFieldStatus[];
  manualFields: string[];
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  message: string;
  fallbackToAssistA: boolean;
};

export type ReceiptMatchInput = {
  title: string;
  link: string | null;
  windowStart: string;
  windowEnd: string;
};

export type ReceiptMatchStatus = "matched" | "not_found" | "ambiguous";

export type ReceiptMatchResult = {
  status: ReceiptMatchStatus;
  candidateCount: number;
  matched: NormalizedTrafficRecord | null;
  message: string;
};
