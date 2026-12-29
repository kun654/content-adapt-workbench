import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as createRunRoute } from "@/app/api/runs/route";
import { createAgentRun } from "@/lib/agent/store";
import { usageLedger } from "@/lib/db/schema";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import {
  budgetViolationMessage,
  evaluateBudgetUsage,
  evaluateBudgets,
  loadBudgetConfig,
  readBudgetUsage,
  startOfShanghaiDay,
} from "./budget";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-observability-budget-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(usageLedger).run();
  testDb.reset();
});

describe("预算配置与判定", () => {
  it("非法、零或负数的预算变量视为不限制", () => {
    expect(loadBudgetConfig({})).toEqual({
      dailyTokenBudget: null,
      totalTokenBudget: null,
      dailyCostBudgetMicros: null,
      totalCostBudgetMicros: null,
    });
    expect(
      loadBudgetConfig({
        AGENT_DAILY_TOKEN_BUDGET: "0",
        AGENT_TOTAL_TOKEN_BUDGET: "-5",
        AGENT_DAILY_COST_BUDGET_MICROS: "abc",
        AGENT_TOTAL_COST_BUDGET_MICROS: "1.5",
      }),
    ).toEqual({
      dailyTokenBudget: null,
      totalTokenBudget: null,
      dailyCostBudgetMicros: null,
      totalCostBudgetMicros: null,
    });
    expect(
      loadBudgetConfig({
        AGENT_DAILY_TOKEN_BUDGET: "100",
        AGENT_TOTAL_TOKEN_BUDGET: "1000",
        AGENT_DAILY_COST_BUDGET_MICROS: "500",
        AGENT_TOTAL_COST_BUDGET_MICROS: "5000",
      }),
    ).toEqual({
      dailyTokenBudget: 100,
      totalTokenBudget: 1000,
      dailyCostBudgetMicros: 500,
      totalCostBudgetMicros: 5000,
    });
  });

  it("startOfShanghaiDay 按 UTC+8 计算当天零点", () => {
    expect(startOfShanghaiDay(new Date("2026-12-30T15:59:59.999Z")).toISOString()).toBe(
      "2026-12-29T16:00:00.000Z",
    );
    expect(startOfShanghaiDay(new Date("2026-12-30T16:00:00.000Z")).toISOString()).toBe(
      "2026-12-30T16:00:00.000Z",
    );
  });

  it("token 与成本预算达到上限即违规；存在未定价调用时提示且不计入成本", () => {
    const config = {
      dailyTokenBudget: 100,
      totalTokenBudget: 150,
      dailyCostBudgetMicros: 1000,
      totalCostBudgetMicros: 1500,
    };
    const check = evaluateBudgetUsage(
      {
        todayTokens: 100,
        totalTokens: 200,
        todayCostMicros: 900,
        totalCostMicros: 1500,
        unpricedCalls: 3,
      },
      config,
    );
    expect(check.ok).toBe(false);
    expect(check.violations.map((item) => item.kind)).toEqual(["daily_token", "total_token", "total_cost"]);
    expect(check.unpricedWarning).toBe("存在 3 次未定价调用，未计入成本预算。");
    const message = budgetViolationMessage(check);
    expect(message).toContain("今日 token 预算已用尽");
    expect(message).toContain("总 token 预算已用尽");
    expect(message).toContain("总成本预算已用尽");
    expect(message).toContain("存在 3 次未定价调用");

    const ok = evaluateBudgetUsage(
      { todayTokens: 1, totalTokens: 1, todayCostMicros: 0, totalCostMicros: 0, unpricedCalls: 0 },
      { ...config, dailyTokenBudget: null, totalTokenBudget: null, dailyCostBudgetMicros: null, totalCostBudgetMicros: null },
    );
    expect(ok).toEqual({
      ok: true,
      config: {
        dailyTokenBudget: null,
        totalTokenBudget: null,
        dailyCostBudgetMicros: null,
        totalCostBudgetMicros: null,
      },
      usage: { todayTokens: 1, totalTokens: 1, todayCostMicros: 0, totalCostMicros: 0, unpricedCalls: 0 },
      violations: [],
      unpricedWarning: null,
    });
    expect(budgetViolationMessage(ok)).toBeNull();
  });
});

