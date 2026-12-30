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
      className="dashboard-card group relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-14 size-40 rounded-full bg-[radial-gradient(circle,var(--color-brand-soft),transparent_68%)] opacity-90 transition-transform duration-300 group-hover:scale-110"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        </div>
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)] ring-1 ring-[color-mix(in_oklab,var(--color-brand)_16%,transparent)]"
        >
          {icon}
        </span>
      </div>
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          {value}
        </div>
        <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-brand-ink)] tabular-nums">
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
      className="dashboard-card group relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-[22px] border border-border/70 bg-card/95 p-5 shadow-[var(--shadow-card)]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-[radial-gradient(circle,var(--color-brand-soft),transparent_68%)] opacity-80 transition-transform duration-300 group-hover:scale-110"
      />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)] ring-1 ring-[color-mix(in_oklab,var(--color-brand)_16%,transparent)]"
        >
          {icon}
        </span>
      </div>
      <div className="relative flex items-end">{value}</div>
      <p className="relative text-xs leading-relaxed text-muted-foreground">{hint}</p>
    </article>
  );
}
