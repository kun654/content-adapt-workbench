import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, lt, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { calendarEntries, contentProjects, publishReceipts } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { parseDateTimeInput } from "@/lib/shared/time";
import {
  calendarEntriesInputSchema,
  calendarEntryDeleteSchema,
  calendarEntryInputSchema,
  calendarEntryUpdateSchema,
  toPublishFieldErrors,
} from "./validation";
import {
  PublishNotFoundError,
  PublishValidationError,
  type CalendarEntry,
  type CalendarEntryRecord,
  type ReceiptSource,
  type ReceiptStatus,
} from "./types";

const entryRecordColumns = {
  id: calendarEntries.id,
  projectId: calendarEntries.projectId,
  platform: calendarEntries.platform,
  scheduledAt: calendarEntries.scheduledAt,
  autoPublish: calendarEntries.autoPublish,
  createdAt: calendarEntries.createdAt,
  updatedAt: calendarEntries.updatedAt,
};

const entryViewColumns = {
  ...entryRecordColumns,
  projectTitle: contentProjects.title,
  receiptStatus: publishReceipts.status,
  receiptPublishedAt: publishReceipts.publishedAt,
  receiptLink: publishReceipts.link,
  receiptSource: publishReceipts.source,
};

function parseScheduledAt(value: string): Date {
  const scheduledAt = parseDateTimeInput(value);
  if (!scheduledAt) {
    throw new PublishValidationError({ scheduledAt: "计划时间格式不正确" });
  }
  return scheduledAt;
}

function toCalendarEntry(row: {
  id: string;
  projectId: string;
  platform: string;
  scheduledAt: Date;
  autoPublish: boolean;
  createdAt: Date;
  updatedAt: Date;
  projectTitle: string;
  receiptStatus: string | null;
  receiptPublishedAt: Date | null;
  receiptLink: string | null;
  receiptSource: string | null;
}): CalendarEntry {
  return {
    ...row,
    receiptStatus: (row.receiptStatus ?? "pending") as ReceiptStatus,
    receiptPublishedAt: row.receiptPublishedAt ?? null,
    receiptLink: row.receiptLink ?? null,
    receiptSource: (row.receiptSource ?? "manual") as ReceiptSource,
  };
}

async function queryEntries(where?: SQL): Promise<CalendarEntry[]> {
  const db = await getDb();
  const rows = await db
    .select(entryViewColumns)
    .from(calendarEntries)
    .innerJoin(contentProjects, eq(contentProjects.id, calendarEntries.projectId))
    .leftJoin(
      publishReceipts,
      and(
        eq(publishReceipts.projectId, calendarEntries.projectId),
        eq(publishReceipts.platform, calendarEntries.platform),
      ),
    )
    .where(where)
    .orderBy(asc(calendarEntries.scheduledAt), asc(calendarEntries.id));
  return rows.map(toCalendarEntry);
}

export async function listCalendarEntries(range?: {
  start: Date;
  end: Date;
}): Promise<CalendarEntry[]> {
  const where = range
    ? and(
        gte(calendarEntries.scheduledAt, range.start),
        lt(calendarEntries.scheduledAt, range.end),
      )
    : undefined;
  return queryEntries(where);
}

export async function listProjectCalendarEntries(
  projectId: string,
): Promise<CalendarEntry[]> {
  if (!projectIdSchema.safeParse(projectId).success) {
    throw new PublishValidationError({ projectId: "项目 ID 无效" });
  }
  const project = await getProject(projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }
  return queryEntries(eq(calendarEntries.projectId, projectId));
}

export async function createCalendarEntry(input: unknown): Promise<CalendarEntryRecord> {
  const parsed = calendarEntryInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new PublishValidationError(toPublishFieldErrors(parsed.error));
  }
  const scheduledAt = parseScheduledAt(parsed.data.scheduledAt);
  const project = await getProject(parsed.data.projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }

  const db = await getDb();
  const now = new Date();
  const [row] = await db
    .insert(calendarEntries)
    .values({
      id: randomUUID(),
      projectId: parsed.data.projectId,
      platform: parsed.data.platform,
      scheduledAt,
      autoPublish: parsed.data.autoPublish ?? false,
      createdAt: now,
      updatedAt: now,
    })
    .returning(entryRecordColumns);
  return row;
}

export async function createCalendarEntries(input: unknown): Promise<CalendarEntryRecord[]> {
  const parsed = calendarEntriesInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new PublishValidationError(toPublishFieldErrors(parsed.error));
  }
  const scheduledAt = parseScheduledAt(parsed.data.scheduledAt);
  const project = await getProject(parsed.data.projectId);
  if (!project) {
    throw new PublishNotFoundError("项目不存在");
  }
  const platforms = Array.from(new Set(parsed.data.platforms));
  const db = await getDb();
  const now = new Date();
  const autoPublish = parsed.data.autoPublish ?? false;
  const rows: CalendarEntryRecord[] = [];
  for (const platform of platforms) {
    const [row] = await db
      .insert(calendarEntries)
      .values({
        id: randomUUID(),
        projectId: parsed.data.projectId,
        platform,
        scheduledAt,
        autoPublish,
        createdAt: now,
        updatedAt: now,
      })
      .returning(entryRecordColumns);
    rows.push(row);
  }
  return rows;
}

export async function updateCalendarEntry(input: unknown): Promise<CalendarEntryRecord> {
  const parsed = calendarEntryUpdateSchema.safeParse(input);
  if (!parsed.success) {
    throw new PublishValidationError(toPublishFieldErrors(parsed.error));
  }
  const scheduledAt = parseScheduledAt(parsed.data.scheduledAt);
  const db = await getDb();
  const [row] = await db
    .update(calendarEntries)
    .set({ scheduledAt, updatedAt: new Date() })
    .where(eq(calendarEntries.id, parsed.data.id))
    .returning(entryRecordColumns);
  if (!row) {
    throw new PublishNotFoundError("排期不存在");
  }
  return row;
}

export async function deleteCalendarEntry(id: string): Promise<CalendarEntryRecord> {
  const parsed = calendarEntryDeleteSchema.safeParse({ id });
  if (!parsed.success) {
    throw new PublishValidationError(toPublishFieldErrors(parsed.error));
  }
  const db = await getDb();
  const [row] = await db
    .delete(calendarEntries)
    .where(eq(calendarEntries.id, parsed.data.id))
    .returning(entryRecordColumns);
  if (!row) {
    throw new PublishNotFoundError("排期不存在");
  }
  return row;
}
