import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import {
  PublishNotFoundError,
  PublishValidationError,
  type ProjectReceipt,
} from "@/lib/publish/types";
import { isHttpUrl } from "@/lib/shared/links";
import { parseDateTimeInput } from "@/lib/shared/time";
import { ConnectorValidationError } from "./types";

const connectorReceiptSchema = z.object({
  projectId: z.uuid({ error: "项目 ID 无效" }),
  platform: z.enum(PLATFORM_IDS, { error: "不支持的平台" }),
  status: z.literal("published", { error: "连接器回执状态必须为已发布" }),
  source: z.literal("connector", { error: "连接器回执来源必须为 connector" }),
  publishedAt: z.string().nullable().optional(),
  link: z.string().nullable().optional(),
});

export async function recordConnectorReceipt(input: unknown): Promise<ProjectReceipt> {
  const parsed = connectorReceiptSchema.safeParse(input);
  if (!parsed.success) {
    throw new ConnectorValidationError(
      parsed.error.issues.map((issue) => issue.message).join("；") || "回执数据格式不正确",
      parsed.error.issues.map((issue) => issue.message),
    );
  }
  const { projectId, platform, status, source, publishedAt, link } = parsed.data;
  let normalizedPublishedAt = "";
  if (publishedAt) {
    const date = parseDateTimeInput(publishedAt);
    if (!date) {
      throw new ConnectorValidationError("回执发布时间格式不正确");
    }
    normalizedPublishedAt = date.toISOString();
  }
  const normalizedLink = link?.trim() ?? "";
  if (normalizedLink && !isHttpUrl(normalizedLink)) {
    throw new ConnectorValidationError("回执发布链接必须是 http/https 开头的有效 URL");
  }
  try {
    return await upsertPublishReceipt({
      projectId,
      platform,
      status,
      source,
      publishedAt: normalizedPublishedAt,
      link: normalizedLink,
    });
  } catch (error) {
    if (error instanceof PublishValidationError) {
      throw new ConnectorValidationError(
        Object.values(error.fieldErrors).filter(Boolean).join("；") || error.message,
      );
    }
    if (error instanceof PublishNotFoundError) {
      throw new ConnectorValidationError(error.message);
    }
    throw error;
  }
}
