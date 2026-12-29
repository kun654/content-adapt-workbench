import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db";
import { getDb } from "@/lib/db";
import { stylePreferences } from "@/lib/db/schema";
import {
  MEMORY_EMOJI_USAGES,
  MEMORY_LENGTH_PREFERENCES,
  type MemoryEmojiUsage,
  type MemoryLengthPreference,
  type StylePreferences,
} from "./types";

export type MemoryPreferencesPatch = {
  tone?: string;
  lengthPreference?: MemoryLengthPreference;
  emojiUsage?: MemoryEmojiUsage;
  tagCount?: number | null;
  commonPhrases?: string[];
  bannedWords?: string[];
  learnFromEdits?: boolean;
  autoMemoryEnabled?: boolean;
};

export type MemoryPreferencesValues = {
  tone: string;
  lengthPreference: MemoryLengthPreference;
  emojiUsage: MemoryEmojiUsage;
  tagCount: number | null;
  commonPhrases: string[];
  bannedWords: string[];
  learnFromEdits: boolean;
  autoMemoryEnabled: boolean;
};

export type StylePreferencesUpdateResult =
  | { ok: true; preferences: StylePreferences }
  | { ok: false; reason: "validation_error"; message: string }
  | {
      ok: false;
      reason: "revision_conflict";
      message: string;
      current: StylePreferences;
      draft: MemoryPreferencesValues;
    };

const listItemSchema = z.string().trim().min(1).max(80);

export const stylePreferencesPatchSchema = z
  .object({
    tone: z.string().trim().max(200).optional(),
    lengthPreference: z.enum(MEMORY_LENGTH_PREFERENCES).optional(),
    emojiUsage: z.enum(MEMORY_EMOJI_USAGES).optional(),
    tagCount: z.number().int().min(0).max(20).nullable().optional(),
    commonPhrases: z.array(listItemSchema).max(30).optional(),
    bannedWords: z.array(listItemSchema).max(60).optional(),
    learnFromEdits: z.boolean().optional(),
    autoMemoryEnabled: z.boolean().optional(),
  })
  .strict();

export const stylePreferencesUpdateSchema = stylePreferencesPatchSchema
  .extend({ expectedRevision: z.number().int().min(1) })
  .strict();

function dedupeList(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function toPreferences(row: typeof stylePreferences.$inferSelect): StylePreferences {
  return {
    id: row.id,
    tone: row.tone,
    lengthPreference: row.lengthPreference,
    emojiUsage: row.emojiUsage,
    tagCount: row.tagCount,
    commonPhrases: row.commonPhrasesJson ?? [],
    bannedWords: row.bannedWordsJson ?? [],
    learnFromEdits: row.learnFromEdits,
    autoMemoryEnabled: row.autoMemoryEnabled,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const DEFAULT_STYLE_PREFERENCES_ID = "default";

export function getStylePreferencesSync(db: Database, now: Date = new Date()): StylePreferences {
  const existing = db
    .select()
    .from(stylePreferences)
    .where(eq(stylePreferences.id, DEFAULT_STYLE_PREFERENCES_ID))
    .get();
  if (existing) {
    return toPreferences(existing);
  }
  db.insert(stylePreferences)
    .values({
      id: DEFAULT_STYLE_PREFERENCES_ID,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
  const created = db
    .select()
    .from(stylePreferences)
    .where(eq(stylePreferences.id, DEFAULT_STYLE_PREFERENCES_ID))
    .get();
  if (!created) {
    throw new Error("无法初始化风格偏好。");
  }
  return toPreferences(created);
}

export async function getStylePreferences(
  options: { db?: Database; now?: Date } = {},
): Promise<StylePreferences> {
  const db = options.db ?? (await getDb());
  return getStylePreferencesSync(db, options.now ?? new Date());
}

function mergePreferences(
  current: MemoryPreferencesValues,
  patch: MemoryPreferencesPatch,
): MemoryPreferencesValues {
  return {
    tone: patch.tone ?? current.tone,
    lengthPreference: patch.lengthPreference ?? current.lengthPreference,
    emojiUsage: patch.emojiUsage ?? current.emojiUsage,
    tagCount: patch.tagCount === undefined ? current.tagCount : patch.tagCount,
    commonPhrases: dedupeList(patch.commonPhrases ?? current.commonPhrases),
    bannedWords: dedupeList(patch.bannedWords ?? current.bannedWords),
    learnFromEdits: patch.learnFromEdits ?? current.learnFromEdits,
    autoMemoryEnabled: patch.autoMemoryEnabled ?? current.autoMemoryEnabled,
  };
}

export async function updateStylePreferences(
  rawInput: unknown,
  options: { db?: Database; now?: Date } = {},
): Promise<StylePreferencesUpdateResult> {
  const parsed = stylePreferencesUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "validation_error",
      message: parsed.error.issues[0]?.message ?? "风格偏好参数无效。",
    };
  }
  const { expectedRevision, ...patch } = parsed.data;
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  return db.transaction(
    (tx) => {
      const current = getStylePreferencesSync(tx, now);
      const draft = mergePreferences(current, patch);
      const updated = tx
        .update(stylePreferences)
        .set({
          tone: draft.tone,
          lengthPreference: draft.lengthPreference,
          emojiUsage: draft.emojiUsage,
          tagCount: draft.tagCount,
          commonPhrasesJson: draft.commonPhrases,
          bannedWordsJson: draft.bannedWords,
          learnFromEdits: draft.learnFromEdits,
          autoMemoryEnabled: draft.autoMemoryEnabled,
          revision: current.revision + 1,
          updatedAt: now,
        })
        .where(
          and(
            eq(stylePreferences.id, DEFAULT_STYLE_PREFERENCES_ID),
            eq(stylePreferences.revision, expectedRevision),
          ),
        )
        .returning()
        .get();
      if (!updated) {
        const latest = getStylePreferencesSync(tx, now);
        return {
          ok: false as const,
          reason: "revision_conflict" as const,
          message: "风格偏好已被更新，请基于最新版本重新提交。",
          current: latest,
          draft,
        };
      }
      return { ok: true as const, preferences: toPreferences(updated) };
    },
    { behavior: "immediate" },
  );
}
