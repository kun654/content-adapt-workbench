import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db";
import { isSqliteUniqueError } from "@/lib/db/errors";
import { contentProjects, inspirationItems, researchTracks } from "@/lib/db/schema";
import { PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import { normalizeHttpLink } from "@/lib/shared/links";
import { ResearchError } from "./errors";
import { parsePublicWorkUrl } from "./public-work";
import type {
  InspirationItem,
  InspirationKind,
  InspirationStatus,
  ResearchTrack,
  SearchLead,
} from "./types";
import {
  INSPIRATION_KINDS,
  INSPIRATION_SOURCE_TYPES,
  INSPIRATION_STATUSES,
} from "./types";

type TrackRow = typeof researchTracks.$inferSelect;
type ItemRow = typeof inspirationItems.$inferSelect;

function toTrack(row: TrackRow): ResearchTrack {
  return {
    id: row.id,
    name: row.name,
    keywords: row.keywordsJson,
    platforms: row.platformsJson as PlatformId[],
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toItem(row: ItemRow): InspirationItem {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    notes: row.notes,
    sourceUrl: row.sourceUrl,
    sourceType: row.sourceType,
    kind: row.kind,
    platform: (row.platform as PlatformId | null) ?? null,
    trackId: row.trackId,
    sourceName: row.sourceName,
    author: row.author,
    publishedAt: row.publishedAt,
    coverUrl: row.coverUrl,
    tags: row.tagsJson,
    status: row.status,
    projectId: row.projectId,
    metadata: row.metadataJson,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const trackSchema = z.object({
  name: z
    .string({ error: "请填写赛道名称" })
    .trim()
    .min(1, { error: "请填写赛道名称" })
    .max(60, { error: "赛道名称不能超过 60 字" }),
  keywords: z
    .array(z.string().trim().min(1, { error: "关键词不能为空" }).max(30, { error: "单个关键词不能超过 30 字" }))
    .min(1, { error: "至少填写一个赛道关键词" })
    .max(10, { error: "赛道关键词不能超过 10 个" }),
  platforms: z
    .array(z.enum(PLATFORM_IDS, { error: "目标平台不合法" }))
    .min(1, { error: "至少选择一个目标平台" }),
  description: z.string().trim().max(200, { error: "赛道描述不能超过 200 字" }).default(""),
});

export type CreateTrackInput = z.input<typeof trackSchema>;

function normalizeTrackInput(raw: unknown): z.output<typeof trackSchema> {
  const parsed = trackSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ResearchError("validation_error", parsed.error.issues[0]?.message ?? "赛道信息不合法。");
  }
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const keyword of parsed.data.keywords) {
    const trimmed = keyword.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    keywords.push(trimmed);
    if (keywords.length >= 10) break;
  }
  if (keywords.length === 0) {
    throw new ResearchError("validation_error", "至少填写一个赛道关键词。");
  }
  const platforms = Array.from(new Set(parsed.data.platforms));
  return {
    name: parsed.data.name,
    keywords,
    platforms,
    description: parsed.data.description,
  };
}

export function listTracks(db: Database): ResearchTrack[] {
  return db.select().from(researchTracks).orderBy(asc(researchTracks.name)).all().map(toTrack);
}

export function getTrack(db: Database, trackId: string): ResearchTrack | null {
  const row = db.select().from(researchTracks).where(eq(researchTracks.id, trackId)).get();
  return row ? toTrack(row) : null;
}

export function createTrack(db: Database, input: CreateTrackInput, now = new Date()): ResearchTrack {
  const normalized = normalizeTrackInput(input);
  const existing = db
    .select()
    .from(researchTracks)
    .where(eq(researchTracks.name, normalized.name))
    .get();
  if (existing) {
    throw new ResearchError("conflict", "赛道名称已存在，请换一个名称。");
  }
  const id = randomUUID();
  try {
    db.insert(researchTracks)
      .values({
        id,
        name: normalized.name,
        keywordsJson: normalized.keywords,
        platformsJson: normalized.platforms,
        description: normalized.description,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  } catch (error) {
    if (isSqliteUniqueError(error)) {
      throw new ResearchError("conflict", "赛道名称已存在，请换一个名称。");
    }
    throw error;
  }
  return getTrack(db, id)!;
}

export function deleteTrack(db: Database, trackId: string): void {
  const existing = db.select().from(researchTracks).where(eq(researchTracks.id, trackId)).get();
  if (!existing) {
    throw new ResearchError("not_found", "赛道不存在。");
  }
  db.delete(researchTracks).where(eq(researchTracks.id, trackId)).run();
}

const inspirationSchema = z.object({
  title: z
    .string({ error: "请填写标题" })
    .trim()
    .min(1, { error: "请填写标题" })
    .max(200, { error: "标题不能超过 200 字" }),
  summary: z.string().trim().max(1000, { error: "摘要不能超过 1000 字" }).default(""),
  notes: z.string().trim().max(2000, { error: "备注不能超过 2000 字" }).default(""),
  sourceUrl: z.string().trim().max(2048, { error: "来源链接过长" }).nullable().optional(),
  sourceType: z.enum(INSPIRATION_SOURCE_TYPES, { error: "来源类型不合法" }),
  kind: z.enum(INSPIRATION_KINDS, { error: "灵感类型不合法" }).default("topic"),
  platform: z.enum(PLATFORM_IDS, { error: "平台不合法" }).nullable().optional(),
  trackId: z.string().trim().min(1).max(64).nullable().optional(),
  sourceName: z.string().trim().max(100, { error: "来源站点不能超过 100 字" }).nullable().optional(),
  author: z.string().trim().max(80, { error: "作者不能超过 80 字" }).nullable().optional(),
  publishedAt: z.date().nullable().optional(),
  coverUrl: z.string().trim().max(2048).nullable().optional(),
  tags: z
    .array(z.string().trim().min(1).max(30, { error: "单个标签不能超过 30 字" }))
    .max(10, { error: "标签不能超过 10 个" })
    .default([]),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export type CreateInspirationInput = z.input<typeof inspirationSchema>;

function normalizeNullableText(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function normalizeOptionalUrl(
  value: string | null | undefined,
  label: string,
): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  const normalized = normalizeHttpLink(trimmed);
  if (!normalized) {
    throw new ResearchError("validation_error", `${label}必须是合法的 http(s) 地址。`);
  }
  return normalized;
}

export function listInspirationItems(
  db: Database,
  filter: {
    status?: InspirationStatus;
    kind?: InspirationKind;
    trackId?: string;
    projectId?: string;
    limit?: number;
  } = {},
): InspirationItem[] {
  const conditions: SQL[] = [];
  if (filter.status) conditions.push(eq(inspirationItems.status, filter.status));
  if (filter.kind) conditions.push(eq(inspirationItems.kind, filter.kind));
  if (filter.trackId) conditions.push(eq(inspirationItems.trackId, filter.trackId));
  if (filter.projectId) conditions.push(eq(inspirationItems.projectId, filter.projectId));
  const limit = Math.min(Math.max(filter.limit ?? 200, 1), 500);
  const query = db.select().from(inspirationItems);
  const rows =
    conditions.length > 0
      ? query
          .where(and(...conditions))
          .orderBy(desc(inspirationItems.createdAt))
          .limit(limit)
          .all()
      : query.orderBy(desc(inspirationItems.createdAt)).limit(limit).all();
  return rows.map(toItem);
}

export function getInspirationItem(db: Database, itemId: string): InspirationItem | null {
  const row = db.select().from(inspirationItems).where(eq(inspirationItems.id, itemId)).get();
  return row ? toItem(row) : null;
}

function ensureTrackExists(db: Database, trackId: string | null | undefined): string | null {
  const normalized = normalizeNullableText(trackId);
  if (!normalized) return null;
  const track = db.select().from(researchTracks).where(eq(researchTracks.id, normalized)).get();
  if (!track) {
    throw new ResearchError("validation_error", "所选赛道不存在，请刷新页面后重试。");
  }
  return normalized;
}

function ensureSourceUrlAvailable(db: Database, sourceUrl: string | null): void {
  if (!sourceUrl) return;
  const existing = db
    .select({ id: inspirationItems.id })
    .from(inspirationItems)
    .where(eq(inspirationItems.sourceUrl, sourceUrl))
    .get();
  if (existing) {
    throw new ResearchError("conflict", "该链接已收藏到灵感池。");
  }
}

export function createInspirationItem(
  db: Database,
  input: CreateInspirationInput,
  now = new Date(),
): InspirationItem {
  const parsed = inspirationSchema.safeParse(input);
  if (!parsed.success) {
    throw new ResearchError("validation_error", parsed.error.issues[0]?.message ?? "灵感内容不合法。");
  }
  const data = parsed.data;
  const sourceUrl = normalizeOptionalUrl(data.sourceUrl, "来源链接");
  const coverUrl = normalizeOptionalUrl(data.coverUrl, "封面链接");
  const trackId = ensureTrackExists(db, data.trackId);
  ensureSourceUrlAvailable(db, sourceUrl);
  const tags = Array.from(new Set(data.tags.map((tag) => tag.trim()).filter(Boolean))).slice(0, 10);
  const id = randomUUID();
  try {
    db.insert(inspirationItems)
      .values({
        id,
        title: data.title,
        summary: data.summary,
        notes: data.notes,
        sourceUrl,
        sourceType: data.sourceType,
        kind: data.kind,
        platform: data.platform ?? null,
        trackId,
        sourceName: normalizeNullableText(data.sourceName),
        author: normalizeNullableText(data.author),
        publishedAt: data.publishedAt ?? null,
        coverUrl,
        tagsJson: tags,
        status: "inbox",
        projectId: null,
        metadataJson: data.metadata ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  } catch (error) {
    if (isSqliteUniqueError(error)) {
      throw new ResearchError("conflict", "该链接已收藏到灵感池。");
    }
    throw error;
  }
  return getInspirationItem(db, id)!;
}

function parseDateOrNull(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function saveSearchLead(
  db: Database,
  input: {
    lead: SearchLead;
    trackId?: string | null;
    platform?: PlatformId | null;
    kind?: InspirationKind;
    provider?: string | null;
  },
  now = new Date(),
): InspirationItem {
  const lead = input.lead;
  const normalizedUrl = normalizeOptionalUrl(lead.url, "来源链接");
  if (!normalizedUrl) {
    throw new ResearchError("validation_error", "搜索结果缺少有效链接。");
  }
  return createInspirationItem(
    db,
    {
      title: lead.title?.trim() || normalizedUrl,
      summary: (lead.snippet ?? "").trim().slice(0, 1000),
      sourceUrl: normalizedUrl,
      sourceType: "search",
      kind: input.kind ?? "topic",
      platform: input.platform ?? null,
      trackId: input.trackId ?? null,
      sourceName: lead.sourceName ?? input.provider ?? null,
      publishedAt: parseDateOrNull(lead.publishedAt),
      tags: [],
      metadata: {
        ...(input.provider ? { provider: input.provider } : {}),
        ...(lead.query ? { query: lead.query } : {}),
      },
    },
    now,
  );
}

export async function parseAndSavePublicWork(
  db: Database,
  input: {
    url: string;
    trackId?: string | null;
    platform?: PlatformId | null;
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    lookup?: (hostname: string) => Promise<string[]>;
  },
  now = new Date(),
): Promise<InspirationItem> {
  const normalizedUrl = normalizeOptionalUrl(input.url, "公开作品链接");
  if (!normalizedUrl) {
    throw new ResearchError("validation_error", "请填写公开作品链接。");
  }
  const trackId = ensureTrackExists(db, input.trackId);
  ensureSourceUrlAvailable(db, normalizedUrl);
  const metadata = await parsePublicWorkUrl(normalizedUrl, {
    env: input.env,
    fetchImpl: input.fetchImpl,
    lookup: input.lookup,
  });
  return createInspirationItem(
    db,
    {
      title: metadata.title,
      summary: (metadata.description || metadata.excerpt).slice(0, 1000),
      notes: "",
      sourceUrl: metadata.url,
      sourceType: "public_parse",
      kind: "work",
      platform: input.platform ?? null,
      trackId,
      sourceName: metadata.siteName,
      author: metadata.author,
      publishedAt: parseDateOrNull(metadata.publishedAt),
      coverUrl: metadata.coverUrl,
      tags: metadata.tags,
      metadata: {
        excerpt: metadata.excerpt,
        siteName: metadata.siteName,
      },
    },
    now,
  );
}

export type ManualInspirationInput = {
  title: string;
  summary?: string;
  notes?: string;
  sourceUrl?: string | null;
  kind?: InspirationKind;
  platform?: PlatformId | null;
  trackId?: string | null;
  tags?: string[];
};

export function createManualInspiration(
  db: Database,
  input: ManualInspirationInput,
): InspirationItem {
  return createInspirationItem(db, {
    ...input,
    sourceType: "manual",
  });
}

export type SettableInspirationStatus = Exclude<InspirationStatus, "converted">;

export function updateInspirationStatus(
  db: Database,
  input: { itemId: string; status: SettableInspirationStatus },
  now = new Date(),
): InspirationItem {
  const statusValue: string = input.status;
  if (!INSPIRATION_STATUSES.includes(statusValue as InspirationStatus) || statusValue === "converted") {
    throw new ResearchError("validation_error", "灵感状态不合法。");
  }
  const existing = db
    .select()
    .from(inspirationItems)
    .where(eq(inspirationItems.id, input.itemId))
    .get();
  if (!existing) {
    throw new ResearchError("not_found", "灵感条目不存在。");
  }
  db.update(inspirationItems)
    .set({ status: input.status, updatedAt: now })
    .where(eq(inspirationItems.id, input.itemId))
    .run();
  return getInspirationItem(db, input.itemId)!;
}

export function deleteInspirationItem(db: Database, itemId: string): void {
  const existing = db
    .select({ id: inspirationItems.id })
    .from(inspirationItems)
    .where(eq(inspirationItems.id, itemId))
    .get();
  if (!existing) {
    throw new ResearchError("not_found", "灵感条目不存在。");
  }
  db.delete(inspirationItems).where(eq(inspirationItems.id, itemId)).run();
}

export function convertInspirationToProject(
  db: Database,
  itemId: string,
  now = new Date(),
): { item: InspirationItem; projectId: string } {
  const existing = getInspirationItem(db, itemId);
  if (!existing) {
    throw new ResearchError("not_found", "灵感条目不存在。");
  }
  if (existing.status === "converted" && existing.projectId) {
    throw new ResearchError("conflict", "该灵感已转为内容项目。");
  }
  const title = existing.title.trim().slice(0, 100) || "未命名内容项目";
  const parts = [
    existing.summary.trim(),
    existing.notes.trim(),
    existing.sourceUrl ? `参考链接：${existing.sourceUrl}` : "",
  ].filter(Boolean);
  const body = (parts.join("\n\n") || existing.title).trim().slice(0, 50_000);
  const projectId = randomUUID();
  db.transaction(
    (tx) => {
      tx.insert(contentProjects)
        .values({
          id: projectId,
          title,
          body,
          status: "draft",
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.update(inspirationItems)
        .set({ status: "converted", projectId, updatedAt: now })
        .where(eq(inspirationItems.id, itemId))
        .run();
    },
    { behavior: "immediate" },
  );
  return { item: getInspirationItem(db, itemId)!, projectId };
}
