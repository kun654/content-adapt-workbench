import { getDb } from "@/lib/db";
import {
  agentJobs,
  agentRunEvents,
  agentRuns,
  approvals,
  assets,
  calendarEntries,
  commentInsights,
  complianceRules,
  connectorCommentBatches,
  connectorComments,
  connectorSyncBatches,
  contentProjects,
  dataSources,
  externalActions,
  inspirationItems,
  mcpCallRecords,
  mcpToolGrants,
  memoryEntries,
  memoryVersions,
  platformRuleProfiles,
  platformVariants,
  projectReviewAdvice,
  publishChecklists,
  publishJobs,
  publishPacks,
  publishReceipts,
  researchTracks,
  skillVersions,
  skills,
  stylePreferences,
  toolCalls,
  trafficRecords,
  usageLedger,
  weeklyReports,
} from "@/lib/db/schema";
import { parseStoredConfig, redactMcpMessage } from "@/lib/mcp/config";
import { getPublicModelSettings } from "@/lib/settings/model-settings";
import { getWorkbenchSettings } from "@/lib/settings/workbench-settings";

export const DATA_EXPORT_FORMAT = "content-adapt-workbench-export";
export const DATA_EXPORT_VERSION = 1;

function sanitizeDataSource(row: typeof dataSources.$inferSelect) {
  const { configJson, ...rest } = row;
  let config: {
    transport: "stdio";
    command: string;
    args: string[];
    envKeys: string[];
  } | null = null;
  let lastError = row.lastError;
  try {
    const parsed = parseStoredConfig(configJson);
    config = {
      transport: parsed.transport,
      command: parsed.command,
      args: parsed.args,
      envKeys: Object.keys(parsed.env).sort(),
    };
    if (row.lastError) {
      lastError = redactMcpMessage(row.lastError, parsed);
    }
  } catch {
    lastError = null;
  }
  return { ...rest, config, lastError };
}

export async function exportLocalData(now: Date = new Date()) {
  const db = await getDb();
  const settings = getWorkbenchSettings(db);
  const modelSettingsPublic = getPublicModelSettings(db);
  const scope = settings.exportScope;
  const [
    projects,
    variants,
    assetRows,
    packs,
    jobRows,
    checklists,
    ruleProfiles,
    compliance,
    calendar,
    receipts,
    syncBatches,
    commentBatches,
    comments,
    insights,
    reviewAdvice,
    reports,
    runs,
    jobs,
    events,
    calls,
    approvalRows,
    usage,
    preferences,
    memories,
    memoryHistory,
    traffic,
    skillRows,
    skillHistory,
    sourceRows,
    grants,
    callRecords,
    actions,
    tracks,
    inspirations,
  ] = await Promise.all([
    db.select().from(contentProjects),
    db.select().from(platformVariants),
    db.select().from(assets),
    db.select().from(publishPacks),
    db.select().from(publishJobs),
    db.select().from(publishChecklists),
    db.select().from(platformRuleProfiles),
    db.select().from(complianceRules),
    db.select().from(calendarEntries),
    db.select().from(publishReceipts),
    db.select().from(connectorSyncBatches),
    db.select().from(connectorCommentBatches),
    db.select().from(connectorComments),
    db.select().from(commentInsights),
    db.select().from(projectReviewAdvice),
    db.select().from(weeklyReports),
    db.select().from(agentRuns),
    db.select().from(agentJobs),
    db.select().from(agentRunEvents),
    db.select().from(toolCalls),
    db.select().from(approvals),
    db.select().from(usageLedger),
    db.select().from(stylePreferences),
    db.select().from(memoryEntries),
    db.select().from(memoryVersions),
    db.select().from(trafficRecords),
    db.select().from(skills),
    db.select().from(skillVersions),
    db.select().from(dataSources),
    db.select().from(mcpToolGrants),
    db.select().from(mcpCallRecords),
    db.select().from(externalActions),
    db.select().from(researchTracks),
    db.select().from(inspirationItems),
  ]);

  const settingsExport = scope.prefs
    ? {
        // 仅导出非敏感工作台设置；模型 API Key 永不进入导出。
        assistant: settings.assistant,
        sync: settings.sync,
        exportScope: settings.exportScope,
        autoBackup: settings.autoBackup,
        model: {
          provider: modelSettingsPublic.provider,
          providerLabel: modelSettingsPublic.providerLabel,
          modelName: modelSettingsPublic.modelName,
          baseUrl: modelSettingsPublic.baseUrl,
          apiKeyConfigured: modelSettingsPublic.apiKeyConfigured,
          valid: modelSettingsPublic.valid,
        },
      }
    : undefined;

  return {
    format: DATA_EXPORT_FORMAT,
    version: DATA_EXPORT_VERSION,
    exportedAt: now.toISOString(),
    data: {
      projects: scope.content ? projects : [],
      platformVariants: scope.content ? variants : [],
      assets: scope.content ? assetRows : [],
      publishPacks: scope.content ? packs : [],
      publishChecklists: scope.content ? checklists : [],
      platformRuleProfiles: ruleProfiles,
      complianceRules: compliance,
      calendarEntries: scope.schedule ? calendar : [],
      publishReceipts: scope.schedule ? receipts : [],
      publishJobs: scope.schedule ? jobRows : [],
      connectorSyncBatches: scope.data ? syncBatches : [],
      connectorCommentBatches: scope.data ? commentBatches : [],
      connectorComments: scope.data ? comments : [],
      commentInsights: scope.data ? insights : [],
      projectReviewAdvice: scope.data ? reviewAdvice : [],
      weeklyReports: scope.data ? reports : [],
      agentRuns: runs,
      agentJobs: jobs,
      agentRunEvents: events,
      toolCalls: calls,
      approvals: approvalRows,
      usageLedger: usage,
      stylePreferences: preferences,
      memoryEntries: memories,
      memoryVersions: memoryHistory,
      trafficRecords: scope.data ? traffic : [],
      skills: skillRows,
      skillVersions: skillHistory,
      dataSources: sourceRows.map(sanitizeDataSource),
      mcpToolGrants: grants,
      mcpCallRecords: callRecords,
      externalActions: actions,
      researchTracks: tracks,
      inspirationItems: inspirations,
      ...(settingsExport ? { settings: settingsExport } : {}),
    },
  };
}

export type LocalDataExport = Awaited<ReturnType<typeof exportLocalData>>;
