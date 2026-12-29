import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createFakeModelRuntime, fauxAssistantMessage } from "@/lib/ai";
import { DEFAULT_AGENT_CONFIG } from "@/lib/agent/config";
import { listRunEvents } from "@/lib/agent/events";
import { createAgentRun } from "@/lib/agent/store";
import { setupAgentDatabase, type AgentTestDatabase } from "@/lib/agent/test-helpers";
import type { AgentCheckpoint } from "@/lib/agent/types";
import { runWorkerOnce } from "@/lib/agent/worker";
import {
  agentRuns,
  memoryEntries,
  memoryVersions,
  stylePreferences,
  usageLedger,
} from "@/lib/db/schema";
import {
  runAutoMemoryExtraction,
  type AutoMemoryCandidate,
  type AutoMemoryExtractionModel,
} from "@/lib/memory/auto-extract";
import {
  createEditLearningMemory,
  createManualMemory,
  forgetManualMemory,
  hashMemoryContent,
  listMemoryEntries,
  updateManualMemory,
} from "@/lib/memory/entries";
import { getStylePreferences, updateStylePreferences } from "@/lib/memory/preferences";
import { searchMemories } from "@/lib/memory/search";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-auto-memory-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(agentRuns).run();
  testDb.db.delete(memoryVersions).run();
  testDb.db.delete(memoryEntries).run();
  testDb.db.delete(stylePreferences).run();
  testDb.db.run(sql`DELETE FROM memory_fts`);
  testDb.reset();
});

const NOW = new Date("2026-12-29T12:00:00.000Z");
const DEFAULT_USER_INPUT =
  "请记住：标题开头用具体生活场景切入，语气保持口语化，先不要写成口播。";
const DEFAULT_ASSISTANT_REPLY =
  "已记录：标题开头用具体生活场景切入，语气保持口语化。";

async function createDoneRun(options: {
  status?: "queued" | "running" | "failed" | "done";
  errorKind?: "cancelled" | null;
  userInput?: string;
  assistantReply?: string;
} = {}) {
  const projectId = await testDb.createTestProject("自动抽取项目");
  const created = await createAgentRun(
    { projectId, input: options.userInput ?? DEFAULT_USER_INPUT, permissionMode: "ask" },
    { db: testDb.db, now: () => NOW },
  );
  const checkpoint: AgentCheckpoint = {
    version: 1,
    step: 1,
    messages: [
      {
        role: "user",
        content: options.userInput ?? DEFAULT_USER_INPUT,
        timestamp: NOW.getTime(),
      },
      fauxAssistantMessage(options.assistantReply ?? DEFAULT_ASSISTANT_REPLY),
    ],
    completedToolCalls: [],
    usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
  };
  testDb.db
    .update(agentRuns)
    .set({
      status: options.status ?? "done",
      errorKind: options.errorKind ?? null,
      checkpointJson: checkpoint,
    })
    .where(eq(agentRuns.id, created.runId))
    .run();
  return { ...created, projectId, checkpoint };
}

function candidate(overrides: Partial<AutoMemoryCandidate> = {}): AutoMemoryCandidate {
  return {
    kind: "decision",
    scope: "project",
    content: "标题开头用具体生活场景切入",
    evidence_quote: "标题开头用具体生活场景切入",
    confidence: 0.9,
    importance: 4,
    expires_at: null,
    ...overrides,
  };
}

function createFakeModel(
  handler: (request: Parameters<AutoMemoryExtractionModel>[0]) => unknown,
): AutoMemoryExtractionModel & { calls: number; requests: string[] } {
  const model = (async (request: Parameters<AutoMemoryExtractionModel>[0]) => {
    model.calls += 1;
    model.requests.push(request.prompt);
    const output = handler(request);
    if (output instanceof Error) throw output;
    return {
      output,
      provider: "fake",
      model: "fake-model",
      usage: { inputTokens: 12, outputTokens: 8, costMicros: 500 },
    };
  }) as unknown as AutoMemoryExtractionModel & { calls: number; requests: string[] };
  model.calls = 0;
  model.requests = [];
  return model;
}

