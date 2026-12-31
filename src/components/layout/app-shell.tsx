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
      className="flex size-8 shrink-0 items-center justify-center rounded-[4px] bg-[var(--color-ink)] text-[15px] leading-none font-bold text-[var(--color-canvas)]"
    >
      创
    </span>
  );
}

function navIconClass(active: boolean): string {
  return cn(
    "flex size-5 shrink-0 items-center justify-center transition-colors",
    active ? "text-[var(--color-brand)]" : "text-muted-foreground",
  );
}

const NAV_ROW_CLASS =
  "group relative flex min-h-9 items-center gap-2.5 rounded-[4px] px-2.5 py-1.5 text-[14px] outline-none transition-[background-color,color] duration-[var(--motion-duration-fast)]";
const NAV_ACTIVE_CLASS =
  "bg-[var(--color-brand-soft)] font-semibold text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-[2px] before:rounded-full before:bg-[var(--color-brand)] before:content-['']";
const NAV_IDLE_CLASS = "text-foreground hover:bg-[var(--color-fill-2)]";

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
    <div className="flex min-h-screen w-full bg-[var(--color-canvas)]">
      <aside className="sticky top-0 hidden h-screen w-[224px] shrink-0 flex-col border-r border-border bg-[var(--color-canvas)] px-4 py-5 lg:flex">
        <Link href="/workspace" className="flex items-center gap-2.5 rounded-[4px] outline-none">
          <BrandMark />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[16px] font-bold tracking-[-0.01em]">创作工作台</span>
            <span className="truncate text-[11px] text-muted-foreground">本地工作区</span>
          </span>
        </Link>

        <Link
          href="/projects/new"
          className={buttonVariants({
            size: "sm",
            className: "mt-5 h-10 w-full justify-center gap-1.5 rounded-[4px] text-[13.5px]",
          })}
        >
          <Plus className="size-4" aria-hidden="true" />
          新建内容
        </Link>

        <nav
          aria-label="主导航"
          data-testid="desktop-main-nav"
          className="mt-6 flex min-h-0 flex-col gap-0.5"
        >
          <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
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
                className={cn(NAV_ROW_CLASS, isActive ? NAV_ACTIVE_CLASS : NAV_IDLE_CLASS)}
              >
                <span className={navIconClass(isActive)}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-2 pt-4">
          <SpaceModeSwitch mode={initialSpaceMode} demoEnabled={demoEnabled} />
          <div className="border-t border-border pt-2">
            <Link
              href={SETTINGS_NAV_ITEM.href}
              data-testid="sidebar-settings-link"
              aria-current={settingsActive ? "page" : undefined}
              className={cn(
                NAV_ROW_CLASS,
                settingsActive ? NAV_ACTIVE_CLASS : NAV_IDLE_CLASS,
              )}
            >
              <span className={navIconClass(settingsActive)}>
                <Settings className="size-4" aria-hidden="true" />
              </span>
              <span className="truncate">{SETTINGS_NAV_ITEM.label}</span>
            </Link>
          </div>
        </div>
      </aside>

      <div className="app-content flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-[52px] items-center justify-between gap-2 border-b border-border bg-[var(--color-canvas)]/95 px-4 py-2 backdrop-blur lg:hidden">
          <Link
            href="/workspace"
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-[4px] outline-none"
          >
            <BrandMark />
            <span className="truncate text-sm font-bold tracking-[-0.01em]">创作工作台</span>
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
                "inline-flex size-11 shrink-0 items-center justify-center rounded-[4px] border transition-colors outline-none",
                settingsActive
                  ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                  : "border-border bg-card text-foreground",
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
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-[var(--color-surface)] px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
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
                  "relative flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-[2px] rounded-[4px] px-1 py-1.5 text-xs font-medium outline-none transition-colors duration-[var(--motion-duration-fast)]",
                  isActive
                    ? "font-semibold text-[var(--color-brand-ink)] before:absolute before:inset-x-5 before:top-0 before:h-[2px] before:rounded-full before:bg-[var(--color-brand)] before:content-['']"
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

      {!assistantOpen ? (
        <Button
          type="button"
          size="lg"
          aria-label="打开助手"
          aria-expanded={false}
          data-testid="assistant-toggle"
          onClick={openAssistant}
          className="fixed right-4 bottom-24 z-40 h-[38px] gap-1.5 rounded-full bg-[var(--color-ink)] px-3.5 text-[13px] font-semibold text-[var(--color-surface)] shadow-[var(--shadow-float)] hover:bg-[#2b2a26] lg:right-6 lg:bottom-6"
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
