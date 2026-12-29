"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { isTabActive, type SectionTabItem } from "./nav";

export function SectionTabs({
  items,
  ariaLabel,
  className,
}: {
  items: readonly SectionTabItem[];
  ariaLabel: string;
  className?: string;
}) {
  const pathname = usePathname() ?? "";

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "flex w-fit max-w-full flex-wrap items-center gap-1 rounded-[18px] border border-border/60 bg-card/70 p-1.5 shadow-xs",
        className,
      )}
    >
      {items.map((item) => {
        const active = isTabActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-[var(--motion-duration-fast)] outline-none focus-visible:ring-4 focus-visible:ring-ring/25",
              active
                ? "bg-primary text-primary-foreground shadow-[0_4px_12px_color-mix(in_oklab,var(--color-brand)_24%,transparent)]"
                : "text-muted-foreground hover:bg-[var(--color-surface-muted)]/70 hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
