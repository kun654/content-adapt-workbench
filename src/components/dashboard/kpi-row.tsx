import { CountUpNumber } from "./count-up-number";
import type { DashboardKpi } from "@/lib/dashboard/analytics";

function formatDelta(value: number, unit: DashboardKpi["deltaUnit"]): string {
  if (value === 0) return "0";
  const sign = value > 0 ? "+" : "-";
  const abs = Math.abs(value);
  if (unit === "percent") return `${sign}${abs.toFixed(1)}%`;
  if (unit === "pp") return `${sign}${abs.toFixed(1)}pp`;
  return `${sign}${abs.toLocaleString("zh-CN")}`;
}

function deltaClass(value: number): string {
  if (value > 0) return "text-[var(--color-success)]";
  if (value < 0) return "text-[var(--color-danger)]";
  return "text-muted-foreground";
}

const DELTA_LABELS: Array<{ key: "today" | "week" | "month"; label: string }> = [
  { key: "today", label: "今日" },
  { key: "week", label: "近 7 天" },
  { key: "month", label: "近 30 天" },
];

export function KpiRow({ kpis }: { kpis: DashboardKpi[] }) {
  return (
    <section aria-label="关键指标" data-testid="data-kpi-row" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((kpi) => (
        <article
          key={kpi.key}
          data-testid={`kpi-card-${kpi.key}`}
          className="flex min-w-0 flex-col gap-3 rounded-[20px] border border-border/70 bg-card p-4 shadow-[var(--shadow-card)]"
        >
          <p className="text-[13px] font-medium text-muted-foreground">{kpi.label}</p>
          <div className="flex min-w-0 items-end">
            {kpi.valueKind === "percent" ? (
              <CountUpNumber
                value={kpi.value}
                decimals={1}
                grouping={false}
                suffix="%"
                testId={kpi.valueTestId}
                className="text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[34px]"
              />
            ) : kpi.valueKind === "compact" ? (
              <CountUpNumber
                value={kpi.value}
                compact
                testId={kpi.valueTestId}
                className="text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[34px]"
              />
            ) : (
              <CountUpNumber
                value={kpi.value}
                testId={kpi.valueTestId}
                className="text-[30px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[34px]"
              />
            )}
          </div>
          <dl className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] sm:text-[13px]">
            {DELTA_LABELS.map((delta) => {
              const value = kpi.deltas[delta.key];
              return (
                <div key={delta.key} className="inline-flex items-center gap-1 whitespace-nowrap">
                  <dt className="text-muted-foreground">{delta.label}</dt>
                  <dd
                    data-testid={`kpi-delta-${kpi.key}-${delta.key}`}
                    className={`font-semibold tabular-nums ${deltaClass(value)}`}
                  >
                    {formatDelta(value, kpi.deltaUnit)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </article>
      ))}
    </section>
  );
}
