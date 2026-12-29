"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  Minus,
  Sparkles,
} from "lucide-react";
import { Sparkline } from "@/components/dashboard/sparkline";
import {
  DEMO_HOT_PLATFORMS,
  type DemoHotItem,
  type DemoHotPlatformId,
  type DemoHotTrend,
} from "./demo-hot-data";

type PlatformFilter = "all" | DemoHotPlatformId;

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
  return "border-border/70 bg-[var(--color-surface-muted)]/60 text-muted-foreground";
}

function TrendIcon({ trend }: { trend: DemoHotTrend }) {
  if (trend === "rising") return <ArrowUpRight className="size-3" aria-hidden="true" />;
  if (trend === "falling") return <ArrowDownRight className="size-3" aria-hidden="true" />;
  if (trend === "new") return <Sparkles className="size-3" aria-hidden="true" />;
  return <Minus className="size-3" aria-hidden="true" />;
}

export function HotBoard({ items }: { items: DemoHotItem[] }) {
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const platformNames = useMemo(
    () => new Map(DEMO_HOT_PLATFORMS.map((item) => [item.id, item.name])),
    [],
  );
  const filtered = useMemo(
    () => (platform === "all" ? items : items.filter((item) => item.platform === platform)),
    [items, platform],
  );

  const filterButtonClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/25 ${
      active
        ? "border-transparent bg-primary text-primary-foreground shadow-xs"
        : "border-border/70 bg-card/75 text-muted-foreground hover:bg-card hover:text-foreground"
    }`;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
            显示 {filtered.length} / {items.length} 条演示热榜
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {filtered.map((item) => (
          <article
            key={item.id}
            data-testid="hot-item"
            data-platform={item.platform}
            className="flex min-w-0 gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)] sm:gap-4 sm:p-5"
          >
            <div className="flex w-8 shrink-0 flex-col items-center">
              <span
                className={`flex size-8 items-center justify-center rounded-[12px] text-sm font-bold tabular-nums ${
                  item.rank <= 3
                    ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                    : "bg-[var(--color-surface-muted)]/70 text-muted-foreground"
                }`}
              >
                {item.rank}
              </span>
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/60 px-2 py-0.5 font-medium text-foreground">
                  {platformNames.get(item.platform) ?? item.platform}
                </span>
                <span className="rounded-full border border-border/70 bg-card px-2 py-0.5 text-muted-foreground">
                  {item.category}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${trendClass(item.trend)}`}
                >
                  <TrendIcon trend={item.trend} />
                  {item.changeLabel}
                </span>
              </div>

              <h2 className="text-[15px] leading-snug font-semibold tracking-tight break-words sm:text-base">
                {item.title}
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                {item.summary}
              </p>

              <div className="flex flex-wrap items-center gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-[var(--color-brand-soft)]/60 px-2 py-0.5 text-[11px] text-[var(--color-brand-ink)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-2.5">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <Flame className="size-3.5 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
                  <span className="text-muted-foreground">热度</span>
                  <span className="font-semibold tabular-nums">{formatHeat(item.heat)}</span>
                  <Sparkline
                    values={item.spark}
                    label={`${item.title} 热度趋势（演示数据）`}
                    className="ml-1 h-7 w-20 shrink-0"
                  />
                </div>
                <Link
                  href="/research"
                  className="inline-flex h-8 items-center rounded-full border border-border/70 bg-card px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-[var(--color-surface-muted)] focus-visible:ring-4 focus-visible:ring-ring/25"
                >
                  去选题研究 →
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
