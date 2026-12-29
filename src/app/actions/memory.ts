"use server";

import { revalidatePath } from "next/cache";
import {
  createManualMemory,
  forgetManualMemory,
  updateManualMemory,
  type MemoryMutationResult,
} from "@/lib/memory/entries";
import {
  updateStylePreferences,
  type MemoryPreferencesValues,
} from "@/lib/memory/preferences";
import {
  MEMORY_KINDS,
  MEMORY_LENGTH_PREFERENCES,
  MEMORY_EMOJI_USAGES,
  MEMORY_SCOPES,
  type MemoryEmojiUsage,
  type MemoryLengthPreference,
  type MemoryEntrySnapshot,
  type MemoryScope,
  type StylePreferences,
} from "@/lib/memory/types";
import { fieldText } from "@/lib/shared/forms";
import { parseDateTimeInput } from "@/lib/shared/time";

export type StylePreferencesActionState = {
  ok?: boolean;
  message?: string;
  conflict?: boolean;
  savedRevision?: number;
  current?: StylePreferences;
  draft?: MemoryPreferencesValues;
};

export type MemoryFormDraft = {
  scope?: string;
  projectId?: string;
  kind?: string;
  content?: string;
  confidence?: string;
  importance?: string;
  expiresAt?: string;
  expectedRevision?: string;
};

export type MemoryFormActionState = {
  ok?: boolean;
  message?: string;
  conflict?: boolean;
  current?: MemoryEntrySnapshot;
  draft?: MemoryFormDraft;
};

function forbiddenProvenanceField(formData: FormData): string | null {
  for (const forbidden of ["source", "source_ref", "sourceRef", "changedBy"]) {
    if (formData.has(forbidden)) {
      return forbidden;
    }
  }
  return null;
}

function parseListField(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePreferencesForm(formData: FormData): MemoryPreferencesValues {
  const tagCountRaw = fieldText(formData, "tagCount").trim();
  const tagCount = tagCountRaw === "" ? null : Number(tagCountRaw);
  return {
    tone: fieldText(formData, "tone").trim(),
    lengthPreference: fieldText(formData, "lengthPreference") as MemoryLengthPreference,
    emojiUsage: fieldText(formData, "emojiUsage") as MemoryEmojiUsage,
    tagCount:
      tagCount === null || Number.isFinite(tagCount) ? tagCount : Number.NaN,
    commonPhrases: parseListField(fieldText(formData, "commonPhrases")),
    bannedWords: parseListField(fieldText(formData, "bannedWords")),
    learnFromEdits: formData.get("learnFromEdits") === "on",
    autoMemoryEnabled: formData.get("autoMemoryEnabled") === "on",
  };
}

export async function saveStylePreferencesAction(
  _previousState: StylePreferencesActionState | undefined,
  formData: FormData,
): Promise<StylePreferencesActionState> {
  if (forbiddenProvenanceField(formData)) {
    return { ok: false, message: "参数包含不允许的字段。" };
  }
  const expectedRaw = fieldText(formData, "expectedRevision").trim();
  const expectedRevision = Number(expectedRaw);
  const draft = parsePreferencesForm(formData);
  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
    return { ok: false, message: "偏好版本无效，请刷新页面后重试。", draft };
  }
  if (!MEMORY_LENGTH_PREFERENCES.includes(draft.lengthPreference)) {
    return { ok: false, message: "篇幅选项无效。", draft };
  }
  if (!MEMORY_EMOJI_USAGES.includes(draft.emojiUsage)) {
    return { ok: false, message: "emoji 选项无效。", draft };
  }
  const result = await updateStylePreferences({
    ...draft,
    expectedRevision,
  });
  if (!result.ok) {
    if (result.reason === "revision_conflict") {
      return {
        ok: false,
        conflict: true,
        message: "风格偏好已被更新，请查看服务端最新版本后重新提交。",
        current: result.current,
        draft: result.draft,
      };
    }
    return { ok: false, message: result.message, draft };
  }
  revalidatePath("/settings/memory");
  return {
    ok: true,
    message: `风格偏好已保存（版本 ${result.preferences.revision}）。`,
    current: result.preferences,
    savedRevision: result.preferences.revision,
  };
}

function parseMemoryFields(formData: FormData): {
  scope?: MemoryScope;
  projectId?: string;
  kind?: string;
  content?: string;
  confidenceRaw?: string;
  importanceRaw?: string;
  expiresAtRaw?: string;
  expiresAt?: Date | null;
  expiresAtError?: boolean;
  draft: MemoryFormDraft;
} {
  const scopeRaw = fieldText(formData, "scope");
  const scope = MEMORY_SCOPES.includes(scopeRaw as MemoryScope)
    ? (scopeRaw as MemoryScope)
    : undefined;
  const projectId = fieldText(formData, "projectId").trim();
  const kind = fieldText(formData, "kind").trim();
  const content = fieldText(formData, "content");
  const confidenceRaw = fieldText(formData, "confidence").trim();
  const importanceRaw = fieldText(formData, "importance").trim();
  const expiresAtRaw = fieldText(formData, "expiresAt").trim();
  let expiresAt: Date | null = null;
  let expiresAtError = false;
  if (expiresAtRaw) {
    expiresAt = parseDateTimeInput(expiresAtRaw);
    if (!expiresAt) expiresAtError = true;
  }
  return {
    scope,
    projectId: projectId || undefined,
    kind,
    content,
    confidenceRaw,
    importanceRaw,
    expiresAtRaw,
    expiresAt,
    expiresAtError,
    draft: {
      scope: scopeRaw,
      projectId,
      kind,
      content,
      confidence: confidenceRaw,
      importance: importanceRaw,
      expiresAt: expiresAtRaw,
    },
  };
}

