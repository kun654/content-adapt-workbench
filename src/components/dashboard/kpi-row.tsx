import type { ReactNode } from "react";

export function KpiRow({ children }: { children: ReactNode }) {
  return (
    <div
      className="grid gap-3"
      style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}
    >
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  testId,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  testId?: string;
}) {
  return (
    <article
      data-testid={testId}
      className="flex min-w-0 flex-col gap-1.5 rounded-[20px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]"
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="min-w-0 text-[26px] leading-8 font-bold tracking-[-0.02em] tabular-nums">
        {value}
      </div>
      {hint ? <p className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </article>
  );
}
