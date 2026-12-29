import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  fauxToolCall,
  type RuntimeStreamFn,
} from "@/lib/ai";
import type { ExportedTraceSpan, JsonLogRecord } from "@/lib/observability";
import {
  createJsonLogger,
  createTraceDispatcher,
  silentLogger,
} from "@/lib/observability";
import { agentRuns, approvals, toolCalls, usageLedger } from "@/lib/db/schema";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { approveApproval } from "./approvals";
import { DEFAULT_AGENT_CONFIG } from "./config";
import { listRunEvents } from "./events";
import { createAgentRun } from "./store";
import { ToolRegistry } from "./tools";
import { runWorkerOnce } from "./worker";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-agent-observability-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.reset();
});

const T0 = new Date("2026-12-30T10:00:00.000Z");

function readRegistry() {
  const registry = new ToolRegistry();
  registry.register({
    name: "read_note",
    description: "读取笔记",
    riskLevel: "read",
    schema: z.object({ id: z.string().min(1) }),
    execute: ({ id }) => ({ id, content: "内部结果正文不应进入日志或导出" }),
  });
  return registry;
}

function writeRegistry() {
  const registry = new ToolRegistry();
  registry.register({
    name: "write_note",
    description: "写笔记",
    riskLevel: "write",
    schema: z.object({ note: z.string().min(1) }),
    execute: ({ note }) => ({ saved: note }),
  });
  return registry;
}

function capture() {
  const spans: ExportedTraceSpan[] = [];
  const logs: JsonLogRecord[] = [];
  const trace = createTraceDispatcher({
    exporter: { exportSpan: (span) => void spans.push(span) },
  });
  const logger = createJsonLogger({
    sink: (line) => logs.push(JSON.parse(line) as JsonLogRecord),
    secrets: ["top-secret-value"],
  });
  return { spans, logs, trace, logger };
}

async function createRun(input = "请读取笔记") {
  const projectId = await testDb.createTestProject("可观测性测试项目");
  const created = await createAgentRun(
    { projectId, input, permissionMode: "ask" },
    { db: testDb.db, now: () => T0, registry: readRegistry(), env: {} },
  );
  return { projectId, runId: created.runId };
}

