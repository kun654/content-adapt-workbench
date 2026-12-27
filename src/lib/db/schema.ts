import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PublishPackAsset, PublishPackContent } from "../content/types";
import type {
  ComplianceCategory,
  ComplianceMatchType,
  ComplianceRiskLevel,
  RuleLevel,
  SpecField,
  SpecMetric,
} from "../content/rules/types";
import type { ProjectStatus, ReceiptSource, ReceiptStatus } from "../publish/types";

const nowMs = sql`(unixepoch() * 1000)`;

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    // 预留：未来关联的平台账号（如小红书/公众号/抖音/视频号），当前不采集、不展示
    platform: text("platform").notNull(),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("accounts_platform_idx").on(table.platform)],
);

export const contentProjects = sqliteTable(
  "content_projects",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status").$type<ProjectStatus>().notNull().default("draft"),
    // 预留：未来关联平台账号与平台数据指标（播放/互动等），当前不读写
    accountId: text("account_id").references(() => accounts.id, { onDelete: "set null" }),
    platformMetrics: text("platform_metrics", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("content_projects_updated_at_idx").on(table.updatedAt)],
);

export const platformVariants = sqliteTable(
  "platform_variants",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    titleCandidates: text("title_candidates", { mode: "json" }).$type<string[]>().notNull(),
    selectedTitleIndex: integer("selected_title_index").notNull().default(0),
    body: text("body").notNull(),
    tags: text("tags", { mode: "json" }).$type<string[]>().notNull(),
    intro: text("intro").notNull(),
    coverText: text("cover_text").notNull(),
    status: text("status").notNull().default("draft"),
    batch: integer("batch").notNull().default(1),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("platform_variants_project_platform_idx").on(table.projectId, table.platform),
    index("platform_variants_project_idx").on(table.projectId),
  ],
);

export const assets = sqliteTable(
  "assets",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    size: integer("size").notNull(),
    storagePath: text("storage_path").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("assets_project_order_idx").on(table.projectId, table.sortOrder)],
);

export const publishPacks = sqliteTable(
  "publish_packs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    contentJson: text("content_json", { mode: "json" }).$type<PublishPackContent>().notNull(),
    assetsJson: text("assets_json", { mode: "json" }).$type<PublishPackAsset[]>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("publish_packs_project_version_idx").on(table.projectId, table.version),
    index("publish_packs_project_created_idx").on(table.projectId, table.createdAt),
  ],
);

export const platformRuleProfiles = sqliteTable(
  "platform_rule_profiles",
  {
    id: text("id").primaryKey(),
    platform: text("platform").notNull(),
    field: text("field").$type<SpecField>().notNull(),
    label: text("label").notNull(),
    metric: text("metric").$type<SpecMetric>().notNull(),
    threshold: integer("threshold").notNull(),
    level: text("level").$type<RuleLevel>().notNull(),
    source: text("source").notNull(),
    note: text("note").notNull(),
    verified: integer("verified", { mode: "boolean" }).notNull().default(false),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("platform_rule_profiles_platform_field_metric_idx").on(
      table.platform,
      table.field,
      table.metric,
    ),
    index("platform_rule_profiles_platform_idx").on(table.platform),
  ],
);

export const complianceRules = sqliteTable(
  "compliance_rules",
  {
    id: text("id").primaryKey(),
    ruleKey: text("rule_key").notNull(),
    category: text("category").$type<ComplianceCategory>().notNull(),
    title: text("title").notNull(),
    matchType: text("match_type").$type<ComplianceMatchType>().notNull(),
    terms: text("terms_json", { mode: "json" }).$type<string[]>().notNull(),
    pattern: text("pattern"),
    riskLevel: text("risk_level").$type<ComplianceRiskLevel>().notNull(),
    suggestion: text("suggestion").notNull(),
    source: text("source").notNull(),
    verified: integer("verified", { mode: "boolean" }).notNull().default(false),
    platforms: text("platforms_json", { mode: "json" }).$type<string[]>().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("compliance_rules_rule_key_idx").on(table.ruleKey),
    index("compliance_rules_category_idx").on(table.category),
  ],
);

export const calendarEntries = sqliteTable(
  "calendar_entries",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("calendar_entries_scheduled_at_idx").on(table.scheduledAt),
    index("calendar_entries_project_idx").on(table.projectId),
    index("calendar_entries_project_platform_idx").on(table.projectId, table.platform),
  ],
);

export const publishReceipts = sqliteTable(
  "publish_receipts",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    status: text("status").$type<ReceiptStatus>().notNull().default("pending"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    link: text("link"),
    source: text("source").$type<ReceiptSource>().notNull().default("manual"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("publish_receipts_project_platform_idx").on(table.projectId, table.platform),
    index("publish_receipts_project_idx").on(table.projectId),
  ],
);
