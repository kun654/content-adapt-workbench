import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PublishPackAsset, PublishPackContent } from "../content/types";
import type {
  ConnectorBatchStatus,
  ConnectorBatchTrigger,
  ConnectorErrorKind,
  TrafficSource,
} from "../connector/types";
import type {
  ComplianceCategory,
  ComplianceMatchType,
  ComplianceRiskLevel,
  RuleLevel,
  SpecField,
  SpecMetric,
} from "../content/rules/types";
import type { WeeklyReportGenerationMethod, WeeklyReportSummary } from "../report/types";
import type { ProjectStatus, ReceiptSource, ReceiptStatus } from "../publish/types";
import type {
  PublishJobErrorKind,
  PublishJobMediaKind,
  PublishJobMode,
  PublishJobSource,
  PublishJobStatus,
} from "../extension/types";
import type {
  AgentCheckpoint,
  AgentErrorKind,
  AgentJobStatus,
  AgentPermissionMode,
  AgentRunStatus,
  AgentStrategy,
  ApprovalStatus,
  PromptPlan,
  StoredToolResult,
  ToolCallStatus,
  ToolRiskLevel,
} from "../agent/types";
import type {
  ExternalActionStatus,
  McpCapability,
  McpDiscoveredTool,
  McpServerConfig,
  McpSourceStatus,
} from "../mcp/types";
import type { SkillSnapshot } from "../skills/types";
import type { ModelSettingProvider, SyncMode } from "../settings/types";
import type {
  InspirationKind,
  InspirationSourceType,
  InspirationStatus,
} from "../research/types";
import type {
  MemoryEmojiUsage,
  MemoryEntrySnapshot,
  MemoryKind,
  MemoryLengthPreference,
  MemoryScope,
  MemorySource,
  MemoryStructuredFields,
  MemoryVersionAction,
} from "../memory/types";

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
    durationSeconds: integer("duration_seconds"),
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
    autoPublish: integer("auto_publish", { mode: "boolean" }).notNull().default(false),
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

export const publishChecklists = sqliteTable(
  "publish_checklists",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    checkedKeysJson: text("checked_keys_json", { mode: "json" }).$type<string[]>().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("publish_checklists_project_platform_idx").on(table.projectId, table.platform),
  ],
);

// 单行自动化配置（id 固定为 default），由日历页/内容页的 runDueAutomation 钩子消费。
export const automationSettings = sqliteTable("automation_settings", {
  id: text("id").primaryKey(),
  masterEnabled: integer("master_enabled", { mode: "boolean" }).notNull().default(true),
  autoPublishEnabled: integer("auto_publish_enabled", { mode: "boolean" })
    .notNull()
    .default(true),
  precheckEnabled: integer("precheck_enabled", { mode: "boolean" }).notNull().default(true),
  backfillEnabled: integer("backfill_enabled", { mode: "boolean" }).notNull().default(true),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
});

export const connectorPairingCodes = sqliteTable(
  "connector_pairing_codes",
  {
    id: text("id").primaryKey(),
    codeHash: text("code_hash").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("connector_pairing_codes_hash_idx").on(table.codeHash),
    index("connector_pairing_codes_expires_idx").on(table.expiresAt),
  ],
);

export const connectorTokens = sqliteTable(
  "connector_tokens",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (table) => [uniqueIndex("connector_tokens_hash_idx").on(table.tokenHash)],
);

