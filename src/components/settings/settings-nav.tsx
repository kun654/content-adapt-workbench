"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import {
  SETTINGS_ADVANCED_TABS,
  SETTINGS_REGULAR_TABS,
  isTabActive,
} from "@/components/layout/nav";

function tabClass(active: boolean): string {
  return cn(
    "flex min-h-9 items-center rounded-[4px] px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-[var(--motion-duration-fast)]",
    active
      ? "bg-[var(--color-surface-muted)] font-semibold text-foreground"
      : "text-muted-foreground hover:bg-[var(--color-fill-2)] hover:text-foreground",
  );
}

export function SettingsNav() {
  const pathname = usePathname() ?? "";
  const advancedActive = SETTINGS_ADVANCED_TABS.some((item) => isTabActive(pathname, item));
  return (
    <nav
      aria-label="设置导航"
      className="flex flex-wrap gap-0.5 lg:flex-col"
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
      <details open={advancedActive} className="group mt-2 border-t border-border pt-2">
        <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-[4px] px-3 py-1.5 text-[13.5px] font-medium text-muted-foreground outline-none hover:bg-[var(--color-fill-2)] hover:text-foreground [&::-webkit-details-marker]:hidden">
          高级设置
          <ChevronDown
            className="size-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="mt-1 flex flex-col gap-1">
          {SETTINGS_ADVANCED_TABS.map((item) => {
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
        </div>
      </details>
    </nav>
  );
}
