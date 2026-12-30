import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db";
import { agentRunEvents, agentRuns, usageLedger } from "@/lib/db/schema";
import { sql } from "drizzle-orm";
import {
  createAutoExtractedMemory,
  hashMemoryContent,
  listMemoryEntries,
  normalizeMemoryContent,
} from "./entries";
import { getStylePreferencesSync } from "./preferences";
import {
  MEMORY_KINDS,
  MEMORY_SCOPES,
  type StylePreferences,
} from "./types";
import type { MemoryEntry, MemoryKind, MemoryScope } from "./types";

export const AUTO_MEMORY_CANDIDATE_LIMIT = 3;

const candidateExpiresAtSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || !Number.isNaN(Date.parse(value)), {
    message: "有效期时间格式无效",
  })
  .nullable()
  .optional();

export const autoMemoryCandidateSchema = z
  .object({
    kind: z.enum(MEMORY_KINDS),
    scope: z.enum(MEMORY_SCOPES),
    content: z.string().trim().min(1).max(1000),
    evidence_quote: z.string().trim().min(1).max(500),
    confidence: z.number().min(0).max(1),
    importance: z.number().int().min(1).max(5),
    expires_at: candidateExpiresAtSchema,
  })
  .strict();

export const autoMemoryExtractionSchema = z
  .object({
    candidates: z.array(autoMemoryCandidateSchema).max(AUTO_MEMORY_CANDIDATE_LIMIT),
  })
  .strict();

export type AutoMemoryCandidate = z.infer<typeof autoMemoryCandidateSchema>;

export const AUTO_MEMORY_SYSTEM_PROMPT = [
  "你是自媒体内容运营工作台的记忆抽取器。",
  "只输出 JSON：{\"candidates\":[...]}，候选最多 3 条，没有值得长期记住的内容时返回 {\"candidates\":[]}。",
  "每条候选必须包含 kind（fact/decision/lesson/open_loop）、scope（global/project）、content、evidence_quote、confidence（0-1）、importance（1-5），可选 expires_at。",
  "evidence_quote 必须逐字来自本次最终用户输入或最终助手答复。",
  "只提取可长期复用的结论：风格偏好、已确认决策、有效经验、未完成事项；不要保存整段对话、过程流水、密钥/凭据、一次性闲聊或猜测。",
].join("\n");

export function buildAutoMemoryExtractionPrompt(input: {
  userInput: string;
  assistantReply: string;
}): string {
  return [
    "请根据以下最终用户输入与最终助手答复，抽取最多 3 条值得长期记忆的候选。",
    "## 最终用户输入",
    input.userInput,
    "## 最终助手答复",
    input.assistantReply,
  ].join("\n\n");
}

export type AutoMemoryExtractionModelResult = {
  output: unknown;
  provider: string;
  model: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    costMicros: number;
  };
};

export type AutoMemoryExtractionModel = (request: {
  systemPrompt: string;
  prompt: string;
  userInput: string;
  assistantReply: string;
}) => Promise<AutoMemoryExtractionModelResult>;

export type AutoMemoryExtractionResult = {
  status: "skipped" | "extracted" | "failed";
  reason?: string;
  writtenIds: string[];
  modelCalls: number;
};

type CheckpointMessage = {
  role?: string;
  content?: unknown;
};

function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (typeof block !== "object" || block === null) return "";
      const record = block as Record<string, unknown>;
      return record.type === "text" && typeof record.text === "string" ? record.text : "";
    })
    .join("");
}

function extractFinalTexts(
  checkpoint: unknown,
): { userInput: string; assistantReply: string } | null {
  if (typeof checkpoint !== "object" || checkpoint === null) return null;
  const messages = (checkpoint as { messages?: unknown }).messages;
  if (!Array.isArray(messages)) return null;
  const typed = messages as CheckpointMessage[];
  let userInput = "";
  let assistantReply = "";
  for (const message of typed) {
    const text = extractMessageText(message.content).trim();
    if (!text) continue;
    if (message.role === "user") userInput = text;
    if (message.role === "assistant") assistantReply = text;
  }
  if (!userInput && !assistantReply) return null;
  return { userInput, assistantReply };
}

function appendExtractionEvent(
  db: Database,
  runId: string,
  type: "memory.extracted" | "memory.extraction_failed",
  payload: Record<string, unknown>,
  now: Date,
): void {
  const last = db
    .select({ seq: agentRunEvents.seq })
    .from(agentRunEvents)
    .where(eq(agentRunEvents.runId, runId))
    .orderBy(sql`${agentRunEvents.seq} DESC`)
    .limit(1)
    .get();
  const seq = (last?.seq ?? 0) + 1;
  db.insert(agentRunEvents)
    .values({
      id: randomUUID(),
      runId,
      seq,
      type,
      payloadJson: payload,
      createdAt: now,
    })
    .run();
}