function failureState(
  result: Extract<MemoryMutationResult, { ok: false }>,
  draft: MemoryFormDraft,
): MemoryFormActionState {
  if (result.reason === "revision_conflict" || result.reason === "idempotency_conflict") {
    return {
      ok: false,
      conflict: true,
      message:
        result.reason === "revision_conflict"
          ? "记忆已被更新，请查看服务端最新版本后以最新 revision 重新提交。"
          : "幂等键冲突：该幂等键已用于不同内容的写入。",
      current: result.current,
      draft: {
        ...draft,
        ...(result.reason === "revision_conflict" && result.current
          ? { expectedRevision: String(result.current.revision) }
          : {}),
      },
    };
  }
  return { ok: false, message: result.message, current: result.current, draft };
}

function revalidateMemoryPaths(projectId?: string): void {
  revalidatePath("/settings/memory");
  if (projectId) {
    revalidatePath(`/projects/${projectId}`);
  }
}

export async function createManualMemoryAction(
  _previousState: MemoryFormActionState | undefined,
  formData: FormData,
): Promise<MemoryFormActionState> {
  const forbidden = forbiddenProvenanceField(formData);
  if (forbidden) {
    return { ok: false, message: "来源信息由服务端生成，不能手动提交。" };
  }
  const parsed = parseMemoryFields(formData);
  if (!parsed.scope) {
    return { ok: false, message: "scope 无效。", draft: parsed.draft };
  }
  if (!MEMORY_KINDS.includes(parsed.kind as (typeof MEMORY_KINDS)[number])) {
    return { ok: false, message: "kind 无效。", draft: parsed.draft };
  }
  if (parsed.expiresAtError) {
    return { ok: false, message: "有效期时间格式无效。", draft: parsed.draft };
  }
  const confidence =
    parsed.confidenceRaw === "" ? 0.5 : Number(parsed.confidenceRaw);
  const importance = parsed.importanceRaw === "" ? 3 : Number(parsed.importanceRaw);
  const idempotencyKey = fieldText(formData, "idempotencyKey").trim();
  if (!idempotencyKey) {
    return { ok: false, message: "缺少幂等键，请刷新页面后重试。", draft: parsed.draft };
  }
  const result = await createManualMemory({
    scope: parsed.scope,
    projectId: parsed.scope === "project" ? parsed.projectId : undefined,
    kind: parsed.kind,
    content: parsed.content,
    confidence,
    importance,
    expires_at: parsed.expiresAt ? parsed.expiresAt.toISOString() : null,
    idempotency_key: idempotencyKey,
  });
  if (!result.ok) {
    return failureState(result, parsed.draft);
  }
  revalidateMemoryPaths(parsed.scope === "project" ? parsed.projectId : undefined);
  return {
    ok: true,
    message: `记忆已保存（版本 ${result.entry.revision}）。`,
  };
}

export async function updateManualMemoryAction(
  _previousState: MemoryFormActionState | undefined,
  formData: FormData,
): Promise<MemoryFormActionState> {
  const forbidden = forbiddenProvenanceField(formData);
  if (forbidden) {
    return { ok: false, message: "来源信息由服务端生成，不能手动提交。" };
  }
  const memoryId = fieldText(formData, "memoryId").trim();
  const expectedRaw = fieldText(formData, "expectedRevision").trim();
  const expectedRevision = Number(expectedRaw);
  const idempotencyKey = fieldText(formData, "idempotencyKey").trim();
  const { kind, content, confidenceRaw, importanceRaw, expiresAt, expiresAtError, draft } =
    parseMemoryFields(formData);
  draft.expectedRevision = expectedRaw;
  if (!memoryId || !idempotencyKey || !Number.isInteger(expectedRevision)) {
    return { ok: false, message: "更新参数无效，请刷新页面后重试。", draft };
  }
  if (!kind || !MEMORY_KINDS.includes(kind as (typeof MEMORY_KINDS)[number])) {
    return { ok: false, message: "kind 无效。", draft };
  }
  if (expiresAtError) {
    return { ok: false, message: "有效期时间格式无效。", draft };
  }
  const result = await updateManualMemory({
    memoryId,
    expectedRevision,
    kind,
    content,
    confidence: confidenceRaw === "" ? undefined : Number(confidenceRaw),
    importance: importanceRaw === "" ? undefined : Number(importanceRaw),
    expires_at: expiresAt ? expiresAt.toISOString() : null,
    idempotency_key: idempotencyKey,
  });
  if (!result.ok) {
    return failureState(result, draft);
  }
  revalidateMemoryPaths(result.entry.projectId ?? undefined);
  return {
    ok: true,
    message: `记忆已更新（版本 ${result.entry.revision}）。`,
    current: result.entry,
  };
}

export async function forgetMemoryEntryAction(formData: FormData): Promise<void> {
  if (forbiddenProvenanceField(formData)) {
    return;
  }
  const memoryId = fieldText(formData, "memoryId").trim();
  const expectedRevision = Number(fieldText(formData, "expectedRevision").trim());
  const idempotencyKey = fieldText(formData, "idempotencyKey").trim();
  const projectId = fieldText(formData, "projectId").trim();
  if (!memoryId || !idempotencyKey || !Number.isInteger(expectedRevision)) {
    return;
  }
  await forgetManualMemory({
    memoryId,
    expectedRevision,
    idempotency_key: idempotencyKey,
  });
  revalidateMemoryPaths(projectId || undefined);
}
