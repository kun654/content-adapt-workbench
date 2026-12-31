import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { projectIdSchema } from "@/lib/projects/validation";
import { isHttpUrl } from "@/lib/shared/links";
import { parseDateTimeInput } from "@/lib/shared/time";
import {
  PROJECT_STATUSES,
  RECEIPT_SOURCES,
  RECEIPT_STATUSES,
  type PublishFieldErrors,
} from "./types";

export const MAX_RECEIPT_LINK_LENGTH = 2048;

const platformSchema = z.enum(PLATFORM_IDS, { error: "不支持的平台" });
const entryIdSchema = z.string().uuid({ error: "排期 ID 无效" });


const scheduledAtSchema = z
  .string({ error: "请选择计划时间" })
  .trim()
  .min(1, { error: "请选择计划时间" })
  .refine((value) => parseDateTimeInput(value) !== null, {
    error: "计划时间格式不正确",
  });

const optionalPublishedAtSchema = z
  .string({ error: "发布时间格式不正确" })
  .trim()
  .optional()
  .default("")
  .refine((value) => value === "" || parseDateTimeInput(value) !== null, {
    error: "发布时间格式不正确",
  });

const linkSchema = z
  .string({ error: "发布链接格式不正确" })
  .trim()
  .optional()
  .default("")
  .refine((value) => value.length <= MAX_RECEIPT_LINK_LENGTH, {
    error: `发布链接不能超过 ${MAX_RECEIPT_LINK_LENGTH} 个字符`,
  })
  .refine((value) => value === "" || isHttpUrl(value), {
    error: "发布链接必须是 http/https 开头的有效 URL",
  });

export const calendarEntryInputSchema = z.object({
  projectId: projectIdSchema,
  platform: platformSchema,
  scheduledAt: scheduledAtSchema,
  autoPublish: z.boolean().optional(),
});

export const calendarEntriesInputSchema = z.object({
  projectId: projectIdSchema,
  platforms: z
    .array(platformSchema, { error: "不支持的平台" })
    .min(1, { error: "至少选择一个发布平台" }),
  scheduledAt: scheduledAtSchema,
  autoPublish: z.boolean().optional(),
});

export const calendarEntryUpdateSchema = z.object({
  id: entryIdSchema,
  scheduledAt: scheduledAtSchema,
});

export const calendarEntryDeleteSchema = z.object({
  id: entryIdSchema,
});

export const receiptStatusSchema = z.enum(RECEIPT_STATUSES, { error: "发布结果状态无效" });
export const receiptSourceSchema = z.enum(RECEIPT_SOURCES, { error: "发布结果来源无效" });

export const receiptInputSchema = z.object({
  projectId: projectIdSchema,
  platform: platformSchema,
  status: receiptStatusSchema,
  publishedAt: optionalPublishedAtSchema,
  link: linkSchema,
  source: receiptSourceSchema.optional(),
});

export const updateProjectStatusSchema = z.object({
  projectId: projectIdSchema,
  status: z.enum(PROJECT_STATUSES, { error: "项目状态无效" }),
});

const FIELD_KEYS: (keyof PublishFieldErrors)[] = [
  "projectId",
  "platform",
  "platforms",
  "autoPublish",
  "scheduledAt",
  "id",
  "status",
  "publishedAt",
  "link",
  "source",
];

export function toPublishFieldErrors(error: z.ZodError): PublishFieldErrors {
  const errors: PublishFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && FIELD_KEYS.includes(key as keyof PublishFieldErrors)) {
      const field = key as keyof PublishFieldErrors;
      if (!errors[field]) {
        errors[field] = issue.message;
      }
    }
  }
  return errors;
}
