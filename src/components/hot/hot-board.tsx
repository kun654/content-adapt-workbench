"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Flame,
  Minus,
  Sparkles,
  Star,
} from "lucide-react";
import { cn } from "cn";
import { createProjectAction } from "@/app/actions/projects";
import { Sparkline } from "@/components/dashboard/sparkline";
import { PlatformDot } from "@/components/shared/platform-badge";
import {
  DEMO_HOT_PLATFORMS,
  type DemoHotItem,
  type DemoHotPlatformId,
  type DemoHotTrend,
} from "./demo-hot-data";

type PlatformFilter = "all" | DemoHotPlatformId;
const FAVORITES_KEY = "workbench:hot-favorites";

function formatHeat(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)} 亿`;
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)} 万`;
  return value.toLocaleString("zh-CN");
}

function trendClass(trend: DemoHotTrend): string {
  if (trend === "rising") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (trend === "new") {
    return "border-[color-mix(in_oklab,var(--color-brand)_28%,transparent)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]";
  }
  return "border-border bg-[var(--color-surface-muted)]/60 text-muted-foreground";
}

function TrendIcon({ trend }: { trend: DemoHotTrend }) {
  if (trend === "rising") return <ArrowUpRight className="size-3.5" aria-hidden="true" />;
  if (trend === "falling") return <ArrowDownRight className="size-3.5" aria-hidden="true" />;
  if (trend === "new") return <Sparkles className="size-3.5" aria-hidden="true" />;
  return <Minus className="size-3.5" aria-hidden="true" />;
}

