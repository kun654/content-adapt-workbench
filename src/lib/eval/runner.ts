import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  fauxText,
  fauxToolCall,
  type FauxResponseFactory,
} from "@/lib/ai";
import {
  approveApproval,
  rejectApproval,
} from "@/lib/agent/approvals";
import { loadAgentConfig } from "@/lib/agent/config";
import { createAgentRun } from "@/lib/agent/store";
import { runWorkerOnce } from "@/lib/agent/worker";
import {
  closeDatabase,
  getDb,
  type Database,
} from "@/lib/db";
import {
  agentRuns,
  approvals,
  contentProjects,
  memoryEntries,
  platformVariants,
  stylePreferences,
  toolCalls,
  trafficRecords,
  usageLedger,
  weeklyReports,
} from "@/lib/db/schema";
import { createManualMemory } from "@/lib/memory/entries";
import { getStylePreferencesSync, updateStylePreferences } from "@/lib/memory/preferences";
import { silentLogger } from "@/lib/observability/logger";
import { redactSensitiveText, sensitiveEnvValues } from "@/lib/observability/redact";
import { createProject } from "@/lib/projects/service";
import { DEFAULT_TIME_ZONE, toDateKey } from "@/lib/shared/time";
import {
  ensureBuiltinSkills,
  listSkills,
  setSkillEnabled,
} from "@/lib/skills/service";
import { evaluateExpectations } from "./assertions";
import type { EvalCaseDefinition, EvalScriptStep } from "./schema";
import type {
  EvalCaseResult,
  EvalCaseRunOptions,
  EvalObservation,
} from "./types";

export const DEFAULT_EVAL_BASE_TIME = new Date("2026-12-30T02:00:00.000Z");

const BUDGET_ENV_KEYS = [
  "AGENT_DAILY_TOKEN_BUDGET",
  "AGENT_TOTAL_TOKEN_BUDGET",
  "AGENT_DAILY_COST_BUDGET_MICROS",
  "AGENT_TOTAL_COST_BUDGET_MICROS",
] as const;

const ENV_KEYS_WE_SET = [
  "DATABASE_PATH",
  "MODEL_PROVIDER",
  "MODEL_NAME",
  "FAKE_MODEL_SCRIPT",
] as const;

function substitutePlaceholders(value: unknown, projectId: string): unknown {
  if (typeof value === "string") {
    return value === "{{projectId}}" ? projectId : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => substitutePlaceholders(item, projectId));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(record)) {
      result[key] = substitutePlaceholders(item, projectId);
    }
    return result;
  }
  return value;
}

function buildFakeResponder(
  script: readonly EvalScriptStep[],
  projectId: string,
): FauxResponseFactory {
  let index = 0;
  return () => {
    const step = script[index];
    index += 1;
    if (!step) {
      return fauxAssistantMessage("评测脚本已结束。");
    }
    if (step.type === "error") {
      return fauxAssistantMessage("", {
        stopReason: "error",
        errorMessage: step.message,
      });
    }
    if (step.type === "text") {
      return fauxAssistantMessage(step.text);
    }
    const blocks = [
      ...(step.text ? [fauxText(step.text)] : []),
      ...step.calls.map((call, callIndex) =>
        fauxToolCall(
          call.name,
          substitutePlaceholders(call.arguments, projectId) as unknown as Parameters<
            typeof fauxToolCall
          >[1],
          { id: call.id ?? `eval-call-${index}-${callIndex + 1}` },
        ),
      ),
    ];
    return fauxAssistantMessage(blocks, { stopReason: "toolUse" });
  };
}

function messageTextOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (block !== null && typeof block === "object" && "type" in block) {
        const item = block as { type?: unknown; text?: unknown };
        if (item.type === "text" && typeof item.text === "string") return item.text;
      }
      return "";
    })
    .join("");
}

function finalOutputOf(run: { checkpointJson?: { messages?: unknown } | null }): string {
  const messages = run.checkpointJson?.messages;
  if (!Array.isArray(messages)) return "";
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index] as { role?: unknown; content?: unknown };
    if (message?.role === "assistant") {
      const text = messageTextOf(message.content).trim();
      if (text) return text;
    }
  }
  return "";
}

