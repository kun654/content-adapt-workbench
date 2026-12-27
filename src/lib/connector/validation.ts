import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { isHttpUrl, normalizeHttpLink } from "@/lib/shared/links";
import { isValidDateKey } from "@/lib/shared/time";
import {
  CONNECTOR_BATCH_TRIGGERS,
  CONNECTOR_ERROR_KINDS,
  type ConnectorBatchPayload,
  type TrafficRecordInput,
} from "./types";

const MAX_LINK_LENGTH = 2048;

const dateTimeStringSchema = z
  .string({ error: "时间格式不正确" })
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    error: "时间格式不正确",
  });

const trafficRecordInputSchema = z.object({
  statDate: z
    .string({ error: "统计日期格式不正确" })
    .trim()
    .refine((value) => isValidDateKey(value), {
      error: "统计日期格式不正确",
    }),
  externalId: z.string().trim().min(1).max(200).optional().nullable(),
  title: z.string({ error: "作品标题不能为空" }).trim().min(1).max(500),
  link: z
    .string()
    .trim()
    .max(MAX_LINK_LENGTH)
    .refine((value) => value === "" || isHttpUrl(value), {
      error: "作品链接必须是 http/https 开头的有效 URL",
    })
    .optional()
    .nullable(),
  publishedAt: dateTimeStringSchema.optional().nullable(),
  views: z.number().int().min(0).max(1_000_000_000),
  likes: z.number().int().min(0).max(1_000_000_000),
  comments: z.number().int().min(0).max(1_000_000_000),
  shares: z.number().int().min(0).max(1_000_000_000),
  favorites: z.number().int().min(0).max(1_000_000_000).optional().nullable(),
  followerDelta: z
    .number()
    .int()
    .min(-1_000_000_000)
    .max(1_000_000_000)
    .optional()
    .nullable(),
  raw: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const connectorBatchPayloadSchema = z.object({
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
  records: z.array(trafficRecordInputSchema).max(10_000),
});

export function parseConnectorBatchPayload(input: unknown): ConnectorBatchPayload {
  const parsed = connectorBatchPayloadSchema.safeParse(input);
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
  if (data.status !== "succeeded" && data.records.length > 0) {
    throw new Error("失败批次不能包含流量记录");
  }
  return {
    ...data,
    errorKind: data.errorKind ?? null,
    errorMessage: data.errorMessage ?? null,
    records: data.records.map(
      (record): TrafficRecordInput => ({
        statDate: record.statDate,
        externalId: record.externalId ?? null,
        title: record.title,
        link: record.link ? (normalizeHttpLink(record.link) ?? null) : null,
        publishedAt: record.publishedAt ?? null,
        views: record.views,
        likes: record.likes,
        comments: record.comments,
        shares: record.shares,
        favorites: record.favorites ?? null,
        followerDelta: record.followerDelta ?? null,
        raw: record.raw ?? null,
      }),
    ),
  };
}

export function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) {
    return "请求数据格式不正确";
  }
  const path = first.path.length > 0 ? `${first.path.join(".")}：` : "";
  return `${path}${first.message}`;
}
