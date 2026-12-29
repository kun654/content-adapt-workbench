import type { PlatformId } from "@/lib/content/platforms";
import type {
  InspirationSourceType,
  InspirationStatus,
} from "@/lib/research/types";
import type { ReceiptSource, ReceiptStatus, ProjectStatus } from "@/lib/publish/types";
import type { TrafficSource } from "@/lib/traffic/types";

export const PROJECT_REVIEW_RULES_VERSION = "review-rules-v1";

export class ReviewNotFoundError extends Error {}
export class ReviewValidationError extends Error {}

export type ProjectReviewVariant = {
  platform: PlatformId;
  selectedTitle: string;
  status: string;
  batch: number;
  updatedAt: Date;
  check: {
    specHardCount: number;
    specWarningCount: number;
    complianceHighCount: number;
    complianceHitCount: number;
  } | null;
};

export type ProjectReviewTraffic = {
  recordCount: number;
  workCount: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number;
  interactions: number;
  followerDelta: number;
  sources: TrafficSource[];
  latestStatDate: string | null;
  latestSyncedAt: string | null;
};

export type ProjectReviewComments = {
  count: number;
  questionCount: number;
  objectionCount: number;
  demandCount: number;
  topicTitles: string[];
};

export type ProjectReviewPlatform = {
  platform: PlatformId;
  displayName: string;
  variant: {
    selectedTitle: string;
    status: string;
    batch: number;
    updatedAt: string;
    specHardCount: number;
    specWarningCount: number;
    complianceHighCount: number;
    complianceHitCount: number;
  } | null;
  schedule: {
    count: number;
    latestScheduledAt: string | null;
  };
  receipt: {
    status: ReceiptStatus;
    publishedAt: string | null;
    link: string | null;
    source: ReceiptSource;
    updatedAt: string | null;
  };
  /** null 表示尚未同步流量数据，不等同于 0。 */
  traffic: ProjectReviewTraffic | null;
  comments: ProjectReviewComments;
};

export type ProjectReviewSuggestionKind =
  | "complete"
  | "fix_content"
  | "publish_followup"
  | "sync_data"
  | "reuse"
  | "revise"
  | "comment_followup"
  | "archive";

export type ProjectReviewSuggestion = {
  id: string;
  platform: PlatformId | "all";
  kind: ProjectReviewSuggestionKind;
  title: string;
  detail: string;
};

export type ProjectReviewAiAdvice = {
  narrative: string;
  suggestions: string[];
  model: string;
  generatedAt: string;
};

export type ProjectReviewInspiration = {
  id: string;
  title: string;
  sourceType: InspirationSourceType;
  status: InspirationStatus;
};

export type ProjectReview = {
  version: string;
  generatedAt: string;
  project: {
    id: string;
    title: string;
    status: ProjectStatus;
    statusLabel: string;
  };
  hasAnyData: boolean;
  platforms: ProjectReviewPlatform[];
  summary: string[];
  suggestions: ProjectReviewSuggestion[];
  notes: string[];
  inspirations: ProjectReviewInspiration[];
  dataSources: {
    traffic: {
      recordCount: number;
      latestSyncedAt: string | null;
      latestStatDate: string | null;
    };
    comments: {
      count: number;
      algorithmVersion: string | null;
    };
    rulesVersion: string;
  };
  aiAdvice: ProjectReviewAiAdvice | null;
};
