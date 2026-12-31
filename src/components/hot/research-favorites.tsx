"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { createProjectAction } from "@/app/actions/projects";
import { Button, buttonVariants } from "@/components/ui/button";
import { DemoPlatformMark } from "./demo-platform-mark";
import {
  DEFAULT_HOT_FAVORITES,
  DEMO_HOT_ITEMS,
  type DemoHotItem,
} from "./demo-hot-data";
import {
  buildHotTopicBody,
  categoryLabel,
  demoPlatformOf,
  formatHeat,
} from "./hot-logic";
import { HOT_FAVORITES_KEY, useStoredIds } from "./use-stored-ids";

export function ResearchFavorites() {
  const { ids, toggle } = useStoredIds(HOT_FAVORITES_KEY, DEFAULT_HOT_FAVORITES);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const favoriteItems = useMemo(
    () => DEMO_HOT_ITEMS.filter((item) => ids.includes(item.id)),
    [ids],
  );

  const createTopic = (item: DemoHotItem) => {
    if (pendingId) return;
    setActionError(null);
    setPendingId(item.id);
    const formData = new FormData();
    formData.set("title", item.title);
    formData.set("body", buildHotTopicBody(item));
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
    <section aria-label="收藏的话题" data-testid="research-favorites" className="flex flex-col gap-3">
      {actionError ? (
        <p
          role="alert"
          className="border border-destructive/30 border-l-[3px] border-l-destructive bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-sm text-destructive"
        >
          {actionError}
        </p>
      ) : null}
      {favoriteItems.length === 0 ? (
        <div
          data-testid="research-favorites-empty"
          className="border border-border bg-card px-5 py-9 text-center text-[13px] text-muted-foreground"
        >
          <b className="mb-1.5 block text-[15px] text-foreground">还没有收藏的话题</b>
          在热榜里点「收藏」，就会出现在这里。
          <div className="mt-3">
            <Link href="/hot" className={buttonVariants({ variant: "outline", size: "sm" })}>
              去热榜看看
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="text-[12.5px] text-muted-foreground">
            已收藏 {favoriteItems.length} 个话题，挑一个做成内容，剩下的可以继续观察。
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {favoriteItems.map((item) => (
              <article
                key={item.id}
                data-testid="research-favorite-card"
                className="min-w-0 border border-border bg-card p-4"
              >
                <h3 className="mb-1.5 text-[15px] leading-snug font-semibold tracking-[-0.01em] break-words">
                  {item.title}
                </h3>
                <p className="mb-3 text-[12.5px] leading-relaxed text-muted-foreground">
                  {item.summary}
                </p>
                <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-[3px] border border-border bg-[var(--color-canvas)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground">
                    {categoryLabel(item.categoryId)}
                  </span>
                  {item.tags.map((tag) => (
                    <span key={tag} className="text-[11.5px]">
                      #{tag}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {item.platforms.map((platformId) => (
                      <span
                        key={platformId}
                        className="inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <DemoPlatformMark platform={platformId} />
                        {demoPlatformOf(platformId).name}
                      </span>
                    ))}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatHeat(item.heat)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.changeLabel}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed="true"
                      aria-label={`取消收藏 ${item.title}`}
                      onClick={() => toggle(item.id)}
                      className="inline-flex h-[27px] items-center gap-1 rounded-[3px] border border-[var(--color-brand)] px-2 text-[11.5px] text-[var(--color-brand-ink)]"
                    >
                      <Star className="size-3.5 fill-current" aria-hidden="true" />
                      已收藏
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
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
