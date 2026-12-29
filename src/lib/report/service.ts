import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { weeklyReports } from "@/lib/db/schema";
import { getWeekRange } from "@/lib/publish/calendar";
import { listPublishedReceiptsInRange } from "@/lib/publish/receipts";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { DEFAULT_TIME_ZONE, toDateKey } from "@/lib/shared/time";
import { listTrafficSummaryRecordsInRange } from "@/lib/traffic/service";
import { buildWeeklyReport } from "./weekly-report";
import type {
  WeeklyReportGenerationMethod,
  WeeklyReportListRecord,
  WeeklyReportRecord,
  WeeklyReportSummary,
} from "./types";

const reportColumns = {
  id: weeklyReports.id,
  weekStart: weeklyReports.weekStart,
  weekEnd: weeklyReports.weekEnd,
  contentMarkdown: weeklyReports.contentMarkdown,
  summaryJson: weeklyReports.summaryJson,
  generationMethod: weeklyReports.generationMethod,
  createdAt: weeklyReports.createdAt,
};

type ReportRow = {
  id: string;
  weekStart: string;
  weekEnd: string;
  contentMarkdown: string;
  summaryJson: WeeklyReportSummary;
  generationMethod: WeeklyReportRecord["generationMethod"];
  createdAt: Date;
};

function toRecord(row: ReportRow): WeeklyReportRecord {
  return {
    id: row.id,
    weekStart: row.weekStart,
    weekEnd: row.weekEnd,
    contentMarkdown: row.contentMarkdown,
    summary: row.summaryJson,
    generationMethod: row.generationMethod,
    createdAt: row.createdAt,
  };
}

export type PreparedWeeklyReport = {
  now: Date;
  timeZone: string;
  summary: WeeklyReportSummary;
  markdown: string;
};

export async function prepareWeeklyReport(options?: {
  now?: Date;
  timeZone?: string;
}): Promise<PreparedWeeklyReport> {
  const now = options?.now ?? new Date();
  const timeZone = options?.timeZone ?? DEFAULT_TIME_ZONE;
  const week = getWeekRange(toDateKey(now, timeZone), timeZone);

  const [entries, receipts, trafficRecords] = await Promise.all([
    listCalendarEntries({ start: week.start, end: week.end }),
    listPublishedReceiptsInRange({ start: week.start, end: week.end }),
    listTrafficSummaryRecordsInRange(week.startKey, week.endKey),
  ]);

  const { summary, markdown } = buildWeeklyReport({
    weekStart: week.startKey,
    weekEnd: week.endKey,
    entries: entries.map((entry) => ({
      id: entry.id,
      projectId: entry.projectId,
      projectTitle: entry.projectTitle,
      platform: entry.platform,
      scheduledAt: entry.scheduledAt,
      receiptStatus: entry.receiptStatus,
      receiptPublishedAt: entry.receiptPublishedAt,
      receiptLink: entry.receiptLink,
    })),
    receipts,
    trafficRecords,
    timeZone,
  });

  return { now, timeZone, summary, markdown };
}

export async function saveWeeklyReport(input: {
  summary: WeeklyReportSummary;
  markdown: string;
  generationMethod: WeeklyReportGenerationMethod;
  createdAt?: Date;
}): Promise<WeeklyReportRecord> {
  const db = await getDb();
  const [row] = await db
    .insert(weeklyReports)
    .values({
      id: randomUUID(),
      weekStart: input.summary.weekStart,
      weekEnd: input.summary.weekEnd,
      contentMarkdown: input.markdown,
      summaryJson: input.summary,
      generationMethod: input.generationMethod,
      createdAt: input.createdAt ?? new Date(),
    })
    .returning(reportColumns);
  return toRecord(row);
}

export async function generateWeeklyReport(options?: {
  now?: Date;
  timeZone?: string;
}): Promise<WeeklyReportRecord> {
  const prepared = await prepareWeeklyReport(options);
  return saveWeeklyReport({
    summary: prepared.summary,
    markdown: prepared.markdown,
    generationMethod: "manual",
    createdAt: prepared.now,
  });
}

export async function listWeeklyReports(limit = 20): Promise<WeeklyReportListRecord[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: weeklyReports.id,
      weekStart: weeklyReports.weekStart,
      weekEnd: weeklyReports.weekEnd,
      summaryJson: weeklyReports.summaryJson,
      generationMethod: weeklyReports.generationMethod,
      createdAt: weeklyReports.createdAt,
    })
    .from(weeklyReports)
    .orderBy(desc(weeklyReports.createdAt), desc(weeklyReports.id))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    weekStart: row.weekStart,
    weekEnd: row.weekEnd,
    summary: row.summaryJson,
    generationMethod: row.generationMethod,
    createdAt: row.createdAt,
  }));
}

export async function getWeeklyReport(reportId: string): Promise<WeeklyReportRecord | null> {
  if (!reportId || typeof reportId !== "string" || reportId.length > 128) {
    return null;
  }
  const db = await getDb();
  const [row] = await db
    .select(reportColumns)
    .from(weeklyReports)
    .where(eq(weeklyReports.id, reportId))
    .limit(1);
  return row ? toRecord(row) : null;
}
