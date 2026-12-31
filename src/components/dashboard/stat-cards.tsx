import type { ReactNode } from "react";

export function TrendHeroCard({
  title,
  label,
  value,
  badge,
  hint,
  icon,
  chart,
  testId,
}: {
  title: string;
  label: string;
  value: ReactNode;
  badge: string;
  hint: string;
  icon: ReactNode;
  chart: ReactNode;
  testId?: string;
}) {
  return (
    <article
      data-testid={testId}
      className="dashboard-card group relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-none border border-border bg-card p-4 sm:p-5"
    >
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-[17px] font-bold tracking-[-0.01em]">{title}</h2>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">{hint}</p>
        </div>
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[4px] border border-border bg-[var(--color-surface-muted)]/60 text-muted-foreground"
        >
          {icon}
        </span>
      </div>
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[12px] font-medium text-muted-foreground">{label}</span>
          {value}
        </div>
        <span className="rounded-[3px] border border-border bg-[var(--color-surface-muted)]/60 px-2 py-0.5 text-[12px] font-medium text-foreground tabular-nums">
          {badge}
        </span>
      </div>
      <div className="relative">{chart}</div>
    </article>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  testId,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
  testId?: string;
}) {
  return (
    <article
      data-testid={testId}
      className="dashboard-card group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-none border border-border bg-card p-5"
    >
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium text-muted-foreground">{label}</p>
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-[4px] border border-border bg-[var(--color-surface-muted)]/60 text-muted-foreground"
        >
          {icon}
        </span>
      </div>
      <div className="relative flex items-end">{value}</div>
      <p className="relative text-[12px] leading-relaxed text-muted-foreground">{hint}</p>
    </article>
  );
}
