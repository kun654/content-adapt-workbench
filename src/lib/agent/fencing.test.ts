import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { agentJobs, agentRuns, agentRunEvents, toolCalls, usageLedger } from "@/lib/db/schema";
import { listRunEvents } from "./events";
import {
  assertLeaseTx,
  fencedWrite,
  heartbeatLease,
  LeaseLostError,
  verifyLease,
} from "./fencing";
import {
  appendEventFenced,
  claimNextJob,
  createToolCallPendingFenced,
  createAgentRun,
  finishToolCallFenced,
  markToolCallDispatchingFenced,
  recordUsageFenced,
  recoverExpiredRuns,
  saveCheckpointFenced,
  toolCallIdempotencyKey,
} from "./store";
import { setupAgentDatabase, type AgentTestDatabase } from "./test-helpers";
import type { AgentLease } from "./types";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-agent-fencing-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date("2026-12-28T10:00:00.000Z");

async function createQueuedRun(): Promise<{ runId: string; jobId: string }> {
  const projectId = await testDb.createTestProject();
  const created = await createAgentRun(
    { projectId, input: "请查看项目摘要" },
    { db: testDb.db, now: () => T0 },
  );
  return created;
}

function expectLeaseLost(fn: () => unknown) {
  expect(fn).toThrow(LeaseLostError);
}

