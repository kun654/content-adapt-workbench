"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bot,
  Flame,
  Plus,
  Send,
  Settings,
  Sparkles,
} from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { NAV_ITEMS, SETTINGS_NAV_ITEM, resolveActiveNav } from "./nav";

const NAV_ICONS = {
  publish: Send,
  data: BarChart3,
  agent: Bot,
  hot: Flame,
} as const;

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-[13px] bg-primary text-primary-foreground shadow-[0_6px_16px_color-mix(in_oklab,var(--color-brand)_30%,transparent)]"
    >
      <Sparkles className="size-[18px]" />
    </span>
  );
}

function navIconBoxClass(active: boolean, compact = false): string {
  return cn(
    "flex shrink-0 items-center justify-center transition-colors",
    compact ? "size-5 rounded-full" : "size-8 rounded-[11px]",
    active
      ? "bg-card text-[var(--color-brand-ink)] shadow-xs"
      : "bg-[var(--color-surface-muted)]/70 text-muted-foreground",
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const active = resolveActiveNav(pathname);
  const settingsActive = active === SETTINGS_NAV_ITEM.key;

  return (
    <div className="min-h-screen w-full lg:flex lg:gap-4 lg:p-3">
      <aside className="glass-surface-strong sticky top-3 hidden h-[calc(100vh-1.5rem)] w-[232px] shrink-0 flex-col rounded-[28px] p-4 lg:flex">
        <Link
          href="/data"
          className="flex items-center gap-2.5 rounded-[16px] outline-none focus-visible:ring-4 focus-visible:ring-ring/25"
        >
          <BrandMark />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold tracking-tight">创作工作台</span>
            <span className="truncate text-[11px] text-muted-foreground">Creator Workspace</span>
          </span>
        </Link>

        <Link
          href="/projects/new"
          className={buttonVariants({
            size: "sm",
            className: "mt-4 w-full justify-center gap-1.5",
          })}
        >
          <Plus className="size-4" aria-hidden="true" />
          新建内容
        </Link>

        <nav
          aria-label="主导航"
          data-testid="desktop-main-nav"
          className="mt-6 flex min-h-0 flex-col gap-1"
        >
          <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            工作区
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.key];
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-2.5 rounded-[15px] px-2.5 py-2 text-sm outline-none transition-[background-color,color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:ring-4 focus-visible:ring-ring/25",
                  isActive
                    ? "bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand-ink)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-brand)_18%,transparent)]"
                    : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
                )}
              >
                <span className={navIconBoxClass(isActive)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Link
            href={SETTINGS_NAV_ITEM.href}
            data-testid="sidebar-settings-link"
            aria-current={settingsActive ? "page" : undefined}
            className={cn(
              "group flex items-center gap-2.5 rounded-[15px] px-2.5 py-2 text-sm outline-none transition-[background-color,color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:ring-4 focus-visible:ring-ring/25",
              settingsActive
                ? "bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand-ink)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-brand)_18%,transparent)]"
                : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
            )}
          >
            <span className={navIconBoxClass(settingsActive)}>
              <Settings className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{SETTINGS_NAV_ITEM.label}</span>
          </Link>
          <div className="rounded-[18px] border border-border/60 bg-card/55 px-3 py-2.5">
            <p className="text-xs font-medium">本地工作区</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              单用户 · 数据保存在本机
            </p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-surface sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 lg:hidden">
          <Link
            href="/data"
            className="flex min-w-0 items-center gap-2 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ring/25"
          >
            <BrandMark />
            <span className="truncate text-sm font-semibold tracking-tight">创作工作台</span>
          </Link>
          <Link
            href={SETTINGS_NAV_ITEM.href}
            data-testid="mobile-settings-link"
            aria-label={SETTINGS_NAV_ITEM.label}
            aria-current={settingsActive ? "page" : undefined}
            className={cn(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-full border shadow-xs transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/25",
              settingsActive
                ? "border-transparent bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                : "border-border/70 bg-card/75 text-foreground",
            )}
          >
            <Settings className="size-[18px]" aria-hidden="true" />
          </Link>
        </header>

        <div className="min-w-0 flex-1 pb-24 lg:pb-0">{children}</div>

        <nav
          aria-label="主导航"
          data-testid="mobile-main-nav"
          className="glass-surface-strong fixed inset-x-3 bottom-3 z-30 flex items-center justify-around gap-1 rounded-[24px] px-1.5 py-1.5 lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.key];
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] px-1 py-1.5 text-[10px] font-medium outline-none transition-colors duration-[var(--motion-duration-fast)] focus-visible:ring-4 focus-visible:ring-ring/25",
                  isActive
                    ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                    : "text-muted-foreground",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
