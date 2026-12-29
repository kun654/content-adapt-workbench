import type { Database } from "@/lib/db";
import { getDb } from "@/lib/db";
import { createEditLearningMemory, hashMemoryContent, type MemoryMutationResult } from "./entries";
import { getStylePreferencesSync } from "./preferences";

export type VariantEditFields = {
  titleCandidates: string[];
  selectedTitleIndex: number;
  body: string;
  tags: string[];
  intro: string;
  coverText: string;
};

export type VariantEditLearningInput = {
  projectId: string;
  platform: string;
  variantId: string;
  updatedAt: Date;
  before: VariantEditFields;
  after: VariantEditFields;
};

export type VariantEditLearningResult = {
  enabled: boolean;
  results: Array<{
    field: string;
    result: MemoryMutationResult | { ok: false; reason: "write_failed"; message: string };
  }>;
};

const FIELD_LABELS: Record<string, string> = {
  title: "标题",
  body: "正文",
  tags: "标签",
  intro: "简介",
  coverText: "封面文案",
};

function selectedTitle(fields: VariantEditFields): string {
  const index = Math.min(
    Math.max(0, fields.selectedTitleIndex),
    Math.max(0, fields.titleCandidates.length - 1),
  );
  return fields.titleCandidates[index] ?? "";
}

function fieldValue(fields: VariantEditFields, field: string): string {
  switch (field) {
    case "title":
      return selectedTitle(fields);
    case "body":
      return fields.body;
    case "tags":
      return fields.tags.join("、");
    case "intro":
      return fields.intro;
    case "coverText":
      return fields.coverText;
    default:
      return "";
  }
}

function extractChanges(
  before: VariantEditFields,
  after: VariantEditFields,
): Array<{ field: string; newValue: string }> {
  const fields: Array<keyof VariantEditFields> = [
    "titleCandidates",
    "body",
    "tags",
    "intro",
    "coverText",
  ];
  const changes: Array<{ field: string; newValue: string }> = [];
  for (const field of fields) {
    if (field === "titleCandidates") {
      const beforeTitle = selectedTitle(before);
      const afterTitle = selectedTitle(after);
      if (
        beforeTitle !== afterTitle ||
        before.selectedTitleIndex !== after.selectedTitleIndex
      ) {
        changes.push({ field: "title", newValue: afterTitle });
      }
      continue;
    }
    const beforeValue = fieldValue(before, field);
    const afterValue = fieldValue(after, field);
    if (beforeValue !== afterValue) {
      changes.push({ field, newValue: afterValue });
    }
  }
  return changes;
}

export async function learnFromVariantEdit(
  input: VariantEditLearningInput,
  options: { db?: Database; now?: Date } = {},
): Promise<VariantEditLearningResult> {
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  const preferences = getStylePreferencesSync(db, now);
  if (!preferences.learnFromEdits) {
    return { enabled: false, results: [] };
  }
  const changes = extractChanges(input.before, input.after);
  const results: VariantEditLearningResult["results"] = [];
  for (const change of changes) {
    const label = FIELD_LABELS[change.field] ?? change.field;
    const content = `在 ${input.platform} 编辑${label}时，用户调整为：${change.newValue.slice(0, 500)}`;
    const idempotencyKey = `edit_learning:${input.projectId}:${input.platform}:${change.field}:${hashMemoryContent(change.newValue)}`;
    try {
      const result = await createEditLearningMemory(
        {
          scope: "project",
          projectId: input.projectId,
          kind: "lesson",
          content,
          structured: {
            field: change.field,
            platform: input.platform,
            variant_id: input.variantId,
          },
          confidence: 0.4,
          importance: 2,
          idempotency_key: idempotencyKey,
        },
        {
          sourceRef: `${input.projectId}:${input.platform}:${input.variantId}:${change.field}:${input.updatedAt.toISOString()}`,
        },
        { db, now },
      );
      results.push({ field: change.field, result });
    } catch {
      results.push({
        field: change.field,
        result: { ok: false, reason: "write_failed", message: "编辑学习写入失败。" },
      });
    }
  }
  return { enabled: true, results };
}
