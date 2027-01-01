import { sql } from "drizzle-orm";
import { clearUploadRoot, resolveUploadRoot } from "@/lib/assets/storage";
import { getDb } from "@/lib/db";
import { logger } from "@/lib/observability/logger";

/** 按子表在前、父表在后的顺序删除；保留 schema 与 __drizzle_migrations。 */
export const CLEAR_ALL_TABLE_NAMES = [
  "approvals",
  "tool_calls",
  "agent_run_events",
  "usage_ledger",
  "agent_jobs",
  "external_actions",
  "mcp_call_records",
  "mcp_tool_grants",
  "skill_versions",
  "inspiration_items",
  "connector_comments",
  "traffic_records",
  "project_review_advice",
  "memory_versions",
  "memory_entries",
  "agent_runs",
  "connector_comment_batches",
  "connector_sync_batches",
  "comment_insights",
  "publish_jobs",
  "publish_checklists",
  "publish_receipts",
  "calendar_entries",
  "automation_settings",
  "publish_packs",
  "assets",
  "platform_variants",
  "weekly_reports",
  "style_preferences",
  "data_sources",
  "skills",
  "research_tracks",
  "platform_rule_profiles",
  "compliance_rules",
  "connector_tokens",
  "connector_pairing_codes",
  "extension_devices",
  "agent_workers",
  "workbench_settings",
  "model_settings",
  "accounts",
  "content_projects",
] as const;

export type ClearAllDataResult = {
  fileCleanupError: string | null;
};

export async function clearAllData(
  options: { uploadDir?: string } = {},
): Promise<ClearAllDataResult> {
  const db = await getDb();
  db.transaction((tx) => {
    tx.run(sql`DELETE FROM memory_fts`);
    for (const tableName of CLEAR_ALL_TABLE_NAMES) {
      tx.run(sql.raw(`DELETE FROM "${tableName}"`));
    }
  });

  let fileCleanupError: string | null = null;
  try {
    await clearUploadRoot(resolveUploadRoot(options.uploadDir));
  } catch {
    logger.warn("data_clear_uploads_failed", { reason: "uploads_cleanup_failed" });
    fileCleanupError = "数据已清空，但上传文件清理失败，请手动检查 data/uploads 目录。";
  }
  return { fileCleanupError };
}
