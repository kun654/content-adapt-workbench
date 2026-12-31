"use client";

import { cn } from "cn";

export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full border-0 p-[2px] transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-[var(--color-brand)]/30 disabled:cursor-not-allowed disabled:opacity-45",
        checked ? "bg-[var(--color-brand)]" : "bg-[var(--color-separator-strong)]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "block size-[14px] rounded-full bg-white shadow-sm transition-transform duration-150",
          checked && "translate-x-[14px]",
        )}
      />
    </button>
  );
}
