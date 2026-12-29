import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { updateProjectStatus } from "@/lib/publish/inventory";
import { listProjectReceipts, upsertPublishReceipt } from "@/lib/publish/receipts";
import { createCalendarEntry, listProjectCalendarEntries } from "@/lib/publish/schedule";
import { PROJECT_STATUSES, RECEIPT_STATUSES } from "@/lib/publish/types";
import type { ToolDefinition } from "./registry";
import { assertProjectInScope, mapToolError } from "./helpers";

const projectIdSchema = z.string({ error: "缺少项目 ID" }).trim().min(1, { error: "项目 ID 不能为空" });
const platformSchema = z.enum(PLATFORM_IDS, { error: "不支持的平台" });

const schedulePublishSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
    scheduledAt: z.string({ error: "请选择计划时间" }).trim().min(1, { error: "请选择计划时间" }),
  })
  .strict();

const updatePublishReceiptSchema = z
  .object({
    projectId: projectIdSchema,
    platform: platformSchema,
    status: z.enum(RECEIPT_STATUSES, { error: "回执状态无效" }),
    publishedAt: z.string().trim().optional(),
    link: z.string().trim().optional(),
  })
  .strict();

const updateProjectStatusSchema = z
  .object({
    projectId: projectIdSchema,
    status: z.enum(PROJECT_STATUSES, { error: "项目状态无效" }),
  })
  .strict();

const listScheduleSchema = z.object({ projectId: projectIdSchema }).strict();

export const schedulePublishTool: ToolDefinition<typeof schedulePublishSchema> = {
  name: "schedule_publish",
  description:
    "把当前项目指定平台加入发布日历（计划发布时间），复用发布日历领域校验与保存；会写入排期，需要审批。",
  riskLevel: "write",
  schema: schedulePublishSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const entry = await createCalendarEntry({
        projectId: context.projectId,
        platform: input.platform,
        scheduledAt: input.scheduledAt,
      });
      return {
        id: entry.id,
        projectId: entry.projectId,
        platform: entry.platform,
        scheduledAt: entry.scheduledAt.toISOString(),
        createdAt: entry.createdAt.toISOString(),
        updatedAt: entry.updatedAt.toISOString(),
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const updatePublishReceiptTool: ToolDefinition<typeof updatePublishReceiptSchema> = {
  name: "update_publish_receipt",
  description:
    "更新当前项目指定平台的手动发布回执（待发布/已发布/部分发布、发布时间、发布链接）；不接受来源字段，来源固定为手动。会修改数据，需要审批。",
  riskLevel: "write",
  schema: updatePublishReceiptSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const receipt = await upsertPublishReceipt({
        projectId: context.projectId,
        platform: input.platform,
        status: input.status,
        publishedAt: input.publishedAt ?? "",
        link: input.link ?? "",
        source: "manual",
      });
      return {
        id: receipt.id,
        projectId: receipt.projectId,
        platform: receipt.platform,
        status: receipt.status,
        publishedAt: receipt.publishedAt ? receipt.publishedAt.toISOString() : null,
        link: receipt.link,
        source: receipt.source,
        updatedAt: receipt.updatedAt ? receipt.updatedAt.toISOString() : null,
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const updateProjectStatusTool: ToolDefinition<typeof updateProjectStatusSchema> = {
  name: "update_project_status",
  description:
    "更新当前内容项目状态（草稿/待发布/已发布）；状态独立维护，不会因回执自动联动。会修改项目数据，需要审批。",
  riskLevel: "write",
  schema: updateProjectStatusSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const project = await updateProjectStatus({
        projectId: context.projectId,
        status: input.status,
      });
      return {
        id: project.id,
        title: project.title,
        status: project.status,
        updatedAt: project.updatedAt.toISOString(),
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const listScheduleTool: ToolDefinition<typeof listScheduleSchema> = {
  name: "list_schedule",
  description: "只读列出当前项目的发布排期与 4 个平台回执状态。",
  riskLevel: "read",
  schema: listScheduleSchema,
  async execute(input, context) {
    await assertProjectInScope(input.projectId, context);
    try {
      const [entries, receipts] = await Promise.all([
        listProjectCalendarEntries(context.projectId),
        listProjectReceipts(context.projectId),
      ]);
      return {
        entries: entries.map((entry) => ({
          id: entry.id,
          projectId: entry.projectId,
          platform: entry.platform,
          scheduledAt: entry.scheduledAt.toISOString(),
          receiptStatus: entry.receiptStatus,
          receiptPublishedAt: entry.receiptPublishedAt
            ? entry.receiptPublishedAt.toISOString()
            : null,
          receiptLink: entry.receiptLink,
          receiptSource: entry.receiptSource,
        })),
        receipts: receipts.map((receipt) => ({
          id: receipt.id,
          projectId: receipt.projectId,
          platform: receipt.platform,
          status: receipt.status,
          publishedAt: receipt.publishedAt ? receipt.publishedAt.toISOString() : null,
          link: receipt.link,
          source: receipt.source,
          updatedAt: receipt.updatedAt ? receipt.updatedAt.toISOString() : null,
        })),
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};