describe("Worker 可观测性", () => {
  it("分别记录准入等待与提供方耗时、已定价成本、JSON 日志与导出 span", async () => {
    const { projectId, runId } = await createRun("请读取笔记 top-secret-value");
    const baseRuntime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(fauxToolCall("read_note", { id: "n1" }, { id: "call-read-1" }), {
          stopReason: "toolUse",
        }),
        fauxAssistantMessage("读取完成。"),
      ],
    });
    let elapsedMs = 0;
    const clock = (): Date => {
      const current = elapsedMs;
      elapsedMs += 10;
      return new Date(T0.getTime() + current);
    };
    const wrappedStream: RuntimeStreamFn = (model, context, options) => {
      // 模拟提供方处理耗时；这段时间应计入 provider_latency_ms 而不是 admission_wait_ms。
      elapsedMs += 500;
      return baseRuntime.streamFn(model, context, options);
    };
    const runtime: typeof baseRuntime = { ...baseRuntime, streamFn: wrappedStream };
    const { spans, logs, trace, logger } = capture();
    const env = {
      MODEL_PROVIDER: "fake",
      MODEL_PRICE_INPUT_PER_MTOK_MICROS: "1000000",
      MODEL_PRICE_OUTPUT_PER_MTOK_MICROS: "2000000",
    };

    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry: readRegistry(),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-observability",
      clock,
      env,
      logger,
      trace,
    });
    await trace.flush();
    expect(outcome).toEqual({ kind: "completed", runId, jobId: expect.any(String) });

    const rows = testDb.db.select().from(usageLedger).where(eq(usageLedger.runId, runId)).all();
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.costStatus).toBe("priced");
      expect(row.costMicros).toBe(row.promptTokens * 1 + row.completionTokens * 2);
      expect(row.admissionWaitMs).toBeGreaterThanOrEqual(10);
      expect(row.providerLatencyMs).toBeGreaterThanOrEqual(500);
      expect(row.providerLatencyMs).toBeGreaterThan(row.admissionWaitMs);
    }
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()!;
    expect(run.costMicros).toBe(rows.reduce((sum, row) => sum + (row.costMicros ?? 0), 0));
    const usageEvents = listRunEvents(testDb.db, runId).filter(
      (event) => event.type === "usage.recorded",
    );
    expect(usageEvents).toHaveLength(2);
    expect(usageEvents[0].payload).toMatchObject({
      cost_status: "priced",
      cost_micros: rows[0].costMicros,
      admission_wait_ms: rows[0].admissionWaitMs,
      provider_latency_ms: rows[0].providerLatencyMs,
    });

    const events = logs.map((record) => record.event);
    expect(events).toContain("model_call");
    expect(events).toContain("tool_completed");
    expect(events).toContain("run_completed");
    const modelLog = logs.find((record) => record.event === "model_call")!;
    expect(modelLog).toMatchObject({
      run_id: runId,
      model_provider: "fake",
      model_name: "fake-model",
      cost_status: "priced",
      status: "ok",
    });
    expect(modelLog.admission_wait_ms).toBe(rows[0].admissionWaitMs);
    expect(modelLog.provider_latency_ms).toBe(rows[0].providerLatencyMs);
    for (const record of logs) {
      expect(record.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(["debug", "info", "warn", "error"]).toContain(record.level);
    }
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain("内部结果正文");
    expect(serializedLogs).not.toContain("top-secret-value");
    expect(serializedLogs).not.toContain("请读取笔记");

    const names = spans.map((span) => span.name);
    expect(names).toContain("run");
    expect(names).toContain("model.call");
    expect(names).toContain("tool.call");
    const modelSpan = spans.find((span) => span.name === "model.call")!;
    expect(modelSpan.attributes).toMatchObject({
      model_provider: "fake",
      model_name: "fake-model",
      cost_status: "priced",
      cost_micros: rows[0].costMicros,
      admission_wait_ms: rows[0].admissionWaitMs,
      provider_latency_ms: rows[0].providerLatencyMs,
    });
    expect(modelSpan.durationMs).toBe(rows[0].admissionWaitMs + rows[0].providerLatencyMs);
    const toolSpan = spans.find((span) => span.name === "tool.call")!;
    expect(toolSpan).toMatchObject({ status: "ok" });
    expect(toolSpan.attributes).toMatchObject({
      tool_name: "read_note",
      tool_risk_level: "read",
      tool_status: "completed",
    });
    const serializedSpans = JSON.stringify(spans);
    expect(serializedSpans).not.toContain("内部结果正文");
    expect(serializedSpans).not.toContain("top-secret-value");
    expect(serializedSpans).not.toContain(runId);
    expect(serializedSpans).not.toContain(projectId);
    expect(serializedSpans).not.toContain("请读取笔记");
  });

  it("审批等待与恢复：记录审批请求/完成 span 与日志，导出不包含参数正文", async () => {
    const { projectId, runId } = await createRun("请写一条审批笔记");
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(
          fauxToolCall("write_note", { note: "审批笔记正文 top-secret-value" }, { id: "call-write-1" }),
          { stopReason: "toolUse" },
        ),
        fauxAssistantMessage("已写入。"),
      ],
    });
    const { spans, logs, trace, logger } = capture();
    const first = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry: writeRegistry(),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-approval-obs",
      clock: () => T0,
      env: { MODEL_PROVIDER: "fake" },
      logger,
      trace,
    });
    expect(first.kind).toBe("waiting_approval");
    await trace.flush();
    expect(spans.find((span) => span.name === "approval.request")).toMatchObject({
      status: "pending",
      attributes: { tool_name: "write_note", approval_status: "pending" },
    });
    expect(logs.find((record) => record.event === "approval_requested")).toMatchObject({
      run_id: runId,
      tool: "write_note",
      approval_id: expect.any(String),
    });

    const approvalRow = testDb.db.select().from(approvals).where(eq(approvals.runId, runId)).get()!;
    approveApproval(testDb.db, { runId, approvalId: approvalRow.id, now: T0 });
    const second = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry: writeRegistry(),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-approval-obs",
      clock: () => new Date(T0.getTime() + 1000),
      env: { MODEL_PROVIDER: "fake" },
      logger,
      trace,
    });
    await trace.flush();
    expect(second).toEqual({ kind: "completed", runId, jobId: expect.any(String) });
    const completedSpan = spans.find((span) => span.name === "approval.completed");
    expect(completedSpan).toMatchObject({
      status: "ok",
      attributes: {
        tool_name: "write_note",
        tool_risk_level: "write",
        tool_status: "completed",
        approval_status: "completed",
      },
    });
    expect(logs.map((record) => record.event)).toEqual(
      expect.arrayContaining(["approval_completed", "run_completed"]),
    );
    const toolCall = testDb.db.select().from(toolCalls).where(eq(toolCalls.runId, runId)).get()!;
    expect(toolCall.status).toBe("completed");
    const serializedSpans = JSON.stringify(spans);
    expect(serializedSpans).not.toContain("审批笔记正文");
    expect(serializedSpans).not.toContain("top-secret-value");
    expect(serializedSpans).not.toContain(runId);
    expect(serializedSpans).not.toContain(projectId);
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain("审批笔记正文");
    expect(serializedLogs).not.toContain("top-secret-value");
    expect(serializedLogs).not.toContain(projectId);
  });

  it("模型请求准入前复查预算：超限失败并始终导出错误 span（采样率为 0）", async () => {
    const { runId } = await createRun("请读取笔记");
    const runtime = createFakeModelRuntime({
      responses: [
        fauxAssistantMessage(fauxToolCall("read_note", { id: "n1" }, { id: "call-read-2" }), {
          stopReason: "toolUse",
        }),
        fauxAssistantMessage("不会到达这里。"),
      ],
    });
    const spans: ExportedTraceSpan[] = [];
    const logs: JsonLogRecord[] = [];
    const trace = createTraceDispatcher({
      exporter: { exportSpan: (span) => void spans.push(span) },
      sampleRate: 0,
    });
    const logger = createJsonLogger({
      sink: (line) => logs.push(JSON.parse(line) as JsonLogRecord),
    });
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      registry: readRegistry(),
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-budget-recheck",
      clock: () => T0,
      env: {
        MODEL_PROVIDER: "fake",
        AGENT_TOTAL_TOKEN_BUDGET: "1",
      },
      logger,
      trace,
    });
    await trace.flush();
    expect(outcome).toMatchObject({ kind: "failed", runId, errorKind: "budget_exceeded" });
    const run = testDb.db.select().from(agentRuns).where(eq(agentRuns.id, runId)).get()!;
    expect(run.status).toBe("failed");
    expect(run.errorKind).toBe("budget_exceeded");
    expect(run.errorMessage).toContain("预算超限");
    expect(testDb.db.select().from(usageLedger).where(eq(usageLedger.runId, runId)).all()).toHaveLength(1);
    expect(logs.find((record) => record.event === "run_failed")).toMatchObject({
      level: "warn",
      run_id: runId,
      status: "failed",
      error_kind: "budget_exceeded",
    });
    expect(spans.map((span) => span.name)).toEqual(expect.arrayContaining(["run", "run.error"]));
    expect(spans.find((span) => span.name === "run.error")).toMatchObject({
      status: "error",
      attributes: { error_kind: "budget_exceeded" },
    });
    // 采样率为 0 时普通 span 不导出，只有错误 span 始终导出。
    expect(spans.some((span) => span.name === "model.call")).toBe(false);
    expect(spans.some((span) => span.name === "tool.call")).toBe(false);
  });
});

describe("runWorkerOnce 日志注入", () => {
  it("支持静默日志器（测试/嵌入场景）", async () => {
    const runtime = createFakeModelRuntime();
    const outcome = await runWorkerOnce({
      db: testDb.db,
      runtime,
      config: { ...DEFAULT_AGENT_CONFIG },
      owner: "worker-silent",
      clock: () => T0,
      logger: silentLogger(),
      env: { MODEL_PROVIDER: "fake" },
    });
    expect(outcome).toEqual({ kind: "idle" });
  });
});
