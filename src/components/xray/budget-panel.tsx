import { formatMicrosUsd } from "@/lib/observability/pricing";
import { budgetViolationMessage, type BudgetCheck } from "@/lib/observability/budget";

function limitLabel(limit: number | null, kind: "token" | "cost"): string {
  if (limit === null) return "不限";
  if (kind === "cost") return formatMicrosUsd(limit);
  return limit.toLocaleString("en-US");
}

export function BudgetPanel({ budget }: { budget: BudgetCheck }) {
  const { config, usage } = budget;
  const rows = [
    {
      label: "今日 token",
      used: usage.todayTokens.toLocaleString("en-US"),
      limit: limitLabel(config.dailyTokenBudget, "token"),
    },
    {
      label: "总 token",
      used: usage.totalTokens.toLocaleString("en-US"),
      limit: limitLabel(config.totalTokenBudget, "token"),
    },
    {
      label: "今日成本（已定价）",
      used: formatMicrosUsd(usage.todayCostMicros),
      limit: limitLabel(config.dailyCostBudgetMicros, "cost"),
    },
    {
      label: "总成本（已定价）",
      used: formatMicrosUsd(usage.totalCostMicros),
      limit: limitLabel(config.totalCostBudgetMicros, "cost"),
    },
  ];
  return (
    <section
      aria-label="用量与预算"
      data-testid="xray-budget-panel"
      className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">用量与预算</h2>
        <span
          data-testid="xray-budget-status"
          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            budget.ok
              ? "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]"
              : "border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
          }`}
        >
          {budget.ok ? "预算正常" : "预算已超限"}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex min-w-0 flex-col gap-0.5 rounded-[12px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2"
          >
            <dt className="text-[11px] text-muted-foreground">{row.label}</dt>
            <dd className="text-sm font-semibold tabular-nums break-words">{row.used}</dd>
            <dd className="text-[11px] text-muted-foreground tabular-nums break-words">
              上限 {row.limit}
            </dd>
          </div>
        ))}
      </dl>
      {!budget.ok ? (
        <p
          role="alert"
          data-testid="xray-budget-violation"
          className="rounded-[12px] border border-destructive/25 bg-[var(--color-danger-soft)]/70 px-3 py-2 text-xs leading-relaxed break-words text-destructive"
        >
          {budgetViolationMessage(budget)}
        </p>
      ) : null}
      {budget.unpricedWarning ? (
        <p
          data-testid="xray-unpriced-warning"
          className="rounded-[12px] border border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs leading-relaxed break-words text-[var(--color-warning)]"
        >
          {budget.unpricedWarning} 成本预算只累计已定价调用。
        </p>
      ) : null}
    </section>
  );
}
