import type { PlatformId } from "@/lib/content/platforms";
import type {
  ConnectorBatchStatus,
  ConnectorBatchTrigger,
  ConnectorErrorKind,
} from "@/lib/connector/types";

export const COMMENT_INSIGHT_CATEGORIES = [
  "question",
  "objection",
  "demand",
  "topic",
] as const;
export type CommentInsightCategory = (typeof COMMENT_INSIGHT_CATEGORIES)[number];

export const COMMENT_INSIGHT_CATEGORY_LABELS: Record<CommentInsightCategory, string> = {
  question: "高频问题",
  objection: "反对意见",
  demand: "用户需求",
  topic: "可转选题",
};

export const COMMENT_INSIGHT_ALGORITHM_VERSION = "rules-v1";

export type CommentInput = {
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

export type CommentBatchPayload = {
  batchId: string;
  platform: PlatformId;
  adapterVersion: string;
  trigger: ConnectorBatchTrigger;
  status: "succeeded" | "failed" | "login_required";
  startedAt: string;
  finishedAt: string;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
  comments: CommentInput[];
};

export type CommentSyncBatch = {
  id: string;
  platform: string;
  adapterVersion: string;
  status: ConnectorBatchStatus;
  trigger: ConnectorBatchTrigger;
  startedAt: Date;
  finishedAt: Date | null;
  commentCount: number;
  errorKind: ConnectorErrorKind | null;
  errorMessage: string | null;
};

export type CommentRecord = {
  id: string;
  commentKey: string;
  platform: string;
  workExternalId: string;
  workTitle: string;
  commentId: string;
  authorName: string;
  content: string;
  likeCount: number | null;
  replyCount: number | null;
  commentedAt: Date | null;
  contentProjectId: string | null;
  projectTitle: string | null;
  batchId: string | null;
  rawJson: Record<string, unknown> | null;
  syncedAt: Date;
};

export type CommentInsightExample = {
  commentId: string;
  authorName: string;
  content: string;
  likeCount: number | null;
};

export type CommentInsightItem = {
  key: string;
  category: CommentInsightCategory;
  title: string;
  summary: string;
  count: number;
  platform: PlatformId;
  workExternalId: string;
  workTitle: string;
  examples: CommentInsightExample[];
};

export type CommentInsightsSnapshot = {
  algorithmVersion: string;
  commentCount: number;
  platforms: PlatformId[];
  generatedAt: string;
  questions: CommentInsightItem[];
  objections: CommentInsightItem[];
  demands: CommentInsightItem[];
  topicSuggestions: CommentInsightItem[];
};

export type StoredCommentInsight = {
  id: string;
  algorithmVersion: string;
  commentCount: number;
  platforms: PlatformId[];
  latestSyncedAt: Date | null;
  insights: CommentInsightsSnapshot;
  generatedAt: Date;
};

export type IngestCommentsResponse = {
  batchId: string;
  status: ConnectorBatchStatus;
  commentCount: number;
  duplicate: boolean;
};
