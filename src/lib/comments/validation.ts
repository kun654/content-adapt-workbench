import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import {
  CONNECTOR_BATCH_TRIGGERS,
  CONNECTOR_ERROR_KINDS,
  type ConnectorBatchTrigger,
  type ConnectorErrorKind,
} from "@/lib/connector/types";
import type { CommentBatchPayload, CommentInput } from "./types";

const MAX_METRIC = 1_000_000_000;

const dateTimeStringSchema = z
  .string({ error: "时间格式不正确" })
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    error: "时间格式不正确",
  });

const nullableMetricSchema = z
  .number({ error: "数量必须是整数" })
  .int({ error: "数量必须是整数" })
  .min(0, { error: "数量不能小于 0" })
  .max(MAX_METRIC, { error: "数量超出范围" })
  .optional()
  .nullable();

const commentInputSchema = z.object({
  commentId: z
    .string({ error: "评论 ID 不能为空" })
    .trim()
    .min(1, { error: "评论 ID 不能为空" })
    .max(200, { error: "评论 ID 过长" }),
  workExternalId: z
    .string({ error: "作品 ID 不能为空" })
    .trim()
    .min(1, { error: "作品 ID 不能为空" })
    .max(200, { error: "作品 ID 过长" }),
  workTitle: z
    .string({ error: "作品标题不能为空" })
    .trim()
    .min(1, { error: "作品标题不能为空" })
    .max(500, { error: "作品标题不能超过 500 字" }),
  authorName: z
    .string({ error: "评论作者不能为空" })
    .trim()
    .min(1, { error: "评论作者不能为空" })
    .max(100, { error: "评论作者不能超过 100 字" }),
  content: z
    .string({ error: "评论正文不能为空" })
    .trim()
    .min(1, { error: "评论正文不能为空" })
    .max(2000, { error: "评论正文不能超过 2000 字" }),
  likeCount: nullableMetricSchema,
  replyCount: nullableMetricSchema,
  commentedAt: dateTimeStringSchema.optional().nullable(),
  raw: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const commentBatchPayloadSchema = z.object({
  batchId: z.string().uuid({ error: "批次 ID 无效" }),
  platform: z.enum(PLATFORM_IDS, { error: "不支持的平台" }),
  adapterVersion: z.string().trim().min(1).max(64),
  trigger: z.enum(CONNECTOR_BATCH_TRIGGERS, { error: "触发方式无效" }),
  status: z.enum(["succeeded", "failed", "login_required"], {
    error: "批次状态无效",
  }),
  startedAt: dateTimeStringSchema,
  finishedAt: dateTimeStringSchema,
  errorKind: z.enum(CONNECTOR_ERROR_KINDS, { error: "错误类型无效" }).optional().nullable(),
  errorMessage: z.string().trim().max(1000).optional().nullable(),
  comments: z.array(commentInputSchema).max(5000, { error: "单批次评论数量过多" }),
});

function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) {
    return "请求数据格式不正确";
  }
  const path = first.path.length > 0 ? `${first.path.join(".")}：` : "";
  return `${path}${first.message}`;
}

export function parseCommentBatchPayload(input: unknown): CommentBatchPayload {
  const parsed = commentBatchPayloadSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(formatZodError(parsed.error));
  }
  const data = parsed.data;
  if (Date.parse(data.finishedAt) < Date.parse(data.startedAt)) {
    throw new Error("结束时间不能早于开始时间");
  }
  if (data.status === "succeeded") {
    if (data.errorKind || data.errorMessage) {
      throw new Error("成功批次不应包含错误信息");
    }
  } else if (!data.errorKind || !data.errorMessage) {
    throw new Error("失败批次必须包含错误类型与中文错误信息");
  }
  if (data.status === "login_required" && data.errorKind !== "login_required") {
    throw new Error("需重新登录批次的错误类型必须是 login_required");
  }
  if (data.status === "failed" && data.errorKind === "login_required") {
    throw new Error("登录过期批次的状态应为 login_required");
  }
  if (data.status !== "succeeded" && data.comments.length > 0) {
    throw new Error("失败批次不能包含评论记录");
  }
  return {
    ...data,
    trigger: data.trigger as ConnectorBatchTrigger,
    errorKind: (data.errorKind ?? null) as ConnectorErrorKind | null,
    errorMessage: data.errorMessage ?? null,
    comments: data.comments.map(
      (comment): CommentInput => ({
        commentId: comment.commentId,
        workExternalId: comment.workExternalId,
        workTitle: comment.workTitle,
        authorName: comment.authorName,
        content: comment.content,
        likeCount: comment.likeCount ?? null,
        replyCount: comment.replyCount ?? null,
        commentedAt: comment.commentedAt ?? null,
        raw: comment.raw ?? null,
      }),
    ),
  };
}
