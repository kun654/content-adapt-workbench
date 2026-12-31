"use client";

import { useMemo, useState, useTransition } from "react";
import { Star } from "lucide-react";
import { cn } from "cn";
import { createProjectAction } from "@/app/actions/projects";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_NEWS_FOCUSED,
  DEMO_HOT_SNAPSHOT_LABEL,
  DEMO_NEWS_CATEGORIES,
  type DemoNewsCategory,
  type DemoNewsItem,
} from "./demo-hot-data";
import { buildNewsTopicBody, newsCategoryCount } from "./hot-logic";
import { NEWS_FOCUSED_KEY, useStoredIds } from "./use-stored-ids";

type NewsFilter = "全部" | DemoNewsCategory;

const CHIP_CLASS =
  "inline-flex h-[26px] items-center gap-1 rounded-[3px] border px-2 text-[11.5px] transition-colors outline-none focus-visible:ring-3 focus-visible:ring-[var(--color-brand)]/30";

function chipClass(active: boolean): string {
  return cn(
    CHIP_CLASS,
    active
      ? "border-[var(--color-ink)] bg-[var(--color-ink)] font-semibold text-[var(--color-canvas)]"
      : "border-border bg-card text-muted-foreground hover:border-[var(--color-separator-strong)] hover:text-foreground",
  );
}

export function NewsBoard({ items }: { items: DemoNewsItem[] }) {
  const [category, setCategory] = useState<NewsFilter>("全部");
  const [focusedOnly, setFocusedOnly] = useState(false);
  const [openOriginalId, setOpenOriginalId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const { ids: focused, toggle: toggleFocused } = useStoredIds(
    NEWS_FOCUSED_KEY,
    DEFAULT_NEWS_FOCUSED,
  );

  const list = useMemo(
    () =>
      items.filter(
        (item) =>
          (category === "全部" || item.category === category) &&
          (!focusedOnly || focused.includes(item.id)),
      ),
    [items, category, focusedOnly, focused],
  );

  const resetFilters = () => {
    setCategory("全部");
    setFocusedOnly(false);
  };

  const createTopic = (item: DemoNewsItem) => {
    if (pendingId) return;
    setActionError(null);
    setPendingId(item.id);
    const formData = new FormData();
    formData.set("title", item.title);
    formData.set("body", buildNewsTopicBody(item));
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

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {actionError ? (
        <p
          role="alert"
          className="border border-destructive/30 border-l-[3px] border-l-destructive bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-sm text-destructive"
        >
          {actionError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="平台新闻分类筛选"
          className="flex min-w-0 flex-1 flex-wrap gap-1.5"
        >
          {DEMO_NEWS_CATEGORIES.map((option) => {
            const active = category === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                className={chipClass(active)}
                onClick={() => setCategory(option)}
              >
                {option}
                <em className="text-[10.5px] font-normal not-italic opacity-65">
                  {newsCategoryCount(items, option)}
                </em>
              </button>
            );
          })}
        </div>
        <label className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
          <Switch checked={focusedOnly} onCheckedChange={setFocusedOnly} label="只看重点" />
          只看重点
        </label>
      </div>

      <div className="border border-border bg-card">
        {list.length === 0 ? (
          <div className="px-5 py-9 text-center text-[13px] text-muted-foreground">
            <b className="mb-1.5 block text-[15px] text-foreground">
              这个分类下暂时没有新闻
            </b>
            换个分类，或关闭「只看重点」再试试。
            <div className="mt-3">
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                查看全部
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {list.map((item) => {
              const focusedItem = focused.includes(item.id);
              const originalOpen = openOriginalId === item.id;
              return (
                <article
                  key={item.id}
                  data-testid="news-item"
                  className="bg-card px-4 py-4 transition-colors hover:bg-[var(--color-surface)] sm:px-[18px]"
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                    <span className="rounded-[3px] border border-border bg-[var(--color-canvas)] px-1.5 py-px text-[11px] font-semibold text-foreground">
                      {item.category}
                    </span>
                    <span
                      className={cn(
                        "rounded-[3px] border px-1.5 py-px text-[10.5px] font-semibold whitespace-nowrap",
                        item.level === "高影响"
                          ? "border-[color-mix(in_oklab,var(--color-brand)_25%,transparent)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      {item.level}
                    </span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span
                        aria-hidden="true"
                        className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--color-surface-muted)] text-[8px] font-bold text-muted-foreground"
                      >
                        闻
                      </span>
                      {item.source}
                    </span>
                    <span className="tabular-nums">{item.publishedAt}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.readMinutes} 分钟</span>
                    {focusedItem ? (
                      <span className="font-semibold text-[var(--color-brand-ink)]">
                        ★ 已重点关注
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mb-1.5 text-[16px] leading-snug font-semibold tracking-[-0.01em] break-words">
                    {item.title}
                  </h3>
                  <p className="mb-2.5 max-w-[840px] text-[12.5px] leading-relaxed text-muted-foreground">
                    {item.summary}
                  </p>
                  <div className="mb-2.5 flex max-w-[840px] items-start gap-2 rounded-r-[3px] border-l-2 border-[var(--color-brand)] bg-[var(--color-surface-muted)]/55 px-2.5 py-2 text-[12.5px] leading-relaxed">
                    <b className="flex-none font-semibold">对创作者的影响</b>
                    <span className="text-muted-foreground">{item.takeaway}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed={focusedItem}
                      aria-label={
                        focusedItem
                          ? `取消重点关注：${item.title}`
                          : `标记为重点关注：${item.title}`
                      }
                      onClick={() => toggleFocused(item.id)}
                      className={cn(
                        "inline-flex h-[27px] items-center gap-1 rounded-[3px] border px-2 text-[11.5px] transition-colors",
                        focusedItem
                          ? "border-[var(--color-brand)] text-[var(--color-brand-ink)]"
                          : "border-border text-muted-foreground hover:border-[var(--color-ink)] hover:text-foreground",
                      )}
                    >
                      <Star
                        className={cn("size-3.5", focusedItem && "fill-current")}
                        aria-hidden="true"
                      />
                      {focusedItem ? "已重点" : "重点"}
                    </button>
                    <Button
                      type="button"
                      size="xs"
                      disabled={pendingId === item.id}
                      onClick={() => createTopic(item)}
                      className="h-[27px] border-transparent bg-[var(--color-brand)] px-2 text-[11.5px] text-white hover:bg-[var(--color-brand-ink)]"
                    >
                      {pendingId === item.id ? "创建中…" : "做成选题"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-expanded={originalOpen}
                      className="h-[27px] px-2 text-[11.5px]"
                      onClick={() =>
                        setOpenOriginalId(originalOpen ? null : item.id)
                      }
                    >
                      查看原文
                    </Button>
                  </div>
                  {originalOpen ? (
                    <p
                      role="status"
                      className="mt-2 rounded-[3px] border border-dashed border-border bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-muted-foreground"
                    >
                      演示新闻：未接入真实资讯源，暂无原文链接。
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          <span role="status">共 {list.length} 条平台政策与行业动态</span>
          <span>演示内容 · 非实时抓取 · {DEMO_HOT_SNAPSHOT_LABEL}</span>
        </div>
      </div>
    </div>
  );
}
