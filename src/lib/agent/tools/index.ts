import {
  buildPublishPackTool,
  checkComplianceTool,
  checkPlatformSpecTool,
  generatePlatformVariantsTool,
  listProjectAssetsTool,
  regeneratePlatformVariantTool,
  selectTitleTool,
  updateVariantTool,
} from "./content";
import { getProjectSummaryTool } from "./get-project-summary";
import {
  forgetMemoryTool,
  saveMemoryTool,
  searchMemoriesTool,
  updateMemoryTool,
  updateStylePreferencesTool,
} from "./memory";
import {
  listScheduleTool,
  schedulePublishTool,
  updateProjectStatusTool,
  updatePublishReceiptTool,
} from "./publish";
import {
  generateWeeklyReportTool,
  getTrafficSummaryTool,
} from "./report";
import {
  listRecentCommentsTool,
  summarizeCommentsTool,
} from "./comments";
import {
  listInspirationItemsTool,
  parsePublicWorkLinkTool,
  saveInspirationItemTool,
  searchTopicLeadsTool,
} from "./research";
import { registerMcpTools } from "./mcp";
import { ToolRegistry } from "./registry";
import { getProjectReviewTool } from "./review";
import { saveMasterDraftTool } from "./save-master-draft";

export { getProjectSummaryTool } from "./get-project-summary";
export {
  buildPublishPackTool,
  checkComplianceTool,
  checkPlatformSpecTool,
  generatePlatformVariantsTool,
  listProjectAssetsTool,
  regeneratePlatformVariantTool,
  selectTitleTool,
  updateVariantTool,
} from "./content";
export {
  forgetMemoryTool,
  saveMemoryTool,
  searchMemoriesTool,
  updateMemoryTool,
  updateStylePreferencesTool,
} from "./memory";
export {
  listScheduleTool,
  schedulePublishTool,
  updateProjectStatusTool,
  updatePublishReceiptTool,
} from "./publish";
export { generateWeeklyReportTool, getTrafficSummaryTool } from "./report";
export {
  listInspirationItemsTool,
  parsePublicWorkLinkTool,
  saveInspirationItemTool,
  searchTopicLeadsTool,
} from "./research";
export { saveMasterDraftTool } from "./save-master-draft";
export { listRecentCommentsTool, summarizeCommentsTool } from "./comments";
export { getProjectReviewTool } from "./review";
export { registerMcpTools } from "./mcp";
export {
  TOOL_ERROR_CODES,
  ToolExecutionError,
  ToolRegistry,
  toolErrorResult,
  toolSuccessResult,
  type ToolContext,
  type ToolDefinition,
  type ToolErrorCode,
  type ToolExecutionDecision,
  type ToolExecutionHooks,
  type ToolResultPayload,
  type ToolSummary,
} from "./registry";

function registerConversationTools(registry: ToolRegistry): void {
  registry.register(saveMemoryTool);
  registry.register(updateMemoryTool);
  registry.register(forgetMemoryTool);
  registry.register(searchMemoriesTool);
  registry.register(updateStylePreferencesTool);
}

export function createConversationToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registerConversationTools(registry);
  return registry;
}

export function createDefaultToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register(getProjectSummaryTool);
  registry.register(saveMasterDraftTool);
  registerConversationTools(registry);
  registry.register(generatePlatformVariantsTool);
  registry.register(regeneratePlatformVariantTool);
  registry.register(updateVariantTool);
  registry.register(selectTitleTool);
  registry.register(buildPublishPackTool);
  registry.register(listProjectAssetsTool);
  registry.register(checkPlatformSpecTool);
  registry.register(checkComplianceTool);
  registry.register(schedulePublishTool);
  registry.register(updatePublishReceiptTool);
  registry.register(updateProjectStatusTool);
  registry.register(listScheduleTool);
  registry.register(getTrafficSummaryTool);
  registry.register(generateWeeklyReportTool);
  registry.register(listInspirationItemsTool);
  registry.register(searchTopicLeadsTool);
  registry.register(parsePublicWorkLinkTool);
  registry.register(saveInspirationItemTool);
  registry.register(listRecentCommentsTool);
  registry.register(summarizeCommentsTool);
  registry.register(getProjectReviewTool);
  return registry;
}

export async function createRuntimeToolRegistry(input: {
  db: import("@/lib/db").Database;
  onlyMcpToolNames?: string[];
}): Promise<{ registry: ToolRegistry; mcpToolNames: string[] }> {
  const registry = createDefaultToolRegistry();
  const mcpToolNames = await registerMcpTools(registry, {
    db: input.db,
    onlyMcpToolNames: input.onlyMcpToolNames,
  });
  return { registry, mcpToolNames };
}

export async function createConversationRuntimeToolRegistry(input: {
  db: import("@/lib/db").Database;
  onlyMcpToolNames?: string[];
}): Promise<{ registry: ToolRegistry; mcpToolNames: string[] }> {
  const registry = createConversationToolRegistry();
  const mcpToolNames = await registerMcpTools(registry, {
    db: input.db,
    onlyMcpToolNames: input.onlyMcpToolNames,
  });
  return { registry, mcpToolNames };
}