describe("租约 fencing", () => {
  it("心跳续租同时更新 job 与 run 的到期时间，过期后校验失败", async () => {
    const { runId, jobId } = await createQueuedRun();
    const claimed = claimNextJob(testDb.db, { owner: "worker-a", leaseMs: 10_000, now: T0 });
    expect(claimed).not.toBeNull();
    const lease = claimed!.lease;
    expect(verifyLease(testDb.db, lease, new Date(T0.getTime() + 9_999))).toBe(true);
    expect(verifyLease(testDb.db, lease, new Date(T0.getTime() + 10_000))).toBe(false);

    const heartbeatAt = new Date(T0.getTime() + 5_000);
    expect(heartbeatLease(testDb.db, lease, heartbeatAt, 10_000)).toBe(true);
    expect(verifyLease(testDb.db, lease, new Date(heartbeatAt.getTime() + 9_999))).toBe(true);
    expect(verifyLease(testDb.db, lease, new Date(heartbeatAt.getTime() + 10_000))).toBe(false);

    const job = testDb.db.select().from(agentJobs).where(eq(agentJobs.id, jobId)).get();
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
    expect(job?.leaseExpiresAt?.getTime()).toBe(heartbeatAt.getTime() + 10_000);
    expect(run?.leaseExpiresAt?.getTime()).toBe(heartbeatAt.getTime() + 10_000);
  });

  it("旧租约的检查点、事件、用量、工具调用与心跳写入全部被拒绝且数据库无变化", async () => {
    const { runId } = await createQueuedRun();
    const claimed = claimNextJob(testDb.db, { owner: "worker-a", leaseMs: 10_000, now: T0 });
    expect(claimed).not.toBeNull();
    const staleLease = claimed!.lease;

    createToolCallPendingFenced(testDb.db, staleLease, {
      toolCallId: "call-old",
      toolName: "get_project_summary",
      riskLevel: "read",
      arguments: { projectId: "p" },
    }, T0);
    const checkpointBefore = testDb.db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, runId))
      .get()?.checkpointJson;

    const recoveryAt = new Date(T0.getTime() + 10_001);
    const recovered = recoverExpiredRuns(testDb.db, { now: recoveryAt });
    expect(recovered).toEqual({ requeued: 1, uncertain: 0 });
    const freshClaim = claimNextJob(testDb.db, {
      owner: "worker-b",
      leaseMs: 10_000,
      now: recoveryAt,
    });
    expect(freshClaim).not.toBeNull();
    const freshLease = freshClaim!.lease;

    const eventsBefore = listRunEvents(testDb.db, runId);
    const usageCountBefore = testDb.db.select().from(usageLedger).all().length;
    const toolBefore = testDb.db.select().from(toolCalls).where(eq(toolCalls.runId, runId)).all();
    const runBefore = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get();
    const jobBefore = testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get();

    expectLeaseLost(() =>
      saveCheckpointFenced(testDb.db, staleLease, {
        version: 1,
        step: 99,
        messages: [],
        completedToolCalls: [],
        usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
      }),
    );
    expectLeaseLost(() =>
      appendEventFenced(testDb.db, staleLease, "run.failed", { message: "stale" }),
    );
    expectLeaseLost(() =>
      recordUsageFenced(testDb.db, staleLease, {
        provider: "fake",
        model: "fake-model",
        promptTokens: 100,
        completionTokens: 50,
        costMicros: 10,
      }),
    );
    expectLeaseLost(() =>
      createToolCallPendingFenced(testDb.db, staleLease, {
        toolCallId: "call-stale",
        toolName: "get_project_summary",
        riskLevel: "read",
        arguments: {},
      }),
    );
    expectLeaseLost(() =>
      markToolCallDispatchingFenced(testDb.db, staleLease, "call-old"),
    );
    expectLeaseLost(() =>
      finishToolCallFenced(testDb.db, staleLease, "call-old", {
        content: [{ type: "text", text: "stale" }],
        details: null,
      }),
    );
    expectLeaseLost(() => fencedWrite(testDb.db, staleLease, () => null));
    expect(heartbeatLease(testDb.db, staleLease, recoveryAt, 10_000)).toBe(false);
    expect(verifyLease(testDb.db, staleLease, recoveryAt)).toBe(false);

    expect(listRunEvents(testDb.db, runId)).toEqual(eventsBefore);
    expect(testDb.db.select().from(usageLedger).all().length).toBe(usageCountBefore);
    expect(
      testDb.db.select().from(toolCalls).where(eq(toolCalls.runId, runId)).all(),
    ).toEqual(toolBefore);
    expect(testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()).toEqual(
      runBefore,
    );
    expect(testDb.db.select().from(agentJobs).where(eq(agentJobs.runId, runId)).get()).toEqual(
      jobBefore,
    );
    expect(runBefore?.checkpointJson).toEqual(checkpointBefore);

    // 新租约仍可正常写入，验证 fencing 不是全局失效。
    appendEventFenced(testDb.db, freshLease, "run.resumed", { note: "fresh" }, recoveryAt);
    expect(listRunEvents(testDb.db, runId).at(-1)?.type).toBe("run.resumed");
  });

  it("错误的 owner 或 attempts 无法通过租约校验", async () => {
    const { jobId } = await createQueuedRun();
    const claimed = claimNextJob(testDb.db, { owner: "worker-a", leaseMs: 10_000, now: T0 });
    const lease = claimed!.lease;
    const wrongOwner: AgentLease = { ...lease, owner: "worker-x" };
    const wrongAttempts: AgentLease = { ...lease, attempts: lease.attempts + 1 };
    expectLeaseLost(() => appendEventFenced(testDb.db, wrongOwner, "run.failed", {}));
    expectLeaseLost(() => appendEventFenced(testDb.db, wrongAttempts, "run.failed", {}));
    expectLeaseLost(() =>
      testDb.db.transaction((tx) => assertLeaseTx(tx, wrongAttempts, T0), {
        behavior: "immediate",
      }),
    );
    expect(verifyLease(testDb.db, wrongOwner, T0)).toBe(false);
    expect(verifyLease(testDb.db, wrongAttempts, T0)).toBe(false);
    const job = testDb.db
      .select()
      .from(agentJobs)
      .where(and(eq(agentJobs.id, jobId), eq(agentJobs.status, "running")))
      .get();
    expect(job?.attempts).toBe(1);
    expect(testDb.db.select().from(agentRunEvents).all().length).toBe(3);
    expect(
      testDb.db.select().from(agentRunEvents).where(eq(agentRunEvents.type, "run.failed")).all(),
    ).toHaveLength(0);
    expect(lease.attempts).toBe(1);
    expect(toolCallIdempotencyKey("run", "call")).toBe("run:call");
  });
});