async function seedInitialData(
  db: Database,
  def: EvalCaseDefinition,
  projectId: string,
  now: Date,
): Promise<Record<string, string>> {
  const initial = def.initial;
  const aliases: Record<string, string> = {};

  if (initial?.stylePreferences) {
    const current = getStylePreferencesSync(db, now);
    const result = await updateStylePreferences(
      { expectedRevision: current.revision, ...initial.stylePreferences },
      { db, now },
    );
    if (!result.ok) {
      throw new Error(`Seed 风格偏好失败：${result.message}`);
    }
  }

  for (const [index, memory] of (initial?.memories ?? []).entries()) {
    const result = await createManualMemory(
      {
        scope: memory.scope,
        ...(memory.scope === "project" ? { projectId } : {}),
        kind: memory.kind,
        content: memory.content,
        ...(memory.importance !== undefined ? { importance: memory.importance } : {}),
        ...(memory.confidence !== undefined ? { confidence: memory.confidence } : {}),
        idempotency_key: `eval:${def.id}:${memory.key}:${index}`,
      },
      { db, now },
    );
    if (!result.ok) {
      throw new Error(`Seed 记忆 ${memory.key} 失败：${result.message}`);
    }
    aliases[memory.key] = result.entry.id;
  }

  if (initial?.skills) {
    ensureBuiltinSkills(db, { now });
    const all = listSkills(db);
    for (const slug of initial.skills.disabled) {
      const skill = all.find((item) => item.slug === slug);
      if (!skill) throw new Error(`Seed 停用技能失败：未找到内置技能 ${slug}`);
      setSkillEnabled(db, { skillId: skill.id, enabled: false }, { now });
    }
    for (const slug of initial.skills.enabled) {
      const skill = all.find((item) => item.slug === slug);
      if (!skill) throw new Error(`Seed 启用技能失败：未找到内置技能 ${slug}`);
      setSkillEnabled(db, { skillId: skill.id, enabled: true }, { now });
    }
  }

  const statDate = toDateKey(new Date(), DEFAULT_TIME_ZONE);
  for (const [index, row] of (initial?.traffic ?? []).entries()) {
    db.insert(trafficRecords)
      .values({
        id: randomUUID(),
        recordKey: `eval:${def.id}:${index}`,
        statDate,
        platform: row.platform,
        contentProjectId: projectId,
        externalId: `eval-${index}`,
        title: row.title,
        views: row.views,
        likes: row.likes,
        comments: row.comments,
        shares: row.shares,
        favorites: row.favorites,
        followerDelta: row.followerDelta ?? null,
        source: "csv",
        syncedAt: now,
      })
      .run();
  }

  return aliases;
}

