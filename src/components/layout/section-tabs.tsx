"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { isTabActive, type SectionTabItem } from "./nav";

export function SectionTabs({
  items,
  ariaLabel,
  className,
  badges,
}: {
  items: readonly SectionTabItem[];
  ariaLabel: string;
  className?: string;
  badges?: Partial<Record<string, ReactNode>>;
}) {
  const pathname = usePathname() ?? "";

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "flex w-full max-w-full items-center gap-1 overflow-x-auto border-b border-border",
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
              "relative inline-flex min-h-10 shrink-0 items-center px-3 text-[14px] font-medium transition-colors duration-[var(--motion-duration-fast)]",
              active
                ? "font-semibold text-foreground after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:bg-[var(--color-brand)] after:content-['']"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
            {badges?.[item.href] != null ? (
              <em
                aria-hidden="true"
                className={cn(
                  "ml-1 text-[12px] font-normal not-italic tabular-nums",
                  active ? "text-[var(--color-brand-ink)]" : "text-muted-foreground/70",
                )}
              >
                {badges[item.href]}
              </em>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
