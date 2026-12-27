import type { PlatformId } from "@/lib/content/platforms";

export const TRAFFIC_SOURCES = ["connector", "csv", "demo"] as const;
export type TrafficSource = (typeof TRAFFIC_SOURCES)[number];

export const MAX_CSV_FILE_BYTES = 1024 * 1024;
export const MAX_CSV_ROWS = 2000;
export const CSV_SAMPLE_ROW_LIMIT = 5;

export type TrafficSummaryRecord = {
  id?: string;
  statDate: string;
  platform: string;
  contentProjectId: string | null;
  externalId: string | null;
  title: string;
  link: string | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number | null;
  followerDelta: number | null;
  source: TrafficSource;
  syncedAt: Date | string;
};

export type CsvMappingField =
  | "date"
  | "platform"
  | "views"
  | "likes"
  | "comments"
  | "shares"
  | "followerDelta"
  | "title"
  | "project";

export const CSV_REQUIRED_FIELDS = [
  "date",
  "platform",
  "views",
  "likes",
  "comments",
  "shares",
  "followerDelta",
] as const;

export const CSV_OPTIONAL_FIELDS = ["title", "project"] as const;

export const CSV_MAPPING_FIELDS: readonly CsvMappingField[] = [
  ...CSV_REQUIRED_FIELDS,
  ...CSV_OPTIONAL_FIELDS,
];

export const CSV_MAPPING_FIELD_LABELS: Record<CsvMappingField, string> = {
  date: "日期",
  platform: "平台",
  views: "播放/阅读",
  likes: "点赞",
  comments: "评论",
  shares: "分享",
  followerDelta: "粉丝变化",
  title: "标题（可选）",
  project: "项目匹配（可选）",
};

export type CsvColumnMapping = {
  date: number;
  platform: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  followerDelta: number;
  title: number | null;
  project: number | null;
};

export type CsvMappingInput = Partial<
  Record<CsvMappingField, number | string | null | undefined>
>;

export type CsvTrafficRow = {
  rowNumber: number;
  statDate: string;
  platform: PlatformId;
  contentProjectId: string | null;
  externalId: string | null;
  title: string;
  link: string | null;
  publishedAt: string | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  favorites: number | null;
  followerDelta: number;
  raw: Record<string, unknown>;
};

export type CsvRowError = {
  rowNumber: number;
  messages: string[];
};

export type CsvImportAnalysis = {
  headers: string[];
  mapping: CsvColumnMapping | null;
  selectedMapping: Partial<Record<CsvMappingField, number>>;
  missingFields: CsvMappingField[];
  sampleRows: string[][];
  totalRows: number;
  validRows: CsvTrafficRow[];
  errorRows: CsvRowError[];
};

export type CsvImportBatchResult = {
  id: string;
  platform: PlatformId;
  recordCount: number;
};

export type CsvImportResult = {
  headers: string[];
  mapping: CsvColumnMapping;
  selectedMapping: Partial<Record<CsvMappingField, number>>;
  sampleRows: string[][];
  totalRows: number;
  validRowCount: number;
  importedCount: number;
  dedupedCount: number;
  errorRows: CsvRowError[];
  batches: CsvImportBatchResult[];
};

export type CsvBatchRecord = {
  id: string;
  platform: PlatformId;
  recordCount: number;
  importedAt: Date;
  createdAt: Date;
};

export type PlatformDataSourceInfo = {
  platform: PlatformId;
  sources: TrafficSource[];
  recordCount: number;
  latestStatDate: string | null;
  latestSyncedAt: Date | null;
};

export class TrafficValidationError extends Error {}
export class TrafficNotFoundError extends Error {}
export class CsvImportError extends Error {}