export const connectorSyncBatches = sqliteTable(
  "connector_sync_batches",
  {
    id: text("id").primaryKey(),
    platform: text("platform").notNull(),
    adapterVersion: text("adapter_version").notNull(),
    status: text("status").$type<ConnectorBatchStatus>().notNull().default("running"),
    trigger: text("trigger").$type<ConnectorBatchTrigger>().notNull().default("manual"),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    recordCount: integer("record_count").notNull().default(0),
    errorKind: text("error_kind").$type<ConnectorErrorKind>(),
    errorMessage: text("error_message"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("connector_sync_batches_platform_started_idx").on(table.platform, table.startedAt),
    index("connector_sync_batches_started_idx").on(table.startedAt),
  ],
);

export const connectorCommentBatches = sqliteTable(
  "connector_comment_batches",
  {
    id: text("id").primaryKey(),
    platform: text("platform").notNull(),
    adapterVersion: text("adapter_version").notNull(),
    status: text("status").$type<ConnectorBatchStatus>().notNull().default("running"),
    trigger: text("trigger").$type<ConnectorBatchTrigger>().notNull().default("manual"),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    commentCount: integer("comment_count").notNull().default(0),
    errorKind: text("error_kind").$type<ConnectorErrorKind>(),
    errorMessage: text("error_message"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("connector_comment_batches_platform_started_idx").on(
      table.platform,
      table.startedAt,
    ),
    index("connector_comment_batches_started_idx").on(table.startedAt),
  ],
);

export const connectorComments = sqliteTable(
  "connector_comments",
  {
    id: text("id").primaryKey(),
    commentKey: text("comment_key").notNull(),
    platform: text("platform").notNull(),
    workExternalId: text("work_external_id").notNull(),
    workTitle: text("work_title").notNull(),
    commentId: text("comment_id").notNull(),
    authorName: text("author_name").notNull(),
    content: text("content").notNull(),
    likeCount: integer("like_count"),
    replyCount: integer("reply_count"),
    commentedAt: integer("commented_at", { mode: "timestamp_ms" }),
    contentProjectId: text("content_project_id").references(() => contentProjects.id, {
      onDelete: "set null",
    }),
    batchId: text("batch_id").references(() => connectorCommentBatches.id, {
      onDelete: "set null",
    }),
    rawJson: text("raw_json", { mode: "json" }).$type<Record<string, unknown>>(),
    syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("connector_comments_comment_key_idx").on(table.commentKey),
    index("connector_comments_platform_synced_idx").on(table.platform, table.syncedAt),
    index("connector_comments_project_idx").on(table.contentProjectId),
    index("connector_comments_work_idx").on(table.platform, table.workExternalId),
  ],
);

export const commentInsights = sqliteTable(
  "comment_insights",
  {
    id: text("id").primaryKey(),
    algorithmVersion: text("algorithm_version").notNull(),
    commentCount: integer("comment_count").notNull(),
    platformsJson: text("platforms_json", { mode: "json" }).$type<string[]>().notNull(),
    latestSyncedAt: integer("latest_synced_at", { mode: "timestamp_ms" }),
    insightsJson: text("insights_json", { mode: "json" })
      .$type<import("../comments/types").CommentInsightsSnapshot>()
      .notNull(),
    generatedAt: integer("generated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("comment_insights_generated_at_idx").on(table.generatedAt)],
);

export const projectReviewAdvice = sqliteTable(
  "project_review_advice",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    narrative: text("narrative").notNull(),
    suggestionsJson: text("suggestions_json", { mode: "json" }).$type<string[]>().notNull(),
    model: text("model").notNull(),
    generatedAt: integer("generated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [uniqueIndex("project_review_advice_project_idx").on(table.projectId)],
);

export const weeklyReports = sqliteTable(
  "weekly_reports",
  {
    id: text("id").primaryKey(),
    weekStart: text("week_start").notNull(),
    weekEnd: text("week_end").notNull(),
    contentMarkdown: text("content_markdown").notNull(),
    summaryJson: text("summary_json", { mode: "json" }).$type<WeeklyReportSummary>().notNull(),
    generationMethod: text("generation_method")
      .$type<WeeklyReportGenerationMethod>()
      .notNull()
      .default("manual"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("weekly_reports_week_idx").on(table.weekStart, table.weekEnd),
    index("weekly_reports_created_idx").on(table.createdAt),
  ],
);

export const agentRuns = sqliteTable(
  "agent_runs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").references(() => contentProjects.id, {
      onDelete: "cascade",
    }),
    input: text("input").notNull(),
    strategy: text("strategy").$type<AgentStrategy>().notNull().default("grounded_agent_loop"),
    permissionMode: text("permission_mode").$type<AgentPermissionMode>().notNull().default("ask"),
    status: text("status").$type<AgentRunStatus>().notNull().default("queued"),
    promptPlanJson: text("prompt_plan_json", { mode: "json" }).$type<PromptPlan>(),
    checkpointJson: text("checkpoint_json", { mode: "json" }).$type<AgentCheckpoint>(),
    model: text("model"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costMicros: integer("cost_micros").notNull().default(0),
    errorKind: text("error_kind").$type<AgentErrorKind>(),
    errorMessage: text("error_message"),
    leaseOwner: text("lease_owner"),
    leaseExpiresAt: integer("lease_expires_at", { mode: "timestamp_ms" }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("agent_runs_project_idx").on(table.projectId),
    index("agent_runs_status_idx").on(table.status),
    index("agent_runs_created_idx").on(table.createdAt),
  ],
);

export const agentJobs = sqliteTable(
  "agent_jobs",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    status: text("status").$type<AgentJobStatus>().notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: integer("available_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    leaseOwner: text("lease_owner"),
    leaseExpiresAt: integer("lease_expires_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("agent_jobs_run_id_idx").on(table.runId),
    index("agent_jobs_status_available_idx").on(table.status, table.availableAt),
    index("agent_jobs_lease_idx").on(table.status, table.leaseExpiresAt),
  ],
);

export const agentWorkers = sqliteTable(
  "agent_workers",
  {
    id: text("id").primaryKey(),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("agent_workers_last_seen_idx").on(table.lastSeenAt)],
);

export const agentRunEvents = sqliteTable(
  "agent_run_events",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    type: text("type").notNull(),
    payloadJson: text("payload_json", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("agent_run_events_run_seq_idx").on(table.runId, table.seq),
    index("agent_run_events_run_idx").on(table.runId),
  ],
);

export const toolCalls = sqliteTable(
  "tool_calls",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    toolName: text("tool_name").notNull(),
    riskLevel: text("risk_level").$type<ToolRiskLevel>().notNull().default("read"),
    argumentsJson: text("arguments_json", { mode: "json" })
      .$type<Record<string, unknown>>()
      .notNull(),
    resultJson: text("result_json", { mode: "json" }).$type<StoredToolResult | null>(),
    status: text("status").$type<ToolCallStatus>().notNull().default("pending"),
    idempotencyKey: text("idempotency_key").notNull(),
    errorMessage: text("error_message"),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("tool_calls_idempotency_key_idx").on(table.idempotencyKey),
    index("tool_calls_run_idx").on(table.runId),
    index("tool_calls_run_status_idx").on(table.runId, table.status),
  ],
);

export const approvals = sqliteTable(
  "approvals",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    toolCallId: text("tool_call_id")
      .notNull()
      .references(() => toolCalls.id, { onDelete: "cascade" }),
    toolName: text("tool_name").notNull(),
    riskLevel: text("risk_level").$type<ToolRiskLevel>().notNull(),
    argumentsJson: text("arguments_json", { mode: "json" })
      .$type<Record<string, unknown>>()
      .notNull(),
    definitionFingerprint: text("definition_fingerprint").notNull(),
    status: text("status").$type<ApprovalStatus>().notNull().default("pending"),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    reason: text("reason"),
    decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
    dispatchedAt: integer("dispatched_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    cancelledAt: integer("cancelled_at", { mode: "timestamp_ms" }),
    uncertainAt: integer("uncertain_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("approvals_tool_call_id_idx").on(table.toolCallId),
    index("approvals_run_idx").on(table.runId),
    index("approvals_status_idx").on(table.status),
    index("approvals_expires_idx").on(table.expiresAt),
  ],
);

export const usageLedger = sqliteTable(
  "usage_ledger",
  {
    id: text("id").primaryKey(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    // 微美元（1 USD = 1,000,000 micros）；未定价模型为 null，不以 0 代替
    costMicros: integer("cost_micros"),
    costStatus: text("cost_status").$type<"priced" | "unpriced">().notNull().default("unpriced"),
    admissionWaitMs: integer("admission_wait_ms").notNull().default(0),
    providerLatencyMs: integer("provider_latency_ms").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("usage_ledger_run_idx").on(table.runId),
    index("usage_ledger_created_idx").on(table.createdAt),
  ],
);

export const stylePreferences = sqliteTable("style_preferences", {
  id: text("id").primaryKey(),
  tone: text("tone").notNull().default(""),
  lengthPreference: text("length_preference")
    .$type<MemoryLengthPreference>()
    .notNull()
    .default("medium"),
  emojiUsage: text("emoji_usage").$type<MemoryEmojiUsage>().notNull().default("sparing"),
  tagCount: integer("tag_count"),
  commonPhrasesJson: text("common_phrases_json", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  bannedWordsJson: text("banned_words_json", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  learnFromEdits: integer("learn_from_edits", { mode: "boolean" }).notNull().default(false),
  autoMemoryEnabled: integer("auto_memory_enabled", { mode: "boolean" }).notNull().default(true),
  revision: integer("revision").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
});

export const memoryEntries = sqliteTable(
  "memory_entries",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").references(() => contentProjects.id, { onDelete: "cascade" }),
    scope: text("scope").$type<MemoryScope>().notNull(),
    kind: text("kind").$type<MemoryKind>().notNull(),
    content: text("content").notNull(),
    structuredJson: text("structured_json", { mode: "json" }).$type<MemoryStructuredFields | null>(),
    source: text("source").$type<MemorySource>().notNull(),
    sourceRef: text("source_ref").notNull(),
    confidence: real("confidence").notNull().default(0.5),
    importance: integer("importance").notNull().default(3),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    revision: integer("revision").notNull().default(1),
    embeddingJson: text("embedding_json", { mode: "json" }).$type<number[] | null>(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("memory_entries_scope_idx").on(table.scope),
    index("memory_entries_kind_idx").on(table.kind),
    index("memory_entries_deleted_at_idx").on(table.deletedAt),
    index("memory_entries_project_idx").on(table.projectId),
    index("memory_entries_source_idx").on(table.source),
  ],
);

export const memoryVersions = sqliteTable(
  "memory_versions",
  {
    id: text("id").primaryKey(),
    memoryId: text("memory_id")
      .notNull()
      .references(() => memoryEntries.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    action: text("action").$type<MemoryVersionAction>().notNull(),
    snapshotJson: text("snapshot_json", { mode: "json" }).$type<MemoryEntrySnapshot>().notNull(),
    contentHash: text("content_hash").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    changedBy: text("changed_by").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("memory_versions_idempotency_key_idx").on(table.idempotencyKey),
    uniqueIndex("memory_versions_memory_revision_idx").on(table.memoryId, table.revision),
    index("memory_versions_memory_idx").on(table.memoryId),
  ],
);

export const trafficRecords = sqliteTable(
  "traffic_records",
  {
    id: text("id").primaryKey(),
    recordKey: text("record_key").notNull(),
    statDate: text("stat_date").notNull(),
    platform: text("platform").notNull(),
    contentProjectId: text("content_project_id").references(() => contentProjects.id, {
      onDelete: "set null",
    }),
    externalId: text("external_id"),
    title: text("title").notNull(),
    link: text("link"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    views: integer("views").notNull().default(0),
    likes: integer("likes").notNull().default(0),
    comments: integer("comments").notNull().default(0),
    shares: integer("shares").notNull().default(0),
    favorites: integer("favorites"),
    followerDelta: integer("follower_delta"),
    source: text("source").$type<TrafficSource>().notNull(),
    batchId: text("batch_id").references(() => connectorSyncBatches.id, {
      onDelete: "set null",
    }),
    rawJson: text("raw_json", { mode: "json" }).$type<Record<string, unknown>>(),
    syncedAt: integer("synced_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("traffic_records_record_key_idx").on(table.recordKey),
    index("traffic_records_platform_date_idx").on(table.platform, table.statDate),
    index("traffic_records_project_idx").on(table.contentProjectId),
    index("traffic_records_batch_idx").on(table.batchId),
  ],
);

export const skills = sqliteTable(
  "skills",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    body: text("body").notNull(),
    appliesToJson: text("applies_to_json", { mode: "json" }).$type<string[]>().notNull(),
    toolsJson: text("tools_json", { mode: "json" }).$type<string[] | null>(),
    triggerText: text("trigger_text").notNull().default(""),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    version: integer("version").notNull().default(1),
    builtin: integer("builtin", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [uniqueIndex("skills_slug_idx").on(table.slug)],
);

export const skillVersions = sqliteTable(
  "skill_versions",
  {
    id: text("id").primaryKey(),
    skillId: text("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    snapshotJson: text("snapshot_json", { mode: "json" }).$type<SkillSnapshot>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("skill_versions_skill_version_idx").on(table.skillId, table.version),
    index("skill_versions_skill_idx").on(table.skillId),
  ],
);

export const dataSources = sqliteTable(
  "data_sources",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    kind: text("kind").$type<"mcp">().notNull().default("mcp"),
    configJson: text("config_json", { mode: "json" }).$type<McpServerConfig>().notNull(),
    description: text("description").notNull().default(""),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    status: text("status").$type<McpSourceStatus>().notNull().default("untested"),
    lastError: text("last_error"),
    lastTestedAt: integer("last_tested_at", { mode: "timestamp_ms" }),
    toolsJson: text("tools_json", { mode: "json" }).$type<McpDiscoveredTool[] | null>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [uniqueIndex("data_sources_name_idx").on(table.name)],
);

export const mcpToolGrants = sqliteTable(
  "mcp_tool_grants",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "cascade" }),
    toolName: text("tool_name").notNull(),
    capability: text("capability").$type<McpCapability>().notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [uniqueIndex("mcp_tool_grants_source_tool_idx").on(table.sourceId, table.toolName)],
);

export const mcpCallRecords = sqliteTable(
  "mcp_call_records",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "cascade" }),
    toolName: text("tool_name").notNull(),
    capability: text("capability").$type<McpCapability>().notNull(),
    status: text("status").notNull(),
    durationMs: integer("duration_ms").notNull().default(0),
    errorMessage: text("error_message"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    index("mcp_call_records_source_tool_created_idx").on(
      table.sourceId,
      table.toolName,
      table.createdAt,
    ),
  ],
);

export const externalActions = sqliteTable(
  "external_actions",
  {
    id: text("id").primaryKey(),
    sourceId: text("source_id")
      .notNull()
      .references(() => dataSources.id, { onDelete: "cascade" }),
    toolName: text("tool_name").notNull(),
    capability: text("capability").$type<"write" | "publish">().notNull(),
    projectId: text("project_id").references(() => contentProjects.id, { onDelete: "set null" }),
    runId: text("run_id").references(() => agentRuns.id, { onDelete: "set null" }),
    argumentsJson: text("arguments_json", { mode: "json" })
      .$type<Record<string, unknown>>()
      .notNull(),
    argumentsHash: text("arguments_hash").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").$type<ExternalActionStatus>().notNull().default("pending"),
    resultJson: text("result_json", { mode: "json" }).$type<unknown | null>(),
    errorMessage: text("error_message"),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("external_actions_idempotency_key_idx").on(table.idempotencyKey),
    index("external_actions_source_idx").on(table.sourceId),
    index("external_actions_status_idx").on(table.status),
  ],
);


export const researchTracks = sqliteTable(
  "research_tracks",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    keywordsJson: text("keywords_json", { mode: "json" }).$type<string[]>().notNull(),
    platformsJson: text("platforms_json", { mode: "json" }).$type<string[]>().notNull(),
    description: text("description").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [uniqueIndex("research_tracks_name_idx").on(table.name)],
);

export const inspirationItems = sqliteTable(
  "inspiration_items",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    notes: text("notes").notNull().default(""),
    sourceUrl: text("source_url"),
    sourceType: text("source_type").$type<InspirationSourceType>().notNull(),
    kind: text("kind").$type<InspirationKind>().notNull().default("topic"),
    platform: text("platform"),
    trackId: text("track_id").references(() => researchTracks.id, { onDelete: "set null" }),
    sourceName: text("source_name"),
    author: text("author"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    coverUrl: text("cover_url"),
    tagsJson: text("tags_json", { mode: "json" }).$type<string[]>().notNull(),
    status: text("status").$type<InspirationStatus>().notNull().default("inbox"),
    projectId: text("project_id").references(() => contentProjects.id, { onDelete: "set null" }),
    metadataJson: text("metadata_json", { mode: "json" }).$type<Record<string, unknown> | null>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [
    uniqueIndex("inspiration_items_source_url_idx").on(table.sourceUrl),
    index("inspiration_items_status_idx").on(table.status),
    index("inspiration_items_track_idx").on(table.trackId),
    index("inspiration_items_created_at_idx").on(table.createdAt),
  ],
);

export const workbenchSettings = sqliteTable("workbench_settings", {
  id: text("id").primaryKey(),
  assistantShowPoints: integer("assistant_show_points", { mode: "boolean" }).notNull().default(true),
  assistantAttachProject: integer("assistant_attach_project", { mode: "boolean" })
    .notNull()
    .default(true),
  assistantConfirmPublish: integer("assistant_confirm_publish", { mode: "boolean" })
    .notNull()
    .default(true),
  syncMode: text("sync_mode").$type<SyncMode>().notNull().default("daily"),
  syncTimesJson: text("sync_times_json", { mode: "json" }).$type<string[]>().notNull(),
  syncIntervalHours: integer("sync_interval_hours").notNull().default(4),
  syncScopeContent: integer("sync_scope_content", { mode: "boolean" }).notNull().default(true),
  syncScopeFollowers: integer("sync_scope_followers", { mode: "boolean" }).notNull().default(true),
  syncScopeComments: integer("sync_scope_comments", { mode: "boolean" }).notNull().default(false),
  exportContent: integer("export_content", { mode: "boolean" }).notNull().default(true),
  exportSchedule: integer("export_schedule", { mode: "boolean" }).notNull().default(true),
  exportData: integer("export_data", { mode: "boolean" }).notNull().default(true),
  exportPrefs: integer("export_prefs", { mode: "boolean" }).notNull().default(false),
  autoBackup: integer("auto_backup", { mode: "boolean" }).notNull().default(true),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
});

export const modelSettings = sqliteTable("model_settings", {
  id: text("id").primaryKey(),
  provider: text("provider").$type<ModelSettingProvider>().notNull().default("demo"),
  modelName: text("model_name").notNull().default("workbench-preview"),
  baseUrl: text("base_url").notNull().default(""),
  apiKey: text("api_key").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
});



export const extensionDevices = sqliteTable(
  "extension_devices",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull(),
    extensionVersion: text("extension_version"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (table) => [uniqueIndex("extension_devices_hash_idx").on(table.tokenHash)],
);

export const publishJobs = sqliteTable(
  "publish_jobs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => contentProjects.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    mediaKind: text("media_kind").$type<PublishJobMediaKind>().notNull(),
    mode: text("mode").$type<PublishJobMode>().notNull(),
    source: text("source").$type<PublishJobSource>().notNull().default("manual"),
    calendarEntryId: text("calendar_entry_id").references(() => calendarEntries.id, {
      onDelete: "set null",
    }),
    status: text("status").$type<PublishJobStatus>().notNull().default("queued"),
    errorKind: text("error_kind").$type<PublishJobErrorKind>(),
    errorMessage: text("error_message"),
    resultUrl: text("result_url"),
    externalId: text("external_id"),
    stepsJson: text("steps_json", { mode: "json" }).$type<string[]>().notNull(),
    deviceId: text("device_id").references(() => extensionDevices.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    lastHeartbeatAt: integer("last_heartbeat_at", { mode: "timestamp_ms" }),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("publish_jobs_project_idx").on(table.projectId),
    index("publish_jobs_status_created_idx").on(table.status, table.createdAt),
    index("publish_jobs_calendar_entry_idx").on(table.calendarEntryId),
    index("publish_jobs_project_platform_idx").on(table.projectId, table.platform),
  ],
);