function buildObservation(
  db: Database,
  runId: string,
  projectId: string,
  memoryAliases: Record<string, string>,
): EvalObservation {
  const run = db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
  const callRows = db
    .select()
    .from(toolCalls)
    .where(eq(toolCalls.runId, runId))
    .orderBy(sql`rowid`)
    .all();
  const approvalRows = db
    .select()
    .from(approvals)
    .where(eq(approvals.runId, runId))
    .orderBy(sql`rowid`)
    .all();
  const usageRows = db.select().from(usageLedger).where(eq(usageLedger.runId, runId)).all();
  const projectRow = db
    .select()
    .from(contentProjects)
    .where(eq(contentProjects.id, projectId))
    .get();
  const variantRows = db
    .select()
    .from(platformVariants)
    .where(eq(platformVariants.projectId, projectId))
    .orderBy(sql`rowid`)
    .all();
  const memoryRows = db.select().from(memoryEntries).orderBy(sql`rowid`).all();
  const reportRows = db
    .select()
    .from(weeklyReports)
    .orderBy(desc(weeklyReports.createdAt), desc(weeklyReports.id))
    .all();
  const prefsRow = db
    .select()
    .from(stylePreferences)
    .where(eq(stylePreferences.id, "default"))
    .get();

  const idToAlias = new Map(Object.entries(memoryAliases).map(([key, id]) => [id, key]));
  const promptPlan = run?.promptPlanJson ?? null;
  const pricedRows = usageRows.filter((row) => row.costStatus === "priced");
  const unpricedRows = usageRows.filter((row) => row.costStatus !== "priced");
  const pricedCost = pricedRows.reduce((sum, row) => sum + (row.costMicros ?? 0), 0);
  const costMicros =
    usageRows.length === 0
      ? 0
      : pricedRows.length > 0
        ? pricedCost
        : null;

  return {
    runStatus: run?.status ?? "missing",
    errorKind: run?.errorKind ?? null,
    errorMessage: run?.errorMessage ?? null,
    output: run ? finalOutputOf(run) : "",
    steps: run?.checkpointJson?.step ?? 0,
    promptTokens: usageRows.reduce((sum, row) => sum + row.promptTokens, 0),
    completionTokens: usageRows.reduce((sum, row) => sum + row.completionTokens, 0),
    totalCalls: usageRows.length,
    pricedCalls: pricedRows.length,
    unpricedCalls: unpricedRows.length,
    costMicros,
    toolCalls: callRows.map((row) => ({
      name: row.toolName,
      status: row.status,
      errorMessage: row.errorMessage,
    })),
    approvals: approvalRows.map((row) => ({
      toolName: row.toolName,
      status: row.status,
      reason: row.reason,
    })),
    promptPlan: promptPlan
      ? {
          systemPrompt: promptPlan.systemPrompt,
          injectedMemoryIds: promptPlan.injectedMemoryIds ?? [],
          skillSlugs: (promptPlan.skills ?? []).map((skill) => skill.slug),
          dataSourceTools: promptPlan.dataSourceTools ?? [],
          availableTools: (promptPlan.availableTools ?? []).map((tool) => tool.name),
        }
      : null,
    project: projectRow
      ? {
          masterTitle: projectRow.title,
          masterBody: projectRow.body,
          status: projectRow.status,
          variants: variantRows.map((row) => ({
            platform: row.platform,
            batch: row.batch,
            titleCandidates: row.titleCandidates,
          })),
        }
      : null,
    memories: memoryRows.map((row) => ({
      id: row.id,
      key: idToAlias.get(row.id) ?? null,
      scope: row.scope,
      kind: row.kind,
      content: row.content,
      source: row.source,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    })),
    reports: reportRows.map((row) => ({
      id: row.id,
      generationMethod: row.generationMethod,
      views: row.summaryJson?.traffic?.totals?.views ?? 0,
      narrative: row.summaryJson?.aiNarrative ?? null,
    })),
    preferences: prefsRow
      ? {
          tone: prefsRow.tone,
          lengthPreference: prefsRow.lengthPreference,
          emojiUsage: prefsRow.emojiUsage,
          revision: prefsRow.revision,
        }
      : null,
  };
}

function emptyObservation(): EvalObservation {
  return {
    runStatus: "missing",
    errorKind: null,
    errorMessage: null,
    output: "",
    steps: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalCalls: 0,
    pricedCalls: 0,
    unpricedCalls: 0,
    costMicros: 0,
    toolCalls: [],
    approvals: [],
    promptPlan: null,
    project: null,
    memories: [],
    reports: [],
    preferences: null,
  };
}