function hasExtractionEvent(db: Database, runId: string): boolean {
  const existing = db
    .select({ id: agentRunEvents.id })
    .from(agentRunEvents)
    .where(
      and(
        eq(agentRunEvents.runId, runId),
        inArray(agentRunEvents.type, ["memory.extracted", "memory.extraction_failed"]),
      ),
    )
    .limit(1)
    .get();
  return existing !== undefined;
}

const SENSITIVE_PATTERNS = [
  /sk-[a-z0-9_-]{10,}/i,
  /bearer\s+[a-z0-9._-]{8,}/i,
  /(api[_-]?key|password|passwd|secret|access[_-]?token|refresh[_-]?token)\s*[:=：]\s*\S+/i,
  /(密码|密钥|令牌)\s*[:=：是为]\s*\S+/,
  /(身份证号?|银行卡号?)\s*[:=：]?\s*\d{6,}/,
];

const CHATTER_OR_SPECULATION_PATTERNS = [
  /^(?:用户)?(?:只是)?在?(?:闲聊|打招呼|寒暄)/,
  /(?:纯属猜测|只是猜测|可能是|大概是|也许是|或许是|猜的)/,
  /^(?:你好|您好|谢谢|哈哈|好的|嗯|ok)[!,，。.！？\s]*$/i,
];

function isSensitive(text: string): boolean {
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
}

function isChatterOrSpeculation(text: string): boolean {
  return CHATTER_OR_SPECULATION_PATTERNS.some((pattern) => pattern.test(text));
}

function compareForm(text: string): string {
  return normalizeMemoryContent(text).replace(/[\p{P}\p{S}\s]/gu, "");
}

function areNearDuplicate(a: string, b: string): boolean {
  const left = compareForm(a);
  const right = compareForm(b);
  if (!left || !right) return false;
  if (left === right) return true;
  if (Math.min(left.length, right.length) >= 6 && (left.includes(right) || right.includes(left))) {
    return true;
  }
  if (left.length < 2 || right.length < 2) return false;
  const leftPairs = new Set<string>();
  for (let index = 0; index < left.length - 1; index += 1) {
    leftPairs.add(left.slice(index, index + 2));
  }
  let intersection = 0;
  const rightPairs = new Set<string>();
  for (let index = 0; index < right.length - 1; index += 1) {
    const pair = right.slice(index, index + 2);
    rightPairs.add(pair);
    if (leftPairs.has(pair)) intersection += 1;
  }
  const union = leftPairs.size + rightPairs.size - intersection;
  return union > 0 && intersection / union >= 0.85;
}

function conflictsWithPreferences(
  candidate: AutoMemoryCandidate,
  preferences: StylePreferences,
): boolean {
  const normalizedContent = normalizeMemoryContent(candidate.content);
  const explicitValues = [
    preferences.tone,
    ...preferences.commonPhrases,
    ...preferences.bannedWords,
  ]
    .map((value) => normalizeMemoryContent(value))
    .filter((value) => value.length >= 2);
  return explicitValues.some((value) => normalizedContent.includes(value));
}

function filterCandidate(
  candidate: AutoMemoryCandidate,
  input: {
    userInput: string;
    assistantReply: string;
    preferences: StylePreferences;
    existingEntries: MemoryEntry[];
  },
): string | null {
  const quote = candidate.evidence_quote.trim();
  if (!input.userInput.includes(quote) && !input.assistantReply.includes(quote)) {
    return "evidence_not_found";
  }
  const combined = `${candidate.content}\n${quote}`;
  if (isSensitive(combined)) {
    return "sensitive";
  }
  if (isChatterOrSpeculation(candidate.content)) {
    return "chatter_or_speculation";
  }
  if (conflictsWithPreferences(candidate, input.preferences)) {
    return "preference_conflict";
  }
  for (const existing of input.existingEntries) {
    if (areNearDuplicate(candidate.content, existing.content)) {
      return existing.source === "auto_extracted" ? "duplicate" : "conflict";
    }
  }
  return null;
}

