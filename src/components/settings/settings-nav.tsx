"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { SETTINGS_TABS, isTabActive } from "@/components/layout/nav";

export function SettingsNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav
      aria-label="设置导航"
      className="flex flex-wrap gap-1 rounded-[16px] border border-border/60 bg-card/60 p-2 lg:flex-col"
    >
      {SETTINGS_TABS.map((item) => {
        const active = isTabActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center rounded-[10px] px-3 text-sm font-medium transition-colors duration-[var(--motion-duration-fast)]",
              active
                ? "bg-[var(--color-fill-2)] font-semibold text-[var(--color-brand-ink)]"
                : "text-foreground hover:bg-[var(--color-fill-2)]",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
