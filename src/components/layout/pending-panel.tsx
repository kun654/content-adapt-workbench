import type { ReactNode } from "react";
import { Construction } from "lucide-react";

export function PendingBadge({
  label = "待接入",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-0.5 text-[11px] font-medium tracking-[0.02em] text-muted-foreground ${className}`}
    >
      <Construction className="size-3" aria-hidden="true" />
      {label}
    </span>
  );
}

export function PendingPanel({
  title,
  description,
  items,
  action,
}: {
  title: string;
  description: ReactNode;
  items?: string[];
  action?: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      data-testid="pending-panel"
      className="flex flex-col gap-4 rounded-[22px] border border-dashed border-border/80 bg-card/80 p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:gap-5 sm:p-6"
    >
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-surface-muted)]/70 text-muted-foreground"
      >
        <Construction className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold tracking-tight">{title}</h2>
          <PendingBadge />
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        {items && items.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5 pt-0.5" aria-label="待接入项">
            {items.map((item) => (
              <li
                key={item}
                className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/50 px-2.5 py-0.5 text-[11px] text-muted-foreground"
              >
                {item}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </section>
  );
}
