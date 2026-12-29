import type { PlatformId } from "@/lib/content/platforms";
import type { ReceiptStatus } from "@/lib/publish/types";
import type { TrafficSummary } from "@/lib/traffic/summary";

export const WEEKLY_REPORT_GENERATION_METHODS = ["manual", "agent"] as const;
export type WeeklyReportGenerationMethod =
  (typeof WEEKLY_REPORT_GENERATION_METHODS)[number];

export const WEEKLY_REPORT_METHOD_LABELS: Record<WeeklyReportGenerationMethod, string> = {
  manual: "确定性汇总",
  agent: "Agent 生成",
};

export type WeeklyReportEntryInput = {
  id: string;
  projectId: string;
  projectTitle: string;
  platform: string;
  scheduledAt: Date | string;
  receiptStatus: string;
  receiptPublishedAt: Date | string | null;
  receiptLink: string | null;
};

export type WeeklyReportReceiptInput = {
  projectId: string;
  projectTitle: string;
  platform: string;
  status: string;
  publishedAt: Date | string | null;
  link: string | null;
};

export type WeeklyReportPublishItem = {
  entryId: string;
  projectId: string;
  projectTitle: string;
  platform: PlatformId;
  platformName: string;
  scheduledAt: string;
  receiptStatus: ReceiptStatus;
  receiptPublishedAt: string | null;
  receiptLink: string | null;
};

export type WeeklyReportReceiptItem = {
  projectId: string;
  projectTitle: string;
  platform: PlatformId;
  platformName: string;
  status: ReceiptStatus;
  publishedAt: string | null;
  link: string | null;
};

export type WeeklyReportPublishSummary = {
  scheduledCount: number;
  publishedCount: number;
  pendingCount: number;
  entries: WeeklyReportPublishItem[];
};

export type WeeklyReportReceiptsSummary = {
  total: number;
  published: number;
  partial: number;
  pending: number;
  items: WeeklyReportReceiptItem[];
};

export type WeeklyReportSummary = {
  weekStart: string;
  weekEnd: string;
  publish: WeeklyReportPublishSummary;
  receipts: WeeklyReportReceiptsSummary;
  traffic: TrafficSummary;
  missingPlatforms: PlatformId[];
  notes: string[];
  suggestions: string[];
  aiNarrative?: string;
  aiSuggestions?: string[];
};

export type WeeklyReportRecord = {
  id: string;
  weekStart: string;
  weekEnd: string;
  contentMarkdown: string;
  summary: WeeklyReportSummary;
  generationMethod: WeeklyReportGenerationMethod;
  createdAt: Date;
};

export type WeeklyReportListRecord = {
  id: string;
  weekStart: string;
  weekEnd: string;
  generationMethod: WeeklyReportGenerationMethod;
  createdAt: Date;
  summary: WeeklyReportSummary;
};