describe("Run 结束自动抽取", () => {
  it("自动记忆关闭、模型不可用、run 非 done（含失败/取消）时跳过且零模型调用", async () => {
    await updateStylePreferences(
      { expectedRevision: 1, autoMemoryEnabled: false },
      { db: testDb.db, now: NOW },
    );
    const disabledRun = await createDoneRun();
    const modelDisabled = createFakeModel(() => ({ candidates: [] }));
    const disabled = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: disabledRun.runId,
      now: NOW,
      extractModel: modelDisabled,
    });
    expect(disabled).toMatchObject({ status: "skipped", reason: "auto_memory_disabled" });
    expect(modelDisabled.calls).toBe(0);

    await updateStylePreferences(
      { expectedRevision: 2, autoMemoryEnabled: true },
      { db: testDb.db, now: NOW },
    );
    const noModelRun = await createDoneRun();
    const noModel = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: noModelRun.runId,
      now: NOW,
    });
    expect(noModel).toMatchObject({ status: "skipped", reason: "model_unavailable" });
    expect(noModel.modelCalls).toBe(0);

    for (const status of ["queued", "failed", "done"] as const) {
      const run = await createDoneRun({
        status,
        errorKind: status === "done" ? null : "cancelled",
      });
      if (status === "done") {
        // 构造一个策略关闭之外的零调用场景：无最终文本的 done run。
        testDb.db
          .update(agentRuns)
          .set({
            checkpointJson: {
              version: 1,
              step: 0,
              messages: [],
              completedToolCalls: [],
              usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
            },
          })
          .where(eq(agentRuns.id, run.runId))
          .run();
      }
      const model = createFakeModel(() => ({ candidates: [candidate()] }));
      const result = await runAutoMemoryExtraction({
        db: testDb.db,
        runId: run.runId,
        now: NOW,
        extractModel: model,
      });
      expect(result.status).toBe("skipped");
      expect(result.modelCalls).toBe(0);
      expect(model.calls).toBe(0);
    }
  });

  it("成功写入 auto_extracted 记忆、证据、用量与事件，且不改显式偏好/run 状态/最终答复", async () => {
    await updateStylePreferences(
      { expectedRevision: 1, tone: "真诚" },
      { db: testDb.db, now: NOW },
    );
    const run = await createDoneRun();
    const eventsBefore = listRunEvents(testDb.db, run.runId).length;
    const model = createFakeModel(() => ({
      candidates: [
        candidate(),
        candidate({
          kind: "open_loop",
          scope: "global",
          content: "下一次需要补充口播版本",
          evidence_quote: "先不要写成口播",
          confidence: 0.8,
          importance: 3,
          expires_at: "2027-01-15T00:00:00.000Z",
        }),
      ],
    }));
    const result = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: run.runId,
      now: NOW,
      extractModel: model,
    });
    expect(result).toMatchObject({ status: "extracted", modelCalls: 1 });
    expect(result.writtenIds).toHaveLength(2);
    expect(model.requests[0]).toContain(DEFAULT_USER_INPUT);
    expect(model.requests[0]).toContain(DEFAULT_ASSISTANT_REPLY);

    const entries = await listMemoryEntries({}, { db: testDb.db });
    expect(entries).toHaveLength(2);
    const projectEntry = entries.find((entry) => entry.id === result.writtenIds[0])!;
    expect(projectEntry).toMatchObject({
      source: "auto_extracted",
      sourceRef: run.runId,
      scope: "project",
      projectId: run.projectId,
      kind: "decision",
      structured: { evidence_quote: "标题开头用具体生活场景切入" },
      confidence: 0.5,
      importance: 4,
    });
    const globalEntry = entries.find((entry) => entry.id === result.writtenIds[1])!;
    expect(globalEntry).toMatchObject({
      source: "auto_extracted",
      sourceRef: run.runId,
      scope: "global",
      projectId: null,
      expiresAt: new Date("2027-01-15T00:00:00.000Z"),
    });
    expect(globalEntry.confidence).toBeLessThanOrEqual(0.5);

    const versions = testDb.db
      .select()
      .from(memoryVersions)
      .where(eq(memoryVersions.idempotencyKey, `auto:${run.runId}:${hashMemoryContent(candidate().content)}`))
      .all();
    expect(versions).toHaveLength(1);

    const prefs = await getStylePreferences({ db: testDb.db });
    expect(prefs.tone).toBe("真诚");
    expect(prefs.revision).toBe(2);

    const ledger = testDb.db
      .select()
      .from(usageLedger)
      .where(eq(usageLedger.runId, run.runId))
      .all();
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      provider: "fake",
      model: "fake-model",
      promptTokens: 12,
      completionTokens: 8,
      costMicros: 500,
    });
    const runRow = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, run.runId)).get()!;
    expect(runRow.status).toBe("done");
    expect(runRow.inputTokens).toBe(12);
    expect(runRow.outputTokens).toBe(8);
    expect(runRow.costMicros).toBe(500);
    expect(runRow.checkpointJson).toEqual(run.checkpoint);

    const events = listRunEvents(testDb.db, run.runId);
    expect(events.length).toBeGreaterThan(eventsBefore);
    const extracted = events.at(-1)!;
    expect(extracted.type).toBe("memory.extracted");
    expect(extracted.payload).toMatchObject({
      run_id: run.runId,
      written_count: 2,
      skipped_count: 0,
    });
  });

  it("模型失败/输出校验失败只写 memory.extraction_failed 事件，不改 run 状态", async () => {
    const run = await createDoneRun();
    const throwing = createFakeModel(() => new Error("model down"));
    const failed = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: run.runId,
      now: NOW,
      extractModel: throwing,
    });
    expect(failed).toMatchObject({ status: "failed", reason: "model_error", modelCalls: 1 });
    let events = listRunEvents(testDb.db, run.runId);
    expect(events.at(-1)?.type).toBe("memory.extraction_failed");
    expect(events.at(-1)?.payload).toMatchObject({ reason: "model_error" });
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
    expect(
      testDb.db.select().from(agentRuns).where(eq(agentRuns.id, run.runId)).get()?.status,
    ).toBe("done");

    const secondRun = await createDoneRun();
    const invalid = createFakeModel(() => ({
      candidates: [
        candidate(),
        candidate({ content: "第二条" }),
        candidate({ content: "第三条" }),
        candidate({ content: "第四条" }),
      ],
    }));
    const invalidResult = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: secondRun.runId,
      now: NOW,
      extractModel: invalid,
    });
    expect(invalidResult).toMatchObject({ status: "failed", reason: "validation_failed" });
    events = listRunEvents(testDb.db, secondRun.runId);
    expect(events.at(-1)?.payload).toMatchObject({ reason: "validation_failed" });
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
    expect(
      testDb.db.select().from(agentRuns).where(eq(agentRuns.id, secondRun.runId)).get()?.status,
    ).toBe("done");
  });

  it("跳过敏感信息、证据不在原文、闲聊/猜测候选", async () => {
    const assistantReply =
      "已记录：标题开头用具体生活场景切入。API Key 是 sk-abcdefghijklmnop。随便聊聊。";
    const run = await createDoneRun({ assistantReply });
    const model = createFakeModel(() => ({
      candidates: [
        candidate({
          content: "用户的 API Key 是 sk-abcdefghijklmnop",
          evidence_quote: "API Key 是 sk-abcdefghijklmnop",
        }),
        candidate({ content: "证据不存在的候选", evidence_quote: "这段原文不在回复里" }),
        candidate({ content: "用户只是在闲聊", evidence_quote: "随便聊聊" }),
      ],
    }));
    const result = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: run.runId,
      now: NOW,
      extractModel: model,
    });
    expect(result.status).toBe("extracted");
    expect(result.writtenIds).toHaveLength(0);
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(0);
    let events = listRunEvents(testDb.db, run.runId);
    expect(events.at(-1)?.payload).toMatchObject({ written_count: 0, skipped_count: 3 });

    const speculationRun = await createDoneRun({ userInput: "用户喜欢也许可能早起" });
    const speculationModel = createFakeModel(() => ({
      candidates: [
        candidate({
          content: "用户可能是夜猫子",
          evidence_quote: "用户喜欢也许可能早起",
        }),
        candidate({
          content: "用户有早起习惯",
          evidence_quote: "用户喜欢也许可能早起",
        }),
      ],
    }));
    const speculationResult = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: speculationRun.runId,
      now: NOW,
      extractModel: speculationModel,
    });
    expect(speculationResult.status).toBe("extracted");
    expect(speculationResult.writtenIds).toHaveLength(1);
    const entries = await listMemoryEntries({}, { db: testDb.db });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.content).toBe("用户有早起习惯");
    events = listRunEvents(testDb.db, speculationRun.runId);
    expect(events.at(-1)?.payload).toMatchObject({ written_count: 1, skipped_count: 1 });
  });

  it("去重与冲突：跳过近似重复候选、已有手动条目与显式偏好冲突；不覆盖已有条目", async () => {
    const manual = await createManualMemory(
      {
        scope: "global",
        kind: "fact",
        content: "标题开头用具体生活场景切入",
        idempotency_key: "existing-manual",
      },
      { db: testDb.db, now: NOW },
    );
    expect(manual.ok).toBe(true);
    const conflictRun = await createDoneRun();
    const conflictModel = createFakeModel(() => ({
      candidates: [candidate({ content: "标题开头用具体生活场景切入！" })],
    }));
    const conflictResult = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: conflictRun.runId,
      now: NOW,
      extractModel: conflictModel,
    });
    expect(conflictResult.status).toBe("extracted");
    expect(conflictResult.writtenIds).toHaveLength(0);
    const manualRows = await listMemoryEntries({}, { db: testDb.db });
    expect(manualRows).toHaveLength(1);
    expect(manualRows[0]).toMatchObject({ source: "manual", revision: 1 });

    await updateStylePreferences(
      { expectedRevision: 1, tone: "克制冷静" },
      { db: testDb.db, now: NOW },
    );
    const preferenceRun = await createDoneRun({ userInput: "用户喜欢克制冷静的语气", assistantReply: "用户喜欢克制冷静的语气" });
    const preferenceModel = createFakeModel(() => ({
      candidates: [
        candidate({
          content: "用户喜欢克制冷静的语气",
          evidence_quote: "用户喜欢克制冷静的语气",
        }),
      ],
    }));
    const preferenceResult = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: preferenceRun.runId,
      now: NOW,
      extractModel: preferenceModel,
    });
    expect(preferenceResult.writtenIds).toHaveLength(0);
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(1);

    const duplicateRun = await createDoneRun();
    const duplicateModel = createFakeModel(() => ({
      candidates: [
        candidate({ content: "语气保持口语化", evidence_quote: "语气保持口语化" }),
        candidate({ content: "语气保持口语化！", evidence_quote: "语气保持口语化" }),
      ],
    }));
    const duplicateResult = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: duplicateRun.runId,
      now: NOW,
      extractModel: duplicateModel,
    });
    expect(duplicateResult.writtenIds).toHaveLength(1);
    const autoEntries = await listMemoryEntries({source: "auto_extracted"}, { db: testDb.db });
    expect(autoEntries).toHaveLength(1);
  });

  it("同一 run 重放幂等（不重复调用模型/不重复写库），撤销后检索不再返回", async () => {
    const run = await createDoneRun();
    const firstModel = createFakeModel(() => ({ candidates: [candidate()] }));
    const first = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: run.runId,
      now: NOW,
      extractModel: firstModel,
    });
    expect(first.status).toBe("extracted");
    expect(first.writtenIds).toHaveLength(1);
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(1);

    const replayModel = createFakeModel(() => ({ candidates: [candidate()] }));
    const replay = await runAutoMemoryExtraction({
      db: testDb.db,
      runId: run.runId,
      now: NOW,
      extractModel: replayModel,
    });
    expect(replay).toMatchObject({ status: "skipped", reason: "already_processed", modelCalls: 0 });
    expect(replayModel.calls).toBe(0);
    expect(await listMemoryEntries({}, { db: testDb.db })).toHaveLength(1);
    expect(
      testDb.db.select().from(usageLedger).where(eq(usageLedger.runId, run.runId)).all(),
    ).toHaveLength(1);
    expect(
      listRunEvents(testDb.db, run.runId).filter((event) => event.type === "memory.extracted"),
    ).toHaveLength(1);

    const entry = (await listMemoryEntries({}, { db: testDb.db }))[0]!;
    expect(
      (
        await searchMemories(
          { query: "生活场景", projectId: run.projectId, now: NOW },
          { db: testDb.db },
        )
      ).hits.map((hit) => hit.entry.id),
    ).toEqual([entry.id]);
    expectOk(
      await forgetManualMemory(
        {
          memoryId: entry.id,
          expectedRevision: entry.revision,
          idempotency_key: `undo-${entry.id}`,
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const afterUndo = await searchMemories(
      { query: "生活场景", projectId: run.projectId, now: NOW },
      { db: testDb.db },
    );
    expect(afterUndo.hits).toHaveLength(0);
  });
});

