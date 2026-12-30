"use server";

import { revalidatePath } from "next/cache";
import {
  ReviewNotFoundError,
  ReviewValidationError,
} from "@/lib/review";
import { projectIdSchema } from "@/lib/projects/validation";
import { fieldText } from "@/lib/shared/forms";
import { generateProjectReviewAdviceWithAi } from "@/lib/workbench-ai";

export type ProjectReviewActionState = {
  ok?: boolean;
  message?: string;
};

export async function generateProjectReviewAdviceAction(
  _previousState: ProjectReviewActionState | undefined,
  formData: FormData,
): Promise<ProjectReviewActionState> {
  const projectId = fieldText(formData, "projectId");
  if (!projectIdSchema.safeParse(projectId).success) {
    return { ok: false, message: "项目 ID 无效。" };
  }
  try {
    const result = await generateProjectReviewAdviceWithAi(projectId);
    if (result.status === "fallback") {
      return { ok: false, message: result.error };
    }
    revalidatePath(`/projects/${projectId}`);
    return {
      ok: true,
      message: `已生成 AI 检查建议（模型：${result.review.aiAdvice?.model ?? "unknown"}）。`,
    };
  } catch (error) {
    if (error instanceof ReviewValidationError || error instanceof ReviewNotFoundError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "生成 AI 检查建议失败，请稍后重试。" };
  }
}
