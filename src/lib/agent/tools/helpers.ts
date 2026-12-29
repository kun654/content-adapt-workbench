import { ContentHardLimitError } from "@/lib/content/rules/service";
import { ContentNotFoundError, ContentValidationError } from "@/lib/content/service";
import { AssetNotFoundError } from "@/lib/assets/service";
import { PublishNotFoundError, PublishValidationError } from "@/lib/publish/types";
import { AiError, ModelConfigError } from "@/lib/ai";
import {
  toWorkbenchAiErrorMessage,
  WorkbenchAiError,
} from "@/lib/workbench-ai";
import { getProject } from "@/lib/projects/service";
import { ResearchError } from "@/lib/research/errors";
import { ReviewNotFoundError, ReviewValidationError } from "@/lib/review";
import { ToolExecutionError, type ToolContext } from "./registry";

export async function assertProjectInScope(
  projectId: string,
  context: ToolContext,
): Promise<void> {
  if (projectId !== context.projectId) {
    throw new ToolExecutionError(
      "project_out_of_scope",
      "只能操作当前运行上下文指定的项目。",
    );
  }
  const project = await getProject(projectId);
  if (!project) {
    throw new ToolExecutionError("project_not_found", "项目不存在。");
  }
}

export function mapToolError(error: unknown): never {
  if (error instanceof ToolExecutionError) {
    throw error;
  }
  if (error instanceof ContentHardLimitError) {
    throw new ToolExecutionError("validation_error", error.message, {
      violations: error.violations,
    });
  }
  if (error instanceof ContentValidationError) {
    throw new ToolExecutionError("validation_error", error.message, {
      fieldErrors: error.fieldErrors,
    });
  }
  if (error instanceof PublishValidationError) {
    throw new ToolExecutionError("validation_error", error.message, {
      fieldErrors: error.fieldErrors,
    });
  }
  if (error instanceof ResearchError) {
    throw new ToolExecutionError(
      error.code === "validation_error" || error.code === "conflict"
        ? "validation_error"
        : "tool_error",
      error.message,
    );
  }
  if (error instanceof ReviewValidationError) {
    throw new ToolExecutionError("validation_error", error.message);
  }
  if (error instanceof ReviewNotFoundError) {
    throw new ToolExecutionError("tool_error", error.message);
  }
  if (error instanceof WorkbenchAiError) {
    throw new ToolExecutionError(
      error.code === "validation_error" ? "validation_error" : "tool_error",
      error.message,
    );
  }
  if (error instanceof ModelConfigError || error instanceof AiError) {
    throw new ToolExecutionError("tool_error", toWorkbenchAiErrorMessage(error));
  }
  if (
    error instanceof ContentNotFoundError ||
    error instanceof PublishNotFoundError ||
    error instanceof AssetNotFoundError
  ) {
    throw new ToolExecutionError("tool_error", error.message);
  }
  throw error;
}
