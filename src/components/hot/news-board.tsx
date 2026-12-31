"use client";

import { useMemo, useState } from "react";
import { Clock, Lightbulb } from "lucide-react";
import {
  DEMO_NEWS_CATEGORIES,
  type DemoNewsCategory,
  type DemoNewsItem,
} from "./demo-hot-data";

type NewsFilter = "全部" | DemoNewsCategory;

export function NewsBoard({ items }: { items: DemoNewsItem[] }) {
  const [category, setCategory] = useState<NewsFilter>("全部");
  const filtered = useMemo(
    () => (category === "全部" ? items : items.filter((item) => item.category === category)),
    [category, items],
  );

  const filterButtonClass = (active: boolean) =>
    `rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors outline-none ${
      active
        ? "border-transparent bg-[var(--color-ink)] font-semibold text-[var(--color-canvas)]"
        : "border-border bg-card text-muted-foreground hover:border-[var(--color-separator-strong)] hover:text-foreground"
    }`;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="行业新闻分类筛选"
            className="flex flex-wrap items-center gap-1.5"
          >
            {DEMO_NEWS_CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={category === item}
                className={filterButtonClass(category === item)}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <p role="status" className="text-xs text-muted-foreground tabular-nums">
            显示 {filtered.length} / {items.length} 条
          </p>
        </div>
      </div>

      <div className="flex flex-col divide-y divide-border border border-border bg-card">
        {filtered.map((item) => (
          <article
            key={item.id}
            data-testid="news-item"
            className="flex min-w-0 flex-col gap-3 bg-card p-4 transition-colors hover:bg-[var(--color-surface-muted)]/20 sm:p-5"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-[3px] bg-[var(--color-brand-soft)] px-2 py-0.5 font-semibold text-[var(--color-brand-ink)]">
                {item.category}
              </span>
              <span>{item.source}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{item.publishedAt}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" aria-hidden="true" />
                {item.readMinutes} 分钟
              </span>
            </div>

            <h2 className="text-[17px] leading-snug font-bold tracking-[-0.01em] break-words">
              {item.title}
            </h2>
            <p className="text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
              {item.summary}
            </p>

            <div className="flex flex-wrap items-center gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-[3px] border border-border bg-[var(--color-surface-muted)]/50 px-2 py-0.5 text-xs text-muted-foreground"
                >
                  #{tag}
                </span>
              ))}
            </div>

            <div className="flex flex-col gap-2 rounded-none border border-border border-l-2 border-l-[var(--color-brand)] bg-[var(--color-surface-muted)]/40 p-3 sm:flex-row sm:items-start sm:justify-between">
              <p className="flex min-w-0 items-start gap-2 text-xs leading-relaxed">
                <Lightbulb
                  className="mt-0.5 size-3.5 shrink-0 text-[var(--color-warning)]"
                  aria-hidden="true"
                />
                <span>
                  <span className="font-semibold text-foreground">选题切入点：</span>
                  <span className="text-muted-foreground">{item.takeaway}</span>
                </span>
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
