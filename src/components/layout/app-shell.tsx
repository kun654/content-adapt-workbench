"use client";

import { useCallback, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bot,
  CalendarDays,
  FileText,
  Flame,
  Plus,
  Settings,
  Sparkles,
} from "lucide-react";
import { cn } from "cn";
import { AssistantSidebar } from "@/components/agent/agent-sidebar";
import { Button, buttonVariants } from "@/components/ui/button";
import type { SpaceMode } from "@/lib/shared/space-mode";
import { SpaceModeSwitch } from "./space-mode-switch";
import { NAV_ITEMS, SETTINGS_NAV_ITEM, resolveActiveNav } from "./nav";

const NAV_ICONS = {
  content: FileText,
  calendar: CalendarDays,
  data: BarChart3,
  hot: Flame,
} as const;

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-brand-fill)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
    >
      <Sparkles className="size-[18px]" />
    </span>
  );
}

function navIconClass(active: boolean): string {
  return cn(
    "flex size-5 shrink-0 items-center justify-center transition-colors",
    active ? "text-[var(--color-brand-ink)]" : "text-muted-foreground",
  );
}

const NAV_ROW_CLASS =
  "group flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] outline-none transition-[background-color,color] duration-[var(--motion-duration-fast)]";

export function AppShell({
  children,
  initialSpaceMode = "real",
  demoEnabled = false,
}: {
  children: ReactNode;
  initialSpaceMode?: SpaceMode;
  demoEnabled?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const active = resolveActiveNav(pathname);
  const settingsActive = active === SETTINGS_NAV_ITEM.key;
  const [assistantOpen, setAssistantOpen] = useState(false);

  const openAssistant = useCallback(() => setAssistantOpen(true), []);
  const closeAssistant = useCallback(() => setAssistantOpen(false), []);

  return (
    <div className="min-h-screen w-full lg:flex lg:gap-4 lg:p-3">
      <aside className="glass-surface-strong sticky top-3 hidden h-[calc(100vh-1.5rem)] w-[232px] shrink-0 flex-col rounded-[22px] p-4 lg:flex">
        <Link href="/workspace" className="flex items-center gap-2.5 rounded-[14px] outline-none">
          <BrandMark />
          <span className="truncate text-[15px] font-semibold tracking-tight">创作工作台</span>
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
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.key];
            const isActive = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  NAV_ROW_CLASS,
                  isActive
                    ? "bg-[var(--color-fill-2)] font-semibold text-[var(--color-brand-ink)]"
                    : "text-foreground hover:bg-[var(--color-fill-2)]",
                )}
              >
                <span className={navIconClass(isActive)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-2.5 pt-4">
          <SpaceModeSwitch mode={initialSpaceMode} demoEnabled={demoEnabled} />
          <Link
            href={SETTINGS_NAV_ITEM.href}
            data-testid="sidebar-settings-link"
            aria-current={settingsActive ? "page" : undefined}
            className={cn(
              NAV_ROW_CLASS,
              settingsActive
                ? "bg-[var(--color-fill-2)] font-semibold text-[var(--color-brand-ink)]"
                : "text-foreground hover:bg-[var(--color-fill-2)]",
            )}
          >
            <span className={navIconClass(settingsActive)}>
              <Settings className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{SETTINGS_NAV_ITEM.label}</span>
          </Link>
        </div>
      </aside>

      <div className="app-content flex min-w-0 flex-1 flex-col">
        <header className="glass-surface sticky top-0 z-30 flex min-h-[52px] items-center justify-between gap-2 px-4 py-2 lg:hidden">
          <Link
            href="/workspace"
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-full outline-none"
          >
            <BrandMark />
            <span className="truncate text-sm font-semibold tracking-tight">创作工作台</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5">
            <SpaceModeSwitch
              mode={initialSpaceMode}
              demoEnabled={demoEnabled}
              compact
              className="h-9"
            />
            <Link
              href={SETTINGS_NAV_ITEM.href}
              data-testid="mobile-settings-link"
              aria-label={SETTINGS_NAV_ITEM.label}
              aria-current={settingsActive ? "page" : undefined}
              className={cn(
                "inline-flex size-11 shrink-0 items-center justify-center rounded-full border transition-colors outline-none",
                settingsActive
                  ? "border-transparent bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                  : "border-border/70 bg-card/75 text-foreground",
              )}
            >
              <Settings className="size-[18px]" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <div className="min-w-0 flex-1 pb-24 lg:pb-0">{children}</div>

        <nav
          aria-label="主导航"
          data-testid="mobile-main-nav"
          className="glass-surface-strong fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-[380px] items-center justify-around gap-1 rounded-[28px] p-1 lg:hidden"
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
                  "flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-[2px] rounded-[14px] px-1 py-1.5 text-xs font-medium outline-none transition-colors duration-[var(--motion-duration-fast)]",
                  isActive ? "text-[var(--color-brand-ink)]" : "text-muted-foreground",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {!assistantOpen ? (
        <Button
          type="button"
          size="lg"
          aria-label="打开助手"
          aria-expanded={false}
          data-testid="assistant-toggle"
          onClick={openAssistant}
          className="fixed right-4 bottom-24 z-40 gap-2 rounded-full px-5 shadow-[var(--shadow-card-hover)] lg:right-6 lg:bottom-6"
        >
          <Bot className="size-4" aria-hidden="true" />
          助手
        </Button>
      ) : null}

      {assistantOpen ? (
        <>
          <button
            type="button"
            aria-label="关闭助手遮罩"
            data-testid="assistant-backdrop"
            onClick={closeAssistant}
            className="fixed inset-0 z-40 bg-black/25 md:bg-black/15"
          />
          <AssistantSidebar onClose={closeAssistant} />
        </>
      ) : null}
    </div>
  );
}