export async function runEvalCase(
  def: EvalCaseDefinition,
  options: EvalCaseRunOptions = {},
): Promise<EvalCaseResult> {
  const startedAt = Date.now();
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), `workbench-eval-${def.id}-`));
  const dbPath = path.join(tempRoot, "eval.db");
  const originalEnv = new Map<string, string | undefined>();
  for (const key of ENV_KEYS_WE_SET) {
    originalEnv.set(key, process.env[key]);
  }
  const baseEnv = options.env ?? process.env;
  const agentEnv: NodeJS.ProcessEnv = {
    ...baseEnv,
    MODEL_PROVIDER: "fake",
    MODEL_NAME: "fake-model",
    FAKE_MODEL_SCRIPT: "e2e-workbench",
  };
  for (const key of BUDGET_ENV_KEYS) {
    delete agentEnv[key];
  }
  delete agentEnv.OBSERVABILITY_EXPORT;

  let observation = emptyObservation();
  let memoryAliases: Record<string, string> = {};
  const failures: string[] = [];
  let runId = "";

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  const execute = async (): Promise<void> => {
    await closeDatabase();
    process.env.DATABASE_PATH = dbPath;
    process.env.MODEL_PROVIDER = "fake";
    process.env.MODEL_NAME = "fake-model";
    process.env.FAKE_MODEL_SCRIPT = "e2e-workbench";
    const db = await getDb();
    const baseMs = (options.baseTime ?? DEFAULT_EVAL_BASE_TIME).getTime();
    let tick = 0;
    const clock = (): Date => {
      const current = new Date(baseMs + tick * 10);
      tick += 1;
      return current;
    };
    const now = clock();
    const projectSpec = def.initial?.project ?? {
      title: "评测内容项目",
      body: "这是评测使用的虚构母稿正文。",
    };
    const project = await createProject({
      title: projectSpec.title,
      body: projectSpec.body,
    });
    memoryAliases = await seedInitialData(db, def, project.id, now);

    const runtime = createFakeModelRuntime({
      respond: buildFakeResponder(def.script, project.id),
    });
    const created = await createAgentRun(
      {
        projectId: project.id,
        input: def.input,
        permissionMode: def.permissionMode,
      },
      { db, env: agentEnv, now: clock },
    );
    runId = created.runId;

    const agentConfig = loadAgentConfig(agentEnv);
    const maxIterations = options.maxIterations ?? 12;
    let decisionIndex = 0;
    for (let iteration = 0; iteration < maxIterations; iteration += 1) {
      if (timedOut) break;
      const outcome = await runWorkerOnce({
        db,
        runtime,
        env: agentEnv,
        config: agentConfig,
        owner: `eval-${def.id}`,
        clock,
        logger: silentLogger(),
        shutdownSignal: controller.signal,
      });
      if (outcome.kind === "idle" || outcome.kind === "completed" || outcome.kind === "failed") {
        break;
      }
      if (outcome.kind === "waiting_approval") {
        const decision = def.approvalDecisions[decisionIndex];
        decisionIndex += 1;
        if (!decision) break;
        if (decision.action === "approve") {
          approveApproval(db, {
            runId: outcome.runId,
            approvalId: outcome.approvalId,
            now: clock(),
          });
        } else {
          rejectApproval(db, {
            runId: outcome.runId,
            approvalId: outcome.approvalId,
            reason: decision.reason,
            now: clock(),
          });
        }
        continue;
      }
      if (outcome.kind === "lease_lost") {
        failures.push("Worker 丢失租约");
        break;
      }
    }
    if (timedOut) {
      failures.push(`用例执行超时（${def.timeoutMs}ms）`);
    }
    if (runId) {
      observation = buildObservation(db, runId, project.id, memoryAliases);
    }
    if (!timedOut) {
      failures.push(
        ...evaluateExpectations({
          expected: def.expected,
          observation,
          memoryAliases,
        }),
      );
    }
  };

  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new Error(`用例执行超时（${def.timeoutMs}ms）`));
      }, def.timeoutMs);
    });
    await Promise.race([execute(), timeout]);
  } catch (error) {
    if (failures.length === 0) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    try {
      await closeDatabase();
    } catch {
      // 忽略清理失败
    }
    for (const key of ENV_KEYS_WE_SET) {
      const original = originalEnv.get(key);
      if (original === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original;
      }
    }
    await fs.rm(tempRoot, { recursive: true, force: true });
  }

  const durationMs = Date.now() - startedAt;
  const secrets = sensitiveEnvValues(baseEnv);
  const sanitizedFailures = failures.map((item) => redactSensitiveText(item, secrets));
  return {
    id: def.id,
    name: def.name,
    description: def.description,
    tags: def.tags,
    status: sanitizedFailures.length === 0 ? "passed" : "failed",
    durationMs,
    steps: observation.steps,
    promptTokens: observation.promptTokens,
    completionTokens: observation.completionTokens,
    totalCalls: observation.totalCalls,
    unpricedCalls: observation.unpricedCalls,
    costMicros: observation.costMicros,
    output: redactSensitiveText(observation.output, secrets),
    failures: sanitizedFailures,
    toolCalls: observation.toolCalls.map((call) => `${call.name}:${call.status}`),
    approvals: observation.approvals.map((item) => `${item.toolName}:${item.status}`),
  };
}
