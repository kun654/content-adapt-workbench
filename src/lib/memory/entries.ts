import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db";
import { getDb } from "@/lib/db";
import {
  contentProjects,
  memoryEntries,
  memoryVersions,
} from "@/lib/db/schema";

type MemoryTx = Parameters<Parameters<Database["transaction"]>[0]>[0];
import {
  MEMORY_KINDS,
  MEMORY_SCOPES,
  MEMORY_SOURCES,
  type MemoryEntry,
  type MemoryEntrySnapshot,
  type MemoryKind,
  type MemoryProvenance,
  type MemoryScope,
  type MemorySource,
  type MemoryStructuredFields,
  type MemoryVersion,
  type MemoryVersionAction,
} from "./types";

export type MemoryMutationErrorReason =
  | "validation_error"
  | "project_not_found"
  | "not_found"
  | "memory_deleted"
  | "revision_conflict"
  | "idempotency_conflict";

export type MemoryMutationSuccess = {
  ok: true;
  entry: MemoryEntrySnapshot;
  version: MemoryVersion;
  replayed: boolean;
};

export type MemoryMutationFailure = {
  ok: false;
  reason: MemoryMutationErrorReason;
  message: string;
  current?: MemoryEntrySnapshot;
  existingMemoryId?: string;
  existingRevision?: number;
};

export type MemoryMutationResult = MemoryMutationSuccess | MemoryMutationFailure;

const structuredSchema = z
  .record(z.string(), z.unknown())
  .refine((value) => JSON.stringify(value).length <= 4000, {
    message: "结构化字段过长",
  });

const expiresAtSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || !Number.isNaN(Date.parse(value)), {
    message: "有效期时间格式无效",
  })
  .nullable()
  .optional();

const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1, { message: "缺少幂等键" })
  .max(240, { message: "幂等键过长" });

