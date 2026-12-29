import { z } from "zod";
import { updateProjectMasterDraft } from "@/lib/projects/service";
import { projectSchema } from "@/lib/projects/validation";
import { ToolExecutionError, type ToolDefinition } from "./registry";

const saveMasterDraftSchema = z.object({
  projectId: z
    .string({ error: "缺少项目 ID" })
    .trim()
    .min(1, { error: "项目 ID 不能为空" }),
  title: projectSchema.shape.title,
  body: projectSchema.shape.body,
});

export const saveMasterDraftTool: ToolDefinition<typeof saveMasterDraftSchema> = {
  name: "save_master_draft",
  description:
    "把改写后的母稿标题和正文保存为当前内容项目的母稿。会修改项目数据，需要审批保护；只能修改当前运行上下文指定的项目。",
  riskLevel: "write",
  schema: saveMasterDraftSchema,
  async execute(input, context) {
    if (input.projectId !== context.projectId) {
      throw new ToolExecutionError(
        "project_out_of_scope",
        "只能修改当前运行上下文指定的项目。",
      );
    }
    const updated = await updateProjectMasterDraft(input.projectId, {
      title: input.title,
      body: input.body,
    });
    if (!updated) {
      throw new ToolExecutionError("project_not_found", "项目不存在。");
    }
    return {
      id: updated.id,
      title: updated.title,
      body: updated.body,
      updatedAt: updated.updatedAt.toISOString(),
    };
  },
};
