"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import {
  SETTINGS_ADVANCED_TABS,
  SETTINGS_REGULAR_TABS,
  isTabActive,
} from "@/components/layout/nav";

function tabClass(active: boolean): string {
  return cn(
    "flex min-h-9 shrink-0 items-center rounded-[4px] px-2.5 py-1.5 text-left text-[13.5px] whitespace-nowrap transition-colors duration-[var(--motion-duration-fast)]",
    active
      ? "bg-[var(--color-surface-muted)] font-semibold text-foreground"
      : "font-medium text-muted-foreground hover:bg-[var(--color-fill-2)] hover:text-foreground",
  );
}

export function SettingsNav() {
  const pathname = usePathname() ?? "";
  return (
    <nav
      aria-label="设置导航"
      className="flex flex-row gap-0.5 overflow-x-auto border-b border-border pb-2 lg:sticky lg:top-6 lg:flex-col lg:overflow-visible lg:border-r lg:border-b-0 lg:pr-3.5 lg:pb-0"
    >
      {SETTINGS_REGULAR_TABS.map((item) => {
        const active = isTabActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={tabClass(active)}
          >
            {item.label}
          </Link>
        );
      })}
      <div className="mt-2 hidden border-t border-border pt-2 lg:flex lg:flex-col">
        {SETTINGS_ADVANCED_TABS.map((item) => {
          const active = isTabActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(tabClass(active), "text-[13px]")}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