export const createMemorySchema = z
  .object({
    scope: z.enum(MEMORY_SCOPES),
    projectId: z.string().trim().min(1).nullable().optional(),
    kind: z.enum(MEMORY_KINDS),
    content: z.string().trim().min(1, { message: "记忆内容不能为空" }).max(2000, {
      message: "记忆内容不能超过 2000 字",
    }),
    structured: structuredSchema.nullable().optional(),
    confidence: z.number().min(0).max(1).optional(),
    importance: z.number().int().min(1).max(5).optional(),
    expires_at: expiresAtSchema,
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const updateMemorySchema = z
  .object({
    memoryId: z.string().trim().min(1, { message: "缺少记忆 ID" }),
    expectedRevision: z.number().int().min(1),
    kind: z.enum(MEMORY_KINDS).optional(),
    content: z.string().trim().min(1, { message: "记忆内容不能为空" }).max(2000, {
      message: "记忆内容不能超过 2000 字",
    }).optional(),
    structured: structuredSchema.nullable().optional(),
    confidence: z.number().min(0).max(1).optional(),
    importance: z.number().int().min(1).max(5).optional(),
    expires_at: expiresAtSchema,
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const deleteMemorySchema = z
  .object({
    memoryId: z.string().trim().min(1, { message: "缺少记忆 ID" }),
    expectedRevision: z.number().int().min(1),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? String(value);
}

export function normalizeMemoryContent(content: string): string {
  return content.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function hashMemoryContent(content: string): string {
  return createHash("sha256").update(normalizeMemoryContent(content)).digest("hex");
}

function hashPayload(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

function parseExpiresAt(value: string | null | undefined): Date | null {
  if (!value) return null;
  return new Date(value);
}

function toSnapshot(row: typeof memoryEntries.$inferSelect): MemoryEntrySnapshot {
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
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    revision: row.revision,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toEntry(row: typeof memoryEntries.$inferSelect): MemoryEntry {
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

function snapshotToVersion(row: typeof memoryVersions.$inferSelect): MemoryVersion {
  return {
    id: row.id,
    memoryId: row.memoryId,
    revision: row.revision,
    action: row.action,
    snapshot: row.snapshotJson,
    contentHash: row.contentHash,
    idempotencyKey: row.idempotencyKey,
    changedBy: row.changedBy,
    createdAt: row.createdAt,
  };
}

function assertProvenance(provenance: MemoryProvenance): void {
  if (!MEMORY_SOURCES.includes(provenance.source)) {
    throw new Error("非法的记忆来源。");
  }
  if (!provenance.sourceRef.trim()) {
    throw new Error("缺少记忆来源引用。");
  }
  if (!provenance.changedBy.trim()) {
    throw new Error("缺少记忆变更者。");
  }
}

function ftsContentFor(
  content: string,
  structured: MemoryStructuredFields | null,
): string {
  const structuredText = structured
    ? Object.values(structured)
        .filter((value): value is string => typeof value === "string")
        .join(" ")
    : "";
  return normalizeMemoryContent([content, structuredText].filter(Boolean).join(" "));
}

function syncFts(
  tx: MemoryTx,
  entryId: string,
  content: string,
  structured: MemoryStructuredFields | null,
  deleted: boolean,
): void {
  tx.run(sql`DELETE FROM memory_fts WHERE memory_id = ${entryId}`);
  if (!deleted) {
    tx.run(
      sql`INSERT INTO memory_fts (memory_id, content) VALUES (${entryId}, ${ftsContentFor(content, structured)})`,
    );
  }
}

function insertVersion(
  tx: MemoryTx,
  input: {
    memoryId: string;
    revision: number;
    action: MemoryVersionAction;
    snapshot: MemoryEntrySnapshot;
    contentHash: string;
    idempotencyKey: string;
    changedBy: string;
    now: Date;
  },
): MemoryVersion {
  const row = tx
    .insert(memoryVersions)
    .values({
      id: randomUUID(),
      memoryId: input.memoryId,
      revision: input.revision,
      action: input.action,
      snapshotJson: input.snapshot,
      contentHash: input.contentHash,
      idempotencyKey: input.idempotencyKey,
      changedBy: input.changedBy,
      createdAt: input.now,
    })
    .returning()
    .get();
  return snapshotToVersion(row);
}

function findVersionByIdempotencyKey(
  db: MemoryTx | Database,
  idempotencyKey: string,
): typeof memoryVersions.$inferSelect | null {
  return (
    db
      .select()
      .from(memoryVersions)
      .where(eq(memoryVersions.idempotencyKey, idempotencyKey))
      .get() ?? null
  );
}

function replayOrConflict(
  existing: typeof memoryVersions.$inferSelect,
  contentHash: string,
): MemoryMutationResult {
  if (existing.contentHash === contentHash) {
    return {
      ok: true,
      entry: existing.snapshotJson,
      version: snapshotToVersion(existing),
      replayed: true,
    };
  }
  return {
    ok: false,
    reason: "idempotency_conflict",
    message: "幂等键已被用于不同内容的写入。",
    existingMemoryId: existing.memoryId,
    existingRevision: existing.revision,
    current: existing.snapshotJson,
  };
}

function validateScopeInput(input: {
  scope: MemoryScope;
  projectId?: string | null;
}): { ok: true; projectId: string | null } | { ok: false; message: string } {
  if (input.scope === "global") {
    if (input.projectId) {
      return { ok: false, message: "全局记忆不能指定项目。" };
    }
    return { ok: true, projectId: null };
  }
  if (!input.projectId) {
    return { ok: false, message: "项目级记忆必须指定项目。" };
  }
  return { ok: true, projectId: input.projectId };
}

export function getMemoryEntrySnapshotSync(
  db: Database,
  memoryId: string,
): MemoryEntrySnapshot | null {
  const row = db.select().from(memoryEntries).where(eq(memoryEntries.id, memoryId)).get();
  return row ? toSnapshot(row) : null;
}

export async function getMemoryEntry(
  memoryId: string,
  options: { db?: Database } = {},
): Promise<MemoryEntry | null> {
  const db = options.db ?? (await getDb());
  const row = db.select().from(memoryEntries).where(eq(memoryEntries.id, memoryId)).get();
  return row ? toEntry(row) : null;
}

export async function createMemoryEntry(
  rawInput: unknown,
  provenance: MemoryProvenance,
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  assertProvenance(provenance);
  const parsed = createMemorySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "validation_error",
      message: parsed.error.issues[0]?.message ?? "记忆参数无效。",
    };
  }
  const input = parsed.data;
  const scopeCheck = validateScopeInput(input);
  if (!scopeCheck.ok) {
    return { ok: false, reason: "validation_error", message: scopeCheck.message };
  }
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  const expiresAt = parseExpiresAt(input.expires_at);
  const confidence = input.confidence ?? 0.5;
  const importance = input.importance ?? 3;
  const structured = input.structured ?? null;
  const contentHash = hashPayload({
    action: "create",
    scope: input.scope,
    projectId: scopeCheck.projectId,
    kind: input.kind,
    content: normalizeMemoryContent(input.content),
    structured,
    confidence,
    importance,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
  });

  return db.transaction(
    (tx) => {
      const existingVersion = findVersionByIdempotencyKey(tx, input.idempotency_key);
      if (existingVersion) {
        return replayOrConflict(existingVersion, contentHash);
      }
      if (scopeCheck.projectId) {
        const project = tx
          .select({ id: contentProjects.id })
          .from(contentProjects)
          .where(eq(contentProjects.id, scopeCheck.projectId))
          .get();
        if (!project) {
          return { ok: false, reason: "project_not_found" as const, message: "项目不存在。" };
        }
      }
      const row = tx
        .insert(memoryEntries)
        .values({
          id: randomUUID(),
          projectId: scopeCheck.projectId,
          scope: input.scope,
          kind: input.kind,
          content: input.content,
          structuredJson: structured,
          source: provenance.source,
          sourceRef: provenance.sourceRef,
          confidence,
          importance,
          expiresAt,
          revision: 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();
      const snapshot = toSnapshot(row);
      const version = insertVersion(tx, {
        memoryId: row.id,
        revision: 1,
        action: "create",
        snapshot,
        contentHash,
        idempotencyKey: input.idempotency_key,
        changedBy: provenance.changedBy,
        now,
      });
      syncFts(tx, row.id, row.content, row.structuredJson ?? null, false);
      return { ok: true as const, entry: snapshot, version, replayed: false };
    },
    { behavior: "immediate" },
  );
}

export async function updateMemoryEntry(
  rawInput: unknown,
  provenance: MemoryProvenance,
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  assertProvenance(provenance);
  const parsed = updateMemorySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "validation_error",
      message: parsed.error.issues[0]?.message ?? "记忆参数无效。",
    };
  }
  const input = parsed.data;
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  const submittedPatch = {
    kind: input.kind,
    content: input.content === undefined ? undefined : normalizeMemoryContent(input.content),
    structured: input.structured,
    confidence: input.confidence,
    importance: input.importance,
    expiresAt:
      input.expires_at === undefined
        ? undefined
        : input.expires_at
          ? new Date(input.expires_at).toISOString()
          : null,
  };
  const contentHash = hashPayload({
    action: "update",
    memoryId: input.memoryId,
    expectedRevision: input.expectedRevision,
    patch: submittedPatch,
  });

  return db.transaction(
    (tx) => {
      const existingVersion = findVersionByIdempotencyKey(tx, input.idempotency_key);
      if (existingVersion) {
        return replayOrConflict(existingVersion, contentHash);
      }
      const row = tx
        .select()
        .from(memoryEntries)
        .where(eq(memoryEntries.id, input.memoryId))
        .get();
      if (!row) {
        return { ok: false, reason: "not_found" as const, message: "记忆条目不存在。" };
      }
      const currentSnapshot = toSnapshot(row);
      if (row.deletedAt) {
        return {
          ok: false,
          reason: "memory_deleted" as const,
          message: "已删除的记忆条目不能更新。",
          current: currentSnapshot,
        };
      }
      if (row.revision !== input.expectedRevision) {
        return {
          ok: false,
          reason: "revision_conflict" as const,
          message: "记忆已被更新，请基于最新版本重新提交。",
          current: currentSnapshot,
        };
      }
      const next = {
        kind: input.kind ?? row.kind,
        content: input.content ?? row.content,
        structuredJson:
          input.structured === undefined ? row.structuredJson : input.structured,
        confidence: input.confidence ?? row.confidence,
        importance: input.importance ?? row.importance,
        expiresAt:
          input.expires_at === undefined ? row.expiresAt : parseExpiresAt(input.expires_at),
      };
      const updated = tx
        .update(memoryEntries)
        .set({
          ...next,
          revision: row.revision + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(memoryEntries.id, row.id),
            eq(memoryEntries.revision, input.expectedRevision),
            isNull(memoryEntries.deletedAt),
          ),
        )
        .returning()
        .get();
      if (!updated) {
        const latest = tx.select().from(memoryEntries).where(eq(memoryEntries.id, row.id)).get();
        return {
          ok: false,
          reason: latest?.deletedAt ? ("memory_deleted" as const) : ("revision_conflict" as const),
          message: "记忆已被更新，请基于最新版本重新提交。",
          current: latest ? toSnapshot(latest) : currentSnapshot,
        };
      }
      const snapshot = toSnapshot(updated);
      const version = insertVersion(tx, {
        memoryId: row.id,
        revision: updated.revision,
        action: "update",
        snapshot,
        contentHash,
        idempotencyKey: input.idempotency_key,
        changedBy: provenance.changedBy,
        now,
      });
      syncFts(tx, row.id, updated.content, updated.structuredJson ?? null, false);
      return { ok: true as const, entry: snapshot, version, replayed: false };
    },
    { behavior: "immediate" },
  );
}

export async function deleteMemoryEntry(
  rawInput: unknown,
  provenance: MemoryProvenance,
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  assertProvenance(provenance);
  const parsed = deleteMemorySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "validation_error",
      message: parsed.error.issues[0]?.message ?? "记忆参数无效。",
    };
  }
  const input = parsed.data;
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  const contentHash = hashPayload({
    action: "delete",
    memoryId: input.memoryId,
    expectedRevision: input.expectedRevision,
  });

  return db.transaction(
    (tx) => {
      const existingVersion = findVersionByIdempotencyKey(tx, input.idempotency_key);
      if (existingVersion) {
        return replayOrConflict(existingVersion, contentHash);
      }
      const row = tx
        .select()
        .from(memoryEntries)
        .where(eq(memoryEntries.id, input.memoryId))
        .get();
      if (!row) {
        return { ok: false, reason: "not_found" as const, message: "记忆条目不存在。" };
      }
      const currentSnapshot = toSnapshot(row);
      if (row.deletedAt) {
        return {
          ok: false,
          reason: "memory_deleted" as const,
          message: "记忆条目已删除。",
          current: currentSnapshot,
        };
      }
      if (row.revision !== input.expectedRevision) {
        return {
          ok: false,
          reason: "revision_conflict" as const,
          message: "记忆已被更新，请基于最新版本重新提交。",
          current: currentSnapshot,
        };
      }
      const updated = tx
        .update(memoryEntries)
        .set({
          deletedAt: now,
          revision: row.revision + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(memoryEntries.id, row.id),
            eq(memoryEntries.revision, input.expectedRevision),
            isNull(memoryEntries.deletedAt),
          ),
        )
        .returning()
        .get();
      if (!updated) {
        const latest = tx.select().from(memoryEntries).where(eq(memoryEntries.id, row.id)).get();
        return {
          ok: false,
          reason: latest?.deletedAt ? ("memory_deleted" as const) : ("revision_conflict" as const),
          message: "记忆已被更新，请基于最新版本重新提交。",
          current: latest ? toSnapshot(latest) : currentSnapshot,
        };
      }
      const snapshot = toSnapshot(updated);
      const version = insertVersion(tx, {
        memoryId: row.id,
        revision: updated.revision,
        action: "delete",
        snapshot,
        contentHash,
        idempotencyKey: input.idempotency_key,
        changedBy: provenance.changedBy,
        now,
      });
      syncFts(tx, row.id, updated.content, updated.structuredJson ?? null, true);
      return { ok: true as const, entry: snapshot, version, replayed: false };
    },
    { behavior: "immediate" },
  );
}

// 四个场景的服务端 provenance 封装：调用方不能提供 source/source_ref。

export async function createManualMemory(
  rawInput: unknown,
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return createMemoryEntry(
    rawInput,
    { source: "manual", sourceRef: "manual", changedBy: "manual" },
    options,
  );
}

export async function updateManualMemory(
  rawInput: unknown,
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return updateMemoryEntry(
    rawInput,
    { source: "manual", sourceRef: "manual", changedBy: "manual" },
    options,
  );
}

export async function forgetManualMemory(
  rawInput: unknown,
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return deleteMemoryEntry(
    rawInput,
    { source: "manual", sourceRef: "manual", changedBy: "manual" },
    options,
  );
}

export async function createAgentMemory(
  rawInput: unknown,
  context: { runId: string; toolCallId: string },
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return createMemoryEntry(
    rawInput,
    {
      source: "agent",
      sourceRef: `${context.runId}:${context.toolCallId}`,
      changedBy: "agent",
    },
    options,
  );
}

export async function updateAgentMemory(
  rawInput: unknown,
  context: { runId: string; toolCallId: string },
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return updateMemoryEntry(
    rawInput,
    {
      source: "agent",
      sourceRef: `${context.runId}:${context.toolCallId}`,
      changedBy: "agent",
    },
    options,
  );
}

export async function forgetAgentMemory(
  rawInput: unknown,
  context: { runId: string; toolCallId: string },
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return deleteMemoryEntry(
    rawInput,
    {
      source: "agent",
      sourceRef: `${context.runId}:${context.toolCallId}`,
      changedBy: "agent",
    },
    options,
  );
}

export async function createEditLearningMemory(
  rawInput: unknown,
  context: { sourceRef: string },
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return createMemoryEntry(
    rawInput,
    { source: "edit_learning", sourceRef: context.sourceRef, changedBy: "edit_learning" },
    options,
  );
}

export async function createAutoExtractedMemory(
  rawInput: unknown,
  context: { runId: string },
  options: { db?: Database; now?: Date } = {},
): Promise<MemoryMutationResult> {
  return createMemoryEntry(
    rawInput,
    { source: "auto_extracted", sourceRef: context.runId, changedBy: "auto_extracted" },
    options,
  );
}

export type MemoryEntryFilters = {
  scope?: MemoryScope;
  kind?: MemoryKind;
  source?: MemorySource;
  projectId?: string;
  includeDeleted?: boolean;
  includeExpired?: boolean;
  now?: Date;
  limit?: number;
};

export async function listMemoryEntries(
  filters: MemoryEntryFilters = {},
  options: { db?: Database } = {},
): Promise<MemoryEntry[]> {
  const db = options.db ?? (await getDb());
  const now = filters.now ?? new Date();
  const conditions = [];
  if (filters.scope) conditions.push(eq(memoryEntries.scope, filters.scope));
  if (filters.kind) conditions.push(eq(memoryEntries.kind, filters.kind));
  if (filters.source) conditions.push(eq(memoryEntries.source, filters.source));
  if (filters.projectId) conditions.push(eq(memoryEntries.projectId, filters.projectId));
  if (!filters.includeDeleted) conditions.push(isNull(memoryEntries.deletedAt));
  if (!filters.includeExpired) {
    conditions.push(
      sql`(${memoryEntries.expiresAt} IS NULL OR ${memoryEntries.expiresAt} > ${now.getTime()})`,
    );
  }
  const query = db.select().from(memoryEntries);
  const filtered = conditions.length > 0 ? query.where(and(...conditions)) : query;
  const rows = filtered
    .orderBy(desc(memoryEntries.updatedAt), desc(memoryEntries.createdAt))
    .limit(filters.limit ?? 200)
    .all();
  return rows.map(toEntry);
}

export async function listMemoryVersions(
  memoryId: string,
  options: { db?: Database; limit?: number } = {},
): Promise<MemoryVersion[]> {
  const db = options.db ?? (await getDb());
  const rows = db
    .select()
    .from(memoryVersions)
    .where(eq(memoryVersions.memoryId, memoryId))
    .orderBy(desc(memoryVersions.revision))
    .limit(options.limit ?? 20)
    .all();
  return rows.map(snapshotToVersion);
}

export async function listRecentAutoMemoriesForProject(
  projectId: string,
  options: { db?: Database; limit?: number } = {},
): Promise<MemoryEntry[]> {
  const db = options.db ?? (await getDb());
  const rows = db
    .select()
    .from(memoryEntries)
    .where(
      and(
        eq(memoryEntries.source, "auto_extracted"),
        isNull(memoryEntries.deletedAt),
        sql`(${memoryEntries.projectId} = ${projectId} OR ${memoryEntries.sourceRef} IN (SELECT id FROM agent_runs WHERE project_id = ${projectId}))`,
      ),
    )
    .orderBy(desc(memoryEntries.createdAt))
    .limit(options.limit ?? 5)
    .all();
  return rows.map(toEntry);
}