describe("预算账本读取", () => {
  async function seedRun(projectId: string): Promise<string> {
    const { createAgentRun } = await import("@/lib/agent/store");
    const created = await createAgentRun(
      { projectId, input: "预算测试" },
      { db: testDb.db, now: () => new Date("2026-12-30T01:00:00.000Z"), env: {} },
    );
    return created.runId;
  }

  function insertUsage(
    runId: string,
    input: {
      promptTokens: number;
      completionTokens: number;
      costMicros: number | null;
      costStatus: "priced" | "unpriced";
      createdAt: Date;
    },
  ) {
    testDb.db
      .insert(usageLedger)
      .values({
        id: `usage-${Math.random().toString(36).slice(2)}`,
        runId,
        provider: "fake",
        model: "fake-model",
        promptTokens: input.promptTokens,
        completionTokens: input.completionTokens,
        costMicros: input.costMicros,
        costStatus: input.costStatus,
        createdAt: input.createdAt,
      })
      .run();
  }

  it("按上海自然日与总量分别统计 token 和已定价成本，未定价调用单列", async () => {
    const projectId = await testDb.createTestProject("预算项目");
    const runId = await seedRun(projectId);
    const now = new Date("2026-12-30T04:00:00.000Z"); // 上海 12:00
    const dayStart = startOfShanghaiDay(now);
    insertUsage(runId, {
      promptTokens: 10,
      completionTokens: 5,
      costMicros: 100,
      costStatus: "priced",
      createdAt: new Date(dayStart.getTime() + 1),
    });
    insertUsage(runId, {
      promptTokens: 20,
      completionTokens: 10,
      costMicros: null,
      costStatus: "unpriced",
      createdAt: new Date(dayStart.getTime() - 1),
    });
    insertUsage(runId, {
      promptTokens: 1,
      completionTokens: 1,
      costMicros: 50,
      costStatus: "priced",
      createdAt: new Date(dayStart.getTime() - 5000),
    });

    const usage = readBudgetUsage(testDb.db, now);
    expect(usage).toEqual({
      todayTokens: 15,
      totalTokens: 47,
      todayCostMicros: 100,
      totalCostMicros: 150,
      unpricedCalls: 1,
    });
    const check = evaluateBudgets(
      testDb.db,
      { AGENT_DAILY_TOKEN_BUDGET: "15", AGENT_TOTAL_COST_BUDGET_MICROS: "150" },
      now,
    );
    expect(check.ok).toBe(false);
    expect(check.violations.map((item) => item.kind)).toEqual(["daily_token", "total_cost"]);
    expect(check.unpricedWarning).toContain("1 次未定价调用");
  });

  it("createAgentRun 预算超限抛 budget_exceeded，API 返回 429 且不创建运行", async () => {
    const projectId = await testDb.createTestProject("预算拒绝项目");
    const now = new Date("2026-12-30T04:00:00.000Z");
    const first = await createAgentRun(
      { projectId, input: "首次运行" },
      { db: testDb.db, now: () => now, env: {} },
    );
    insertUsage(first.runId, {
      promptTokens: 60,
      completionTokens: 40,
      costMicros: null,
      costStatus: "unpriced",
      createdAt: now,
    });
    const env = { AGENT_TOTAL_TOKEN_BUDGET: "100" };
    await expect(
      createAgentRun({ projectId, input: "第二次运行" }, { db: testDb.db, env, now: () => now }),
    ).rejects.toMatchObject({
      name: "AgentRunCreationError",
      code: "budget_exceeded",
    });
    await expect(
      createAgentRun({ projectId, input: "第二次运行" }, { db: testDb.db, env, now: () => now }),
    ).rejects.toThrow(/预算超限.*总 token 预算已用尽.*未定价调用/);

    const original = process.env.AGENT_TOTAL_TOKEN_BUDGET;
    process.env.AGENT_TOTAL_TOKEN_BUDGET = "100";
    try {
      const response = await createRunRoute(
        new Request("http://127.0.0.1/api/runs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId, input: "接口预算拒绝" }),
        }),
      );
      expect(response.status).toBe(429);
      const payload = (await response.json()) as { error: string };
      expect(payload.error).toContain("预算超限");
    } finally {
      if (original === undefined) delete process.env.AGENT_TOTAL_TOKEN_BUDGET;
      else process.env.AGENT_TOTAL_TOKEN_BUDGET = original;
    }

    // 成本预算只累计已定价调用：只有未定价记录时，成本预算不应拦截。
    await expect(
      createAgentRun(
        { projectId, input: "成本预算未计入未定价" },
        {
          db: testDb.db,
          env: { AGENT_TOTAL_COST_BUDGET_MICROS: "1" },
          now: () => now,
        },
      ),
    ).resolves.toMatchObject({ runId: expect.any(String) });

    insertUsage(first.runId, {
      promptTokens: 1,
      completionTokens: 1,
      costMicros: 1,
      costStatus: "priced",
      createdAt: now,
    });
    await expect(
      createAgentRun(
        { projectId, input: "成本预算超限" },
        {
          db: testDb.db,
          env: { AGENT_TOTAL_COST_BUDGET_MICROS: "1" },
          now: () => now,
        },
      ),
    ).rejects.toMatchObject({ code: "budget_exceeded" });
  });
});
