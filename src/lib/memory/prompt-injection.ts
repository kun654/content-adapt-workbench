import type { Database } from "@/lib/db";
import { getDb } from "@/lib/db";
import {
  DEFAULT_MEMORY_CHAR_BUDGET,
  DEFAULT_MEMORY_SEARCH_LIMIT,
  searchMemories,
  type MemorySearchHit,
  type MemorySearchResult,
} from "./search";
import { getStylePreferencesSync } from "./preferences";
import type {
  MemoryEmojiUsage,
  MemoryLengthPreference,
  StylePreferences,
} from "./types";

const LENGTH_LABELS: Record<MemoryLengthPreference, string> = {
  short: "短",
  medium: "中",
  long: "长",
};

const EMOJI_LABELS: Record<MemoryEmojiUsage, string> = {
  avoid: "不使用",
  sparing: "克制使用",
  free: "自由使用",
};

export function formatStylePreferences(preferences: StylePreferences): string {
  const lines = [
    `版本：${preferences.revision}`,
    `语气：${preferences.tone.trim() || "未指定"}`,
    `篇幅：${LENGTH_LABELS[preferences.lengthPreference]}`,
    `emoji 使用：${EMOJI_LABELS[preferences.emojiUsage]}`,
    `标签数量：${preferences.tagCount === null ? "未指定" : preferences.tagCount}`,
    `常用表达：${
      preferences.commonPhrases.length > 0 ? preferences.commonPhrases.join("；") : "未指定"
    }`,
    `禁用词：${
      preferences.bannedWords.length > 0 ? preferences.bannedWords.join("；") : "未指定"
    }`,
  ];
  return lines.join("\n");
}

export function formatMemoryHits(hits: MemorySearchHit[]): string {
  if (hits.length === 0) {
    return "（暂无相关长期记忆）";
  }
  return hits
    .map((hit, index) => {
      const lines = [
        `${index + 1}. [${hit.entry.kind}/${hit.entry.scope}] ${hit.injectedContent}`,
        `   来源：${hit.entry.source}（${hit.entry.sourceRef}），置信度 ${hit.entry.confidence.toFixed(2)}，重要度 ${hit.entry.importance}`,
      ];
      if (hit.entry.expiresAt) {
        lines.push(`   有效期至：${hit.entry.expiresAt.toISOString()}`);
      }
      return lines.join("\n");
    })
    .join("\n");
}

export type MemoryPromptContext = {
  preferences: StylePreferences;
  preferencesText: string;
  search: MemorySearchResult;
  memoriesText: string;
  injectedMemoryIds: string[];
  injectedMemories: Array<{
    id: string;
    scope: MemorySearchResult["selectedSources"][number]["scope"];
    kind: MemorySearchResult["selectedSources"][number]["kind"];
    source: MemorySearchResult["selectedSources"][number]["source"];
    sourceRef: string;
  }>;
};

export async function buildMemoryPromptContext(input: {
  projectId?: string;
  query?: string;
  now?: Date;
  limit?: number;
  charBudget?: number;
  db?: Database;
}): Promise<MemoryPromptContext> {
  const db = input.db ?? (await getDb());
  const now = input.now ?? new Date();
  const preferences = getStylePreferencesSync(db, now);
  const search = await searchMemories(
    {
      query: input.query ?? "",
      ...(input.projectId
        ? { projectId: input.projectId }
        : { scope: "global" as const }),
      limit: input.limit ?? DEFAULT_MEMORY_SEARCH_LIMIT,
      charBudget: input.charBudget ?? DEFAULT_MEMORY_CHAR_BUDGET,
      now,
    },
    { db },
  );
  const memoriesText = formatMemoryHits(search.hits);
  return {
    preferences,
    preferencesText: formatStylePreferences(preferences),
    search,
    memoriesText,
    injectedMemoryIds: search.selectedIds,
    injectedMemories: search.selectedSources.map((source) => ({
      id: source.id,
      scope: source.scope,
      kind: source.kind,
      source: source.source,
      sourceRef: source.sourceRef,
    })),
  };
}

export { formatStylePreferences as formatPreferencesForPrompt };
