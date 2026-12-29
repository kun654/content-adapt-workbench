import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { getDb } from "@/lib/db";
import { memoryEntries } from "@/lib/db/schema";
import { cosineSimilarity, type EmbeddingProvider } from "./embeddings";
import { normalizeMemoryContent } from "./entries";
import { getStylePreferencesSync } from "./preferences";
import type {
  MemoryEntry,
  MemoryKind,
  MemoryScope,
  MemorySource,
  StylePreferences,
} from "./types";

export const DEFAULT_MEMORY_SEARCH_LIMIT = 8;
export const DEFAULT_MEMORY_CHAR_BUDGET = 1200;

export type MemoryMatchType = "fts" | "like" | "none";

export type MemorySearchHit = {
  entry: MemoryEntry;
  score: number;
  matchType: MemoryMatchType;
  injectedContent: string;
};

export type MemorySearchSelectedSource = {
  id: string;
  scope: MemoryScope;
  kind: MemoryKind;
  source: MemorySource;
  sourceRef: string;
};

export type MemorySearchResult = {
  preferences: StylePreferences;
  hits: MemorySearchHit[];
  selectedIds: string[];
  selectedSources: MemorySearchSelectedSource[];
  embeddingUsed: boolean;
  totalInjectedChars: number;
};

export type MemorySearchInput = {
  query?: string;
  projectId?: string;
  scope?: MemoryScope;
  kind?: MemoryKind;
  source?: MemorySource;
  limit?: number;
  charBudget?: number;
  now?: Date;
  embeddingProvider?: EmbeddingProvider;
};

const KIND_WEIGHTS: Record<MemoryKind, number> = {
  decision: 1,
  lesson: 0.9,
  fact: 0.8,
  open_loop: 0.7,
};

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function rowToEntry(row: typeof memoryEntries.$inferSelect): MemoryEntry {
  return {
    id: row.id,
    projectId: row.projectId,
    scope: row.scope,
    kind: row.kind,
    content: row.content,
    structured: row.structuredJson ?? null,
    source: row.source,
    sourceRef: row.sourceRef,
    confidence: row.confidence,
    importance: row.importance,
    expiresAt: row.expiresAt,
    revision: row.revision,
    embedding: row.embeddingJson ?? null,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function queryFtsIds(db: Database, normalizedQuery: string): string[] {
  const matchQuery = `"${normalizedQuery.replace(/"/g, '""')}"`;
  const rows = db.all<{ memory_id?: unknown }>(
    sql`SELECT memory_id FROM memory_fts WHERE memory_fts MATCH ${matchQuery}`,
  );
  return rows
    .map((row) => row.memory_id)
    .filter((value): value is string => typeof value === "string" && value.length > 0);
}

function scoreEntry(
  entry: MemoryEntry,
  input: {
    textHit: boolean;
    now: Date;
    embeddingBoost: number;
  },
): number {
  const textScore = input.textHit ? 1 : 0;
  const importanceScore = (entry.importance / 5) * 0.6;
  const ageMs = Math.max(0, input.now.getTime() - entry.updatedAt.getTime());
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const decay = Math.pow(0.5, ageMs / thirtyDaysMs);
  const kindWeight = KIND_WEIGHTS[entry.kind] * 0.4;
  const confidenceScore = entry.confidence * 0.2;
  return (
    textScore +
    importanceScore +
    decay * 0.5 +
    kindWeight +
    confidenceScore +
    input.embeddingBoost
  );
}

export async function searchMemories(
  input: MemorySearchInput,
  options: { db?: Database } = {},
): Promise<MemorySearchResult> {
  const db = options.db ?? (await getDb());
  const now = input.now ?? new Date();
  const limit = input.limit ?? DEFAULT_MEMORY_SEARCH_LIMIT;
  const charBudget = input.charBudget ?? DEFAULT_MEMORY_CHAR_BUDGET;
  const preferences = getStylePreferencesSync(db, now);

  const conditions = [
    isNull(memoryEntries.deletedAt),
    or(
      isNull(memoryEntries.expiresAt),
      gt(memoryEntries.expiresAt, now),
    )!,
  ];
  if (input.scope === "global") {
    conditions.push(eq(memoryEntries.scope, "global"));
  } else if (input.scope === "project") {
    conditions.push(eq(memoryEntries.scope, "project"));
    if (input.projectId) {
      conditions.push(eq(memoryEntries.projectId, input.projectId));
    }
  } else if (input.projectId) {
    conditions.push(
      or(
        eq(memoryEntries.scope, "global"),
        and(
          eq(memoryEntries.scope, "project"),
          eq(memoryEntries.projectId, input.projectId),
        ),
      )!,
    );
  }
  if (input.kind) conditions.push(eq(memoryEntries.kind, input.kind));
  if (input.source) conditions.push(eq(memoryEntries.source, input.source));

  const rawQuery = input.query?.trim() ?? "";
  const normalizedQuery = rawQuery ? normalizeMemoryContent(rawQuery) : "";
  let matchType: MemoryMatchType = "none";
  let textCondition: ReturnType<typeof sql> | null = null;

  if (normalizedQuery) {
    if (normalizedQuery.length >= 3) {
      const ftsIds = queryFtsIds(db, normalizedQuery);
      if (ftsIds.length > 0) {
        matchType = "fts";
        textCondition = inArray(memoryEntries.id, ftsIds);
      }
    }
    if (!textCondition) {
      matchType = "like";
      const pattern = `%${escapeLike(normalizedQuery)}%`;
      textCondition = sql`lower(${memoryEntries.content}) LIKE ${pattern} ESCAPE '\\'`;
    }
    conditions.push(textCondition);
  }

  const rows = db
    .select()
    .from(memoryEntries)
    .where(and(...conditions))
    .limit(200)
    .all();

  const queryEmbedding = input.embeddingProvider
    ? input.embeddingProvider.embed(rawQuery)
    : null;
  const embeddingUsed = input.embeddingProvider !== undefined;
  const scored = rows.map((row) => {
    const entry = rowToEntry(row);
    let embeddingBoost = 0;
    if (input.embeddingProvider && queryEmbedding) {
      const entryEmbedding =
        entry.embedding ??
        input.embeddingProvider.embed(entry.content);
      embeddingBoost = cosineSimilarity(queryEmbedding, entryEmbedding) * 0.3;
    }
    return {
      entry,
      matchType,
      score: scoreEntry(entry, {
        textHit: matchType !== "none",
        now,
        embeddingBoost,
      }),
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const timeDiff = b.entry.updatedAt.getTime() - a.entry.updatedAt.getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.entry.id.localeCompare(b.entry.id);
  });

  const hits: MemorySearchHit[] = [];
  let remaining = Math.max(0, charBudget);
  for (const item of scored) {
    if (hits.length >= limit || remaining <= 0) break;
    const injectedContent =
      item.entry.content.length <= remaining
        ? item.entry.content
        : item.entry.content.slice(0, remaining);
    if (!injectedContent) continue;
    remaining -= injectedContent.length;
    hits.push({
      entry: item.entry,
      score: item.score,
      matchType: item.matchType,
      injectedContent,
    });
  }

  return {
    preferences,
    hits,
    selectedIds: hits.map((hit) => hit.entry.id),
    selectedSources: hits.map((hit) => ({
      id: hit.entry.id,
      scope: hit.entry.scope,
      kind: hit.entry.kind,
      source: hit.entry.source,
      sourceRef: hit.entry.sourceRef,
    })),
    embeddingUsed,
    totalInjectedChars: hits.reduce((sum, hit) => sum + hit.injectedContent.length, 0),
  };
}
