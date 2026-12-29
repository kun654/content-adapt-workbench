import { gte, sql } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { usageLedger } from "@/lib/db/schema";

export type BudgetEnv = Record<string, string | undefined>;

export type BudgetConfig = {
  dailyTokenBudget: number | null;
  totalTokenBudget: number | null;
  dailyCostBudgetMicros: number | null;
  totalCostBudgetMicros: number | null;
};

export type BudgetUsage = {
  todayTokens: number;
  totalTokens: number;
  todayCostMicros: number;
  totalCostMicros: number;
  unpricedCalls: number;
};

export type BudgetViolationKind = "daily_token" | "total_token" | "daily_cost" | "total_cost";

export type BudgetViolation = {
  kind: BudgetViolationKind;
  used: number;
  limit: number;
};

export type BudgetCheck = {
  ok: boolean;
  config: BudgetConfig;
  usage: BudgetUsage;
  violations: BudgetViolation[];
  unpricedWarning: string | null;
};

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Asia/Shanghai 当日 00:00 对应的 UTC 时刻（固定 UTC+8，无夏令时）。 */
export function startOfShanghaiDay(now: Date): Date {
  const shifted = now.getTime() + SHANGHAI_OFFSET_MS;
  const dayStartShifted = Math.floor(shifted / DAY_MS) * DAY_MS;
  return new Date(dayStartShifted - SHANGHAI_OFFSET_MS);
}

function parseBudget(raw: string | undefined): number | null {
  const value = raw?.trim();
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

export function loadBudgetConfig(env: BudgetEnv = process.env): BudgetConfig {
  return {
    dailyTokenBudget: parseBudget(env.AGENT_DAILY_TOKEN_BUDGET),
    totalTokenBudget: parseBudget(env.AGENT_TOTAL_TOKEN_BUDGET),
    dailyCostBudgetMicros: parseBudget(env.AGENT_DAILY_COST_BUDGET_MICROS),
    totalCostBudgetMicros: parseBudget(env.AGENT_TOTAL_COST_BUDGET_MICROS),
  };
}

const tokenSum = sql<number>`coalesce(sum(${usageLedger.promptTokens} + ${usageLedger.completionTokens}), 0)`;
const pricedCostSum = sql<number>`coalesce(sum(case when ${usageLedger.costStatus} = 'priced' then ${usageLedger.costMicros} else 0 end), 0)`;
const unpricedCount = sql<number>`coalesce(sum(case when ${usageLedger.costStatus} = 'unpriced' then 1 else 0 end), 0)`;

export function readBudgetUsage(db: Database, now: Date): BudgetUsage {
  const dayStart = startOfShanghaiDay(now);
  const today = db
    .select({ tokens: tokenSum, cost: pricedCostSum, unpriced: unpricedCount })
    .from(usageLedger)
    .where(gte(usageLedger.createdAt, dayStart))
    .get();
  const total = db
    .select({ tokens: tokenSum, cost: pricedCostSum, unpriced: unpricedCount })
    .from(usageLedger)
    .get();
  return {
    todayTokens: Number(today?.tokens ?? 0),
    totalTokens: Number(total?.tokens ?? 0),
    todayCostMicros: Number(today?.cost ?? 0),
    totalCostMicros: Number(total?.cost ?? 0),
    unpricedCalls: Number(total?.unpriced ?? 0),
  };
}

export function evaluateBudgetUsage(usage: BudgetUsage, config: BudgetConfig): BudgetCheck {
  const violations: BudgetViolation[] = [];
  const check = (kind: BudgetViolationKind, used: number, limit: number | null): void => {
    if (limit !== null && used >= limit) {
      violations.push({ kind, used, limit });
    }
  };
  check("daily_token", usage.todayTokens, config.dailyTokenBudget);
  check("total_token", usage.totalTokens, config.totalTokenBudget);
  check("daily_cost", usage.todayCostMicros, config.dailyCostBudgetMicros);
  check("total_cost", usage.totalCostMicros, config.totalCostBudgetMicros);
  const unpricedWarning =
    usage.unpricedCalls > 0
      ? `存在 ${usage.unpricedCalls} 次未定价调用，未计入成本预算。`
      : null;
  return { ok: violations.length === 0, config, usage, violations, unpricedWarning };
}

export function evaluateBudgets(
  db: Database,
  env: BudgetEnv = process.env,
  now: Date = new Date(),
): BudgetCheck {
  return evaluateBudgetUsage(readBudgetUsage(db, now), loadBudgetConfig(env));
}

const VIOLATION_LABELS: Record<BudgetViolationKind, string> = {
  daily_token: "今日 token 预算",
  total_token: "总 token 预算",
  daily_cost: "今日成本预算",
  total_cost: "总成本预算",
};

function formatAmount(kind: BudgetViolationKind, value: number): string {
  if (kind === "daily_cost" || kind === "total_cost") {
    return `$${(value / 1_000_000).toFixed(6)}（${value} 微美元）`;
  }
  return `${value} token`;
}

export function budgetViolationMessage(check: BudgetCheck): string | null {
  if (check.ok) return null;
  const lines = check.violations.map(
    (violation) =>
      `${VIOLATION_LABELS[violation.kind]}已用尽（已用 ${formatAmount(violation.kind, violation.used)} / 上限 ${formatAmount(violation.kind, violation.limit)}）`,
  );
  const parts = [`预算超限，无法创建新运行或发起新的模型调用：${lines.join("；")}。`];
  if (check.unpricedWarning) parts.push(`提示：${check.unpricedWarning}`);
  return parts.join(" ");
}
