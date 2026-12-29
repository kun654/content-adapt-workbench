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
import { ToolRegistry } from "./registry";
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
export { saveMasterDraftTool } from "./save-master-draft";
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

export function createDefaultToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register(getProjectSummaryTool);
  registry.register(saveMasterDraftTool);
  registry.register(saveMemoryTool);
  registry.register(updateMemoryTool);
  registry.register(forgetMemoryTool);
  registry.register(searchMemoriesTool);
  registry.register(updateStylePreferencesTool);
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
  return registry;
}