export async function runAutoMemoryExtraction(input: {
  db: Database;
  runId: string;
  now?: Date;
  extractModel?: AutoMemoryExtractionModel;
}): Promise<AutoMemoryExtractionResult> {
  const { db, runId } = input;
  const now = input.now ?? new Date();
  const preferences = getStylePreferencesSync(db, now);
  if (!preferences.autoMemoryEnabled) {
    return { status: "skipped", reason: "auto_memory_disabled", writtenIds: [], modelCalls: 0 };
  }
  const run = db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
  if (!run || run.status !== "done") {
    return { status: "skipped", reason: "run_not_done", writtenIds: [], modelCalls: 0 };
  }
  if (hasExtractionEvent(db, runId)) {
    return { status: "skipped", reason: "already_processed", writtenIds: [], modelCalls: 0 };
  }
  if (!input.extractModel) {
    return { status: "skipped", reason: "model_unavailable", writtenIds: [], modelCalls: 0 };
  }
  const texts = extractFinalTexts(run.checkpointJson);
  if (!texts) {
    return { status: "skipped", reason: "no_final_text", writtenIds: [], modelCalls: 0 };
  }

  let modelResult: AutoMemoryExtractionModelResult;
  try {
    modelResult = await input.extractModel({
      systemPrompt: AUTO_MEMORY_SYSTEM_PROMPT,
      prompt: buildAutoMemoryExtractionPrompt(texts),
      userInput: texts.userInput,
      assistantReply: texts.assistantReply,
    });
  } catch {
    appendExtractionEvent(db, runId, "memory.extraction_failed", { run_id: runId, reason: "model_error" }, now);
    return { status: "failed", reason: "model_error", writtenIds: [], modelCalls: 1 };
  }

  db.transaction(
    (tx) => {
      tx.insert(usageLedger)
        .values({
          id: randomUUID(),
          runId,
          provider: modelResult.provider,
          model: modelResult.model,
          promptTokens: modelResult.usage.inputTokens,
          completionTokens: modelResult.usage.outputTokens,
          costMicros: modelResult.usage.costMicros,
          createdAt: now,
        })
        .run();
      tx.update(agentRuns)
        .set({
          inputTokens: sql`${agentRuns.inputTokens} + ${modelResult.usage.inputTokens}`,
          outputTokens: sql`${agentRuns.outputTokens} + ${modelResult.usage.outputTokens}`,
          costMicros: sql`${agentRuns.costMicros} + ${modelResult.usage.costMicros}`,
          updatedAt: now,
        })
        .where(eq(agentRuns.id, runId))
        .run();
    },
    { behavior: "immediate" },
  );

  const parsed = autoMemoryExtractionSchema.safeParse(modelResult.output);
  if (!parsed.success) {
    appendExtractionEvent(
      db,
      runId,
      "memory.extraction_failed",
      { run_id: runId, reason: "validation_failed" },
      now,
    );
    return { status: "failed", reason: "validation_failed", writtenIds: [], modelCalls: 1 };
  }

  try {
    const existingEntries = await listMemoryEntries(
      { includeDeleted: false, includeExpired: true, limit: 500 },
      { db },
    );
    const writtenIds: string[] = [];
    const skipped: string[] = [];
    for (const candidate of parsed.data.candidates) {
      const skipReason = filterCandidate(candidate, {
        userInput: texts.userInput,
        assistantReply: texts.assistantReply,
        preferences,
        existingEntries,
      });
      if (skipReason) {
        skipped.push(skipReason);
        continue;
      }
      if (candidate.scope === "project" && !run.projectId) {
        skipped.push("no_project");
        continue;
      }
      const idempotencyKey = `auto:${runId}:${hashMemoryContent(candidate.content)}`;
      const result = await createAutoExtractedMemory(
        {
          scope: candidate.scope,
          projectId: candidate.scope === "project" ? run.projectId : null,
          kind: candidate.kind,
          content: candidate.content,
          structured: { evidence_quote: candidate.evidence_quote.trim() },
          confidence: Math.min(candidate.confidence, 0.5),
          importance: candidate.importance,
          expires_at: candidate.expires_at ?? null,
          idempotency_key: idempotencyKey,
        },
        { runId },
        { db, now },
      );
      if (!result.ok) {
        if (result.reason === "idempotency_conflict") {
          skipped.push("idempotency_conflict");
          continue;
        }
        throw new Error(`memory_write_${result.reason}`);
      }
      if (result.replayed) {
        skipped.push("replayed");
        continue;
      }
      writtenIds.push(result.entry.id);
      existingEntries.push({
        id: result.entry.id,
        projectId: result.entry.projectId,
        scope: result.entry.scope as MemoryScope,
        kind: result.entry.kind as MemoryKind,
        content: result.entry.content,
        structured: result.entry.structured,
        source: result.entry.source,
        sourceRef: result.entry.sourceRef,
        confidence: result.entry.confidence,
        importance: result.entry.importance,
        expiresAt: result.entry.expiresAt ? new Date(result.entry.expiresAt) : null,
        revision: result.entry.revision,
        embedding: null,
        deletedAt: result.entry.deletedAt ? new Date(result.entry.deletedAt) : null,
        createdAt: new Date(result.entry.createdAt),
        updatedAt: new Date(result.entry.updatedAt),
      });
    }
    appendExtractionEvent(
      db,
      runId,
      "memory.extracted",
      {
        run_id: runId,
        written_count: writtenIds.length,
        memory_ids: writtenIds,
        skipped_count: skipped.length,
      },
      now,
    );
    return { status: "extracted", writtenIds, modelCalls: 1 };
  } catch {
    appendExtractionEvent(
      db,
      runId,
      "memory.extraction_failed",
      { run_id: runId, reason: "write_failed" },
      now,
    );
    return { status: "failed", reason: "write_failed", writtenIds: [], modelCalls: 1 };
  }
}
