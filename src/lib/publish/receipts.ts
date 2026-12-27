import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { contentProjects, publishReceipts } from "@/lib/db/schema";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { parseDateTimeInput } from "@/lib/shared/time";
import { receiptInputSchema, toPublishFieldErrors } from "./validation";
import {
  PublishNotFoundError,
  PublishValidationError,
  type ProjectReceipt,
  type ReceiptSource,
  type ReceiptStatus,
} from "./types";

const receiptColumns = {
  id: publishReceipts.id,
  projectId: publishReceipts.projectId,
  platform: publishReceipts.platform,
  status: publishReceipts.status,
  publishedAt: publishReceipts.publishedAt,
  link: publishReceipts.link,
  source: publishReceipts.source,
  updatedAt: publishReceipts.updatedAt,
};

type ReceiptRow = {
  id: string;
  projectId: string;
  platform: string;
  status: string;
  publishedAt: Date | null;
  link: string | null;
  source: string;
  updatedAt: Date;
};

function toReceiptView(
  projectId: string,
  platform: string,
  row?: ReceiptRow,
): ProjectReceipt {
  if (!row) {
    return {
      id: null,
      projectId,
      platform,
      status: "pending",
      publishedAt: null,
      link: null,
      source: "manual",
      updatedAt: null,
    };
  }
  return {
    id: row.id,
    projectId,
    platform,
    status: row.status as ReceiptStatus,
    publishedAt: row.publishedAt,
    link: row.link,
    source: row.source as ReceiptSource,
    updatedAt: row.updatedAt,
  };
}

function parseReceiptInput(input: unknown) {
  const parsed = receiptInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new PublishValidationError(toPublishFieldErrors(parsed.error));
  }
  const publishedAtRaw = parsed.data.publishedAt;
  let publishedAt: Date | null = null;
  if (publishedAtRaw) {
    publishedAt = parseDateTimeInput(publishedAtRaw);
    if (!publishedAt) {
      throw new PublishValidationError({ publishedAt: "发布时间格式不正确" });
    }
  }
  const status = parsed.data.status;
  return {
    projectId: parsed.data.projectId,
    platform: parsed.data.platform,
    status,
    publishedAt: status === "pending" ? null : publishedAt,
    link: status === "pending" ? null : parsed.data.link || null,
    source: (parsed.data.source ?? "manual") as ReceiptSource,
  };
}

export async function upsertPublishReceipt(input: unknown): Promise<ProjectReceipt> {
  const data = parseReceiptInput(input);
  const project = await getProject(data.projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }

  const db = await getDb();
  const now = new Date();
  const [row] = await db
    .insert(publishReceipts)
    .values({
      id: randomUUID(),
      projectId: data.projectId,
      platform: data.platform,
      status: data.status,
      publishedAt: data.publishedAt,
      link: data.link,
      source: data.source,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [publishReceipts.projectId, publishReceipts.platform],
      set: {
        status: data.status,
        publishedAt: data.publishedAt,
        link: data.link,
        source: data.source,
        updatedAt: now,
      },
    })
    .returning(receiptColumns);
  return toReceiptView(data.projectId, data.platform, row);
}

export async function listProjectReceipts(projectId: string): Promise<ProjectReceipt[]> {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new PublishValidationError({ projectId: "项目 ID 无效" });
  }
  const project = await getProject(projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }
  const db = await getDb();
  const rows = await db
    .select(receiptColumns)
    .from(publishReceipts)
    .where(eq(publishReceipts.projectId, projectId));
  const byPlatform = new Map(rows.map((row) => [row.platform, row]));
  return PLATFORM_IDS.map((platform) =>
    toReceiptView(projectId, platform, byPlatform.get(platform)),
  );
}

export type PublishedReceiptRecord = {
  projectId: string;
  projectTitle: string;
  platform: string;
  status: ReceiptStatus;
  publishedAt: Date;
  link: string | null;
};

export async function listPublishedReceiptsInRange(range: {
  start: Date;
  end: Date;
}): Promise<PublishedReceiptRecord[]> {
  const db = await getDb();
  const rows = await db
    .select({
      projectId: publishReceipts.projectId,
      projectTitle: contentProjects.title,
      platform: publishReceipts.platform,
      status: publishReceipts.status,
      publishedAt: publishReceipts.publishedAt,
      link: publishReceipts.link,
    })
    .from(publishReceipts)
    .innerJoin(contentProjects, eq(contentProjects.id, publishReceipts.projectId))
    .where(
      and(
        gte(publishReceipts.publishedAt, range.start),
        lt(publishReceipts.publishedAt, range.end),
      ),
    )
    .orderBy(asc(publishReceipts.publishedAt));
  return rows
    .filter((row): row is typeof row & { publishedAt: Date } => row.publishedAt !== null)
    .map((row) => ({
      ...row,
      status: row.status as ReceiptStatus,
    }));
}

export async function markPlatformPublished(
  projectId: string,
  platform: string,
  now = new Date(),
): Promise<ProjectReceipt> {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new PublishValidationError({ projectId: "项目 ID 无效" });
  }
  const db = await getDb();
  const [existing] = await db
    .select(receiptColumns)
    .from(publishReceipts)
    .where(
      and(
        eq(publishReceipts.projectId, projectId),
        eq(publishReceipts.platform, platform),
      ),
    )
    .limit(1);
  return upsertPublishReceipt({
    projectId,
    platform,
    status: "published",
    publishedAt: now.toISOString(),
    link: existing?.link ?? "",
    source: "manual",
  });
}
