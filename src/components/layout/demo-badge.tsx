import { FlaskConical } from "lucide-react";

export function DemoBadge({
  label = "演示数据",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded-[3px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)]/60 px-2.5 py-0.5 text-[11px] font-medium tracking-[0.02em] text-[var(--color-warning)] ${className}`}
    >
      <FlaskConical className="size-3" aria-hidden="true" />
      {label}
    </span>
  );
}
