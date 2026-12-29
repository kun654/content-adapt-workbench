import { z } from "zod";
import { getProject } from "@/lib/projects/service";
import { ToolExecutionError, type ToolDefinition } from "./registry";

const getProjectSummarySchema = z.object({
  projectId: z
    .string({ error: "缺少项目 ID" })
    .min(1, { error: "项目 ID 不能为空" }),
});

export const getProjectSummaryTool: ToolDefinition<typeof getProjectSummarySchema> = {
  name: "get_project_summary",
  description:
    "读取当前运行指定内容项目的概况（标题、状态、正文与更新时间）。只能读取当前运行上下文中的项目。",
  riskLevel: "read",
  schema: getProjectSummarySchema,
  async execute(input, context) {
    if (input.projectId !== context.projectId) {
      throw new ToolExecutionError(
        "project_out_of_scope",
        "只能读取当前运行上下文指定的项目。",
      );
    }
    const project = await getProject(input.projectId);
    if (!project) {
      throw new ToolExecutionError("project_not_found", "项目不存在。");
    }
    return {
      id: project.id,
      title: project.title,
      status: project.status,
      body: project.body,
      updatedAt: project.updatedAt.toISOString(),
    };
  },
};