export function HotBoard({ items }: { items: DemoHotItem[] }) {
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(FAVORITES_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            setFavorites(parsed.filter((value): value is string => typeof value === "string"));
          }
        }
      } catch {
        // 忽略本地存储不可用。
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const platformNames = useMemo(
    () => new Map(DEMO_HOT_PLATFORMS.map((item) => [item.id, item.name])),
    [],
  );
  const filtered = useMemo(
    () => (platform === "all" ? items : items.filter((item) => item.platform === platform)),
    [items, platform],
  );

  const toggleFavorite = (id: string) => {
    setFavorites((current) => {
      const next = current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id];
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // 忽略本地存储不可用。
      }
      return next;
    });
  };

  const createTopic = (item: DemoHotItem) => {
    if (pendingId) return;
    setActionError(null);
    setPendingId(item.id);
    const platformName = platformNames.get(item.platform) ?? item.platform;
    const formData = new FormData();
    formData.set("title", item.title);
    formData.set(
      "body",
      `${item.summary}\n\n来源：演示热榜 · ${platformName} · ${item.category}\n标签：${item.tags.map((tag) => `#${tag}`).join(" ")}`,
    );
    startTransition(async () => {
      try {
        const result = await createProjectAction(undefined, formData);
        if (result?.message) setActionError(result.message);
        if (result?.errors?.title || result?.errors?.body) {
          setActionError(result.errors.title ?? result.errors.body ?? "创建失败");
        }
      } catch {
        // redirect() 抛出的 NEXT_REDIRECT 由 Next.js 处理。
      } finally {
        setPendingId(null);
      }
    });
  };

  const filterButtonClass = (active: boolean) =>
    `rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors outline-none ${
      active
        ? "border-transparent bg-[var(--color-ink)] font-semibold text-[var(--color-canvas)]"
        : "border-border bg-card text-muted-foreground hover:border-[var(--color-separator-strong)] hover:text-foreground"
    }`;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div
          role="group"
          aria-label="热榜平台筛选"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            aria-pressed={platform === "all"}
            className={filterButtonClass(platform === "all")}
            onClick={() => setPlatform("all")}
          >
            全部
          </button>
          {DEMO_HOT_PLATFORMS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={platform === item.id}
              className={filterButtonClass(platform === item.id)}
              onClick={() => setPlatform(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <p role="status" className="text-xs text-muted-foreground tabular-nums">
          显示 {filtered.length} / {items.length} 条热榜
        </p>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="rounded-none border border-destructive/30 border-l-[3px] border-l-destructive bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-sm text-destructive"
        >
          {actionError}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-none border border-border bg-card">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-border text-[11px] tracking-wide text-muted-foreground">
              <th className="w-24 py-2.5 pl-4 pr-2 font-medium">平台</th>
              <th className="min-w-[240px] py-2.5 pr-3 font-medium">标题</th>
              <th className="py-2.5 pr-3 font-medium">热度</th>
              <th className="py-2.5 pr-3 font-medium">趋势</th>
              <th className="w-20 py-2.5 pr-3 font-medium">收藏</th>
              <th className="w-24 py-2.5 pr-4 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => {
              const expanded = expandedId === item.id;
              const favorited = favorites.includes(item.id);
              return (
                <FragmentRow key={item.id}>
                  <tr
                    data-testid="hot-item"
                    data-platform={item.platform}
                    className="border-b border-border align-middle transition-colors last:border-0 hover:bg-[var(--color-surface-muted)]/25"
                  >
                    <td className="py-3 pl-4 pr-2">
                      <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-border bg-[var(--color-surface)] px-2 py-0.5 text-xs font-medium whitespace-nowrap">
                        <PlatformDot platform={item.platform} size="sm" />
                        {platformNames.get(item.platform) ?? item.platform}
                      </span>
                    </td>
                    <td className="max-w-0 py-3 pr-3">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "收起" : "查看"}详情：${item.title}`}
                        onClick={() => setExpandedId(expanded ? null : item.id)}
                        className="flex w-full min-w-0 items-center gap-1.5 text-left font-medium hover:underline"
                      >
                        <span className="truncate">{item.title}</span>
                        <ChevronDown
                          className={cn(
                            "size-3.5 shrink-0 text-muted-foreground transition-transform",
                            expanded && "rotate-180",
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                        <Flame className="size-3.5 text-[var(--color-warning)]" aria-hidden="true" />
                        {formatHeat(item.heat)}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-xs font-medium",
                          trendClass(item.trend),
                        )}
                      >
                        <TrendIcon trend={item.trend} />
                        {item.changeLabel}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        aria-pressed={favorited}
                        aria-label={favorited ? `取消收藏 ${item.title}` : `收藏 ${item.title}`}
                        onClick={() => toggleFavorite(item.id)}
                        className={cn(
                          "inline-flex min-h-8 items-center gap-1 rounded-[4px] border px-2.5 text-xs font-medium transition-colors",
                          favorited
                            ? "border-[color-mix(in_oklab,var(--color-warning)_35%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
                            : "border-border bg-card text-muted-foreground hover:bg-[var(--color-fill-2)] hover:text-foreground",
                        )}
                      >
                        <Star
                          className={cn("size-3.5", favorited && "fill-current")}
                          aria-hidden="true"
                        />
                        {favorited ? "已收藏" : "收藏"}
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        disabled={pendingId === item.id}
                        onClick={() => createTopic(item)}
                        className="inline-flex min-h-8 items-center rounded-[4px] bg-[var(--color-brand-fill)] px-3 text-xs font-semibold text-[var(--color-brand-contrast)] transition-colors hover:bg-[color-mix(in_oklab,var(--color-brand-fill)_88%,var(--color-canvas))] disabled:opacity-70"
                      >
                        {pendingId === item.id ? "创建中…" : "做成选题"}
                      </button>
                    </td>
                  </tr>
                  {expanded ? (
                    <tr className="border-b border-border bg-[var(--color-surface-muted)]/35 last:border-0">
                      <td colSpan={6} className="px-4 py-4">
                        <div className="flex flex-col gap-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span className="rounded-[3px] border border-border bg-card px-2 py-0.5">
                              {item.category}
                            </span>
                            <Sparkline
                              values={item.spark}
                              label={`${item.title} 热度趋势`}
                              className="h-7 w-24"
                            />
                          </div>
                          <p className="text-[13px] leading-relaxed text-muted-foreground">
                            {item.summary}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {item.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-[3px] bg-[var(--color-brand-soft)] px-2 py-0.5 text-xs text-[var(--color-brand-ink)]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </FragmentRow>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