function expectOk<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  expect(result.ok).toBe(true);
  return result as Extract<T, { ok: true }>;
}

describe("PromptPlan 注入与假模型读取", () => {
  it("注入显式偏好与全局/当前项目记忆，记录注入 id，显式偏好为不可覆盖强约束", async () => {
    const projectId = await testDb.createTestProject("主项目");
    const otherProjectId = await testDb.createTestProject("其他项目");
    await updateStylePreferences(
      {
        expectedRevision: 1,
        tone: "克制冷静",
        lengthPreference: "short",
        emojiUsage: "avoid",
        bannedWords: ["绝对"],
      },
      { db: testDb.db, now: NOW },
    );
    const globalEntry = expectOk(
      await createManualMemory(
        {
          scope: "global",
          kind: "fact",
          content: "标题开头用具体生活场景切入",
          importance: 5,
          idempotency_key: "prompt-global",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const projectEntry = expectOk(
      await createManualMemory(
        {
          scope: "project",
          projectId,
          kind: "decision",
          content: "生活场景叙事使用第一人称口吻",
          importance: 5,
          idempotency_key: "prompt-project",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expectOk(
      await createManualMemory(
        {
          scope: "project",
          projectId: otherProjectId,
          kind: "fact",
          content: "生活场景的其他项目秘密记忆",
          importance: 5,
          idempotency_key: "prompt-other",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expectOk(
      await createEditLearningMemory(
        {
          scope: "global",
          kind: "lesson",
          content: "生活场景编辑学习：用户曾把标题改得更夸张",
          confidence: 0.4,
          importance: 2,
          idempotency_key: "prompt-edit-learning",
        },
        { sourceRef: `${projectId}:xiaohongshu:title:v1` },
        { db: testDb.db, now: NOW },
      ),
    );

    const created = await createAgentRun(
      { projectId, input: "生活场景", permissionMode: "ask" },
      { db: testDb.db, now: () => NOW },
    );
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, created.runId)).get()!;
    const plan = run.promptPlanJson!;
    expect(plan.stylePreferences).toMatchObject({ revision: 2 });
    expect(plan.systemPrompt).toContain("用户显式风格偏好（强约束，不可被学习记忆覆盖）");
    expect(plan.systemPrompt).toContain("克制冷静");
    expect(plan.systemPrompt).toContain("禁用词：绝对");
    expect(plan.systemPrompt).toContain("标题开头用具体生活场景切入");
    expect(plan.systemPrompt).toContain("生活场景叙事使用第一人称口吻");
    expect(plan.systemPrompt).toContain("学习记忆与自动抽取记忆均不可覆盖显式偏好");
    expect(plan.systemPrompt).not.toContain("其他项目秘密记忆");
    expect(plan.injectedMemoryIds).toContain(globalEntry.entry.id);
    expect(plan.injectedMemoryIds).toContain(projectEntry.entry.id);
    expect(plan.injectedMemories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: globalEntry.entry.id, source: "manual", sourceRef: "manual" }),
        expect.objectContaining({ id: projectEntry.entry.id, source: "manual", sourceRef: "manual" }),
      ]),
    );

    let capturedSystem = "";
    const runtime = createFakeModelRuntime({
      respond: (context) => {
        capturedSystem = JSON.stringify(context);
        return fauxAssistantMessage("好的，按生活场景和克制语气调整。");
      },
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-prompt-memory",
      clock: () => NOW,
    });
    expect(outcome.kind).toBe("completed");
    expect(capturedSystem).toContain("标题开头用具体生活场景切入");
    expect(capturedSystem).toContain("克制冷静");
  });

  it("PromptPlan 记忆规则固定注入：何时写入、一条一结论、不得声称已记住、不中途自动抽取", async () => {
    const projectId = await testDb.createTestProject("规则项目");
    const created = await createAgentRun(
      { projectId, input: "帮我记一下：以后标题都用问句", permissionMode: "ask" },
      { db: testDb.db, now: () => NOW },
    );
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, created.runId)).get()!;
    const rules = run.promptPlanJson!.systemRules;
    expect(rules).toContain("长期记忆规则");
    expect(rules).toContain("一条记忆只放一个结论");
    expect(rules).toContain("只有收到记忆工具成功结果后才能告知用户已记住");
    expect(rules).toContain("不要在每轮中途自动抽取");
    expect(rules).toContain("update_style_preferences");
  });

  it("未修改偏好与手动条目在自动抽取后保持不变", async () => {
    const projectId = await testDb.createTestProject("不变项目");
    const manual = expectOk(
      await createManualMemory(
        {
          scope: "project",
          projectId,
          kind: "fact",
          content: "手动维护的事实内容",
          idempotency_key: "unchanged-manual",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    expectOk(
      await updateManualMemory(
        {
          memoryId: manual.entry.id,
          expectedRevision: 1,
          content: "手动维护的事实内容（修订）",
          idempotency_key: "unchanged-update",
        },
        { db: testDb.db, now: NOW },
      ),
    );
    const run = await createDoneRun();
    const model = createFakeModel(() => ({
      candidates: [
        candidate({
          content: "手动维护的事实内容（修订）",
          evidence_quote: "标题开头用具体生活场景切入",
        }),
      ],
    }));
    await runAutoMemoryExtraction({
      db: testDb.db,
      runId: run.runId,
      now: NOW,
      extractModel: model,
    });
    const rows = await listMemoryEntries({includeExpired: true}, { db: testDb.db });
    const manualRow = rows.find((entry) => entry.id === manual.entry.id)!;
    expect(manualRow).toMatchObject({
      source: "manual",
      content: "手动维护的事实内容（修订）",
      revision: 2,
    });
  });
});
