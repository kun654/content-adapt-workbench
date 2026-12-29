import { z } from "zod";
import { getProjectReview } from "@/lib/review";
import { mapToolError } from "./helpers";
import { ToolExecutionError, type ToolDefinition } from "./registry";

const getProjectReviewSchema = z.object({
  projectId: z
    .string({ error: "缺少项目 ID" })
    .min(1, { error: "项目 ID 不能为空" }),
});

const REVIEW_REFERENCE_NOTE =
  "复盘摘要与建议仅作参考，不代表已修改项目内容或已执行任何操作。";

function clip(text: string, max = 120): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export const getProjectReviewTool: ToolDefinition<typeof getProjectReviewSchema> = {
  name: "get_project_review",
  description:
    "读取当前运行上下文内容项目的复盘摘要：平台版本检查摘要、排期、回执、关联流量、评论洞察、灵感来源、确定性建议与已保存的 AI 建议。只读，只能读取当前项目，结果仅作参考。",
  riskLevel: "read",
  schema: getProjectReviewSchema,
  async execute(input, context) {
    if (input.projectId !== context.projectId) {
      throw new ToolExecutionError(
        "project_out_of_scope",
        "只能读取当前运行上下文指定的项目。",
      );
    }
    try {
      const review = await getProjectReview(input.projectId);
      return {
        version: review.version,
        generatedAt: review.generatedAt,
        project: review.project,
        hasAnyData: review.hasAnyData,
        summary: review.summary,
        platforms: review.platforms.map((platform) => ({
          platform: platform.platform,
          displayName: platform.displayName,
          variant: platform.variant
            ? {
                selectedTitle: clip(platform.variant.selectedTitle),
                status: platform.variant.status,
                batch: platform.variant.batch,
                specHardCount: platform.variant.specHardCount,
                specWarningCount: platform.variant.specWarningCount,
                complianceHighCount: platform.variant.complianceHighCount,
                complianceHitCount: platform.variant.complianceHitCount,
              }
            : null,
          scheduleCount: platform.schedule.count,
          receipt: {
            status: platform.receipt.status,
            publishedAt: platform.receipt.publishedAt,
            hasLink: platform.receipt.link !== null,
          },
          traffic: platform.traffic,
          comments: {
            ...platform.comments,
            topicTitles: platform.comments.topicTitles.slice(0, 5).map((title) => clip(title)),
          },
        })),
        suggestions: review.suggestions.map((suggestion) => ({
          ...suggestion,
          detail: clip(suggestion.detail, 300),
        })),
        notes: review.notes,
        inspirations: review.inspirations.map((item) => ({
          id: item.id,
          title: clip(item.title),
          sourceType: item.sourceType,
          status: item.status,
        })),
        aiAdvice: review.aiAdvice
          ? {
              narrative: clip(review.aiAdvice.narrative, 2000),
              suggestions: review.aiAdvice.suggestions.map((item) => clip(item, 300)),
              model: review.aiAdvice.model,
              generatedAt: review.aiAdvice.generatedAt,
            }
          : null,
        note: REVIEW_REFERENCE_NOTE,
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};
