"use client";

import { useMemo, useState, useTransition } from "react";
import { Search, Star } from "lucide-react";
import { cn } from "cn";
import { createProjectAction } from "@/app/actions/projects";
import { Sparkline } from "@/components/dashboard/sparkline";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DemoPlatformMark } from "./demo-platform-mark";
import {
  DEFAULT_HOT_FAVORITES,
  DEMO_HOT_CATEGORIES,
  DEMO_HOT_PLATFORMS,
  DEMO_HOT_TAGS,
  type DemoHotAngle,
  type DemoHotCategoryId,
  type DemoHotItem,
  type DemoHotPlatformId,
} from "./demo-hot-data";
import {
  DEFAULT_HOT_FILTER_STATE,
  buildHotTopicBody,
  categoryLabel,
  demoPlatformOf,
  filterAndSortHotItems,
  formatHeat,
  hotAnglesOf,
  isMyTrack,
  trendTypeOf,
  type HotSort,
} from "./hot-logic";
import { HOT_FAVORITES_KEY, useStoredIds } from "./use-stored-ids";

const SORT_OPTIONS: { value: HotSort; label: string }[] = [
  { value: "hot", label: "综合热度" },
  { value: "rise", label: "上升最快" },
  { value: "new", label: "新上榜" },
];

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

function trendBadgeClass(item: DemoHotItem): string {
  const type = trendTypeOf(item);
  if (type === "up") return "text-[var(--color-success)]";
  if (type === "new") return "text-[var(--color-brand-ink)]";
  return "text-muted-foreground";
}

export function HotBoard({ items }: { items: DemoHotItem[] }) {
  const [platforms, setPlatforms] = useState<DemoHotPlatformId[]>([]);
  const [category, setCategory] = useState<DemoHotCategoryId | "all">("all");
  const [tags, setTags] = useState<string[]>([]);
  const [myTrack, setMyTrack] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<HotSort>("hot");
  const [openAngles, setOpenAngles] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const { ids: favorites, toggle: toggleFavorite } = useStoredIds(
    HOT_FAVORITES_KEY,
    DEFAULT_HOT_FAVORITES,
  );

  const list = useMemo(
    () =>
      filterAndSortHotItems(items, {
        platforms,
        category,
        tags,
        myTrack,
        q,
        sort,
      }),
    [items, platforms, category, tags, myTrack, q, sort],
  );

  const hasFilter =
    platforms.length > 0 ||
    category !== "all" ||
    tags.length > 0 ||
    myTrack ||
    q.trim().length > 0;

  const summaryBits: string[] = [];
  if (platforms.length > 0) {
    summaryBits.push(platforms.map((id) => demoPlatformOf(id).name).join("、"));
  }
  if (category !== "all") summaryBits.push(categoryLabel(category));
  if (tags.length > 0) summaryBits.push(tags.map((tag) => `#${tag}`).join(" "));
  if (myTrack) summaryBits.push("只看我的赛道");
  if (q.trim()) summaryBits.push(`搜索「${q.trim()}」`);

  const clearFilters = () => {
    setPlatforms([]);
    setCategory("all");
    setTags([]);
    setMyTrack(false);
    setQ("");
    setSort(DEFAULT_HOT_FILTER_STATE.sort);
    setOpenAngles(null);
  };

  const togglePlatform = (id: "all" | DemoHotPlatformId) => {
    if (id === "all") setPlatforms([]);
    else
      setPlatforms((current) =>
        current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
      );
    setOpenAngles(null);
  };

  const toggleTag = (tag: string) => {
    setTags((current) =>
      current.includes(tag) ? current.filter((value) => value !== tag) : [...current, tag],
    );
    setOpenAngles(null);
  };

  const changeSort = (next: HotSort) => {
    setSort(next);
    setOpenAngles(null);
  };

  const createTopic = (item: DemoHotItem, angle?: DemoHotAngle) => {
    const key = angle ? `${item.id}:${angle.title}` : item.id;
    if (pendingId) return;
    setActionError(null);
    setPendingId(key);
    const formData = new FormData();
    formData.set("title", item.title);
    formData.set("body", buildHotTopicBody(item, angle));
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

      <section
        aria-label="热榜筛选"
        className="border border-border bg-card px-3 py-2.5 sm:px-4"
      >
        <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5 border-b border-border py-1.5 sm:flex-nowrap">
          <span className="w-auto shrink-0 pt-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-muted-foreground sm:w-[34px]">
            平台
          </span>
          <div
            role="group"
            aria-label="热榜平台筛选"
            className="flex min-w-0 flex-1 flex-wrap gap-1.5"
          >
            <button
              type="button"
              aria-pressed={platforms.length === 0}
              className={chipClass(platforms.length === 0)}
              onClick={() => togglePlatform("all")}
            >
              全部平台
            </button>
            {DEMO_HOT_PLATFORMS.map((platform) => {
              const active = platforms.includes(platform.id);
              return (
                <button
                  key={platform.id}
                  type="button"
                  aria-pressed={active}
                  className={chipClass(active)}
                  onClick={() => togglePlatform(platform.id)}
                >
                  <DemoPlatformMark platform={platform.id} />
                  {platform.name}
                </button>
              );
            })}
          </div>
          <label className="ml-auto inline-flex shrink-0 items-center gap-1.5 pt-1 text-xs whitespace-nowrap text-muted-foreground">
            <Switch checked={myTrack} onCheckedChange={setMyTrack} label="只看我的赛道" />
            只看我的赛道
          </label>
        </div>

        <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5 border-b border-border py-1.5 sm:flex-nowrap">
          <span className="w-auto shrink-0 pt-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-muted-foreground sm:w-[34px]">
            赛道
          </span>
          <div
            role="group"
            aria-label="热榜赛道筛选"
            className="flex min-w-0 flex-1 flex-wrap gap-1.5"
          >
            {DEMO_HOT_CATEGORIES.map((option) => {
              const count =
                option.id === "all"
                  ? items.length
                  : items.filter((item) => item.categoryId === option.id).length;
              const active = category === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  className={chipClass(active)}
                  onClick={() => {
                    setCategory(option.id);
                    setOpenAngles(null);
                  }}
                >
                  {option.label}
                  <em className="text-[10.5px] font-normal not-italic opacity-65">{count}</em>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5 border-b border-border py-1.5 sm:flex-nowrap">
          <span className="w-auto shrink-0 pt-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-muted-foreground sm:w-[34px]">
            标签
          </span>
          <div
            role="group"
            aria-label="热榜标签筛选"
            className="flex min-w-0 flex-1 flex-wrap gap-1.5"
          >
            {DEMO_HOT_TAGS.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  className={chipClass(active)}
                  onClick={() => toggleTag(tag)}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span>
              共 <b className="font-semibold text-foreground">{list.length}</b> 条
            </span>
            {hasFilter ? (
              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span aria-hidden="true">·</span>
                <span>
                  已选：<b className="font-semibold text-foreground">{summaryBits.join(" · ")}</b>
                </span>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="font-semibold text-[var(--color-brand-ink)] underline underline-offset-2"
                >
                  清空筛选
                </button>
              </span>
            ) : null}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2.5">
            <label className="flex h-7 min-w-[168px] flex-1 items-center gap-1.5 rounded-[3px] border border-border bg-card px-2 text-muted-foreground sm:flex-none">
              <Search className="size-3.5 shrink-0" aria-hidden="true" />
              <input
                type="search"
                aria-label="搜赛道话题或标签"
                value={q}
                placeholder="搜赛道话题或标签"
                onChange={(event) => {
                  setQ(event.target.value);
                  setOpenAngles(null);
                }}
                className="h-full w-full min-w-0 bg-transparent text-xs text-foreground outline-none placeholder:text-[var(--color-placeholder)]"
              />
            </label>
            <div
              role="group"
              aria-label="热榜排序"
              className="flex rounded-[4px] border border-border bg-[var(--color-surface-muted)] p-0.5"
            >
              {SORT_OPTIONS.map((option) => {
                const active = sort === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => changeSort(option.value)}
                    className={cn(
                      "h-6 rounded-[3px] px-2 text-[11.5px] transition-colors",
                      active
                        ? "bg-white font-semibold text-foreground shadow-[0_1px_1px_rgba(0,0,0,0.07)]"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="border border-border bg-card">
        {list.length === 0 ? (
          <div className="px-5 py-9 text-center text-[13px] text-muted-foreground">
            <b className="mb-1.5 block text-[15px] text-foreground">没有匹配的热点</b>
            减少标签或放宽筛选条件再试试。
            <div className="mt-3">
              <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                清空筛选
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {list.map((item) => {
              const expanded = openAngles === item.id;
              const favorited = favorites.includes(item.id);
              const angles = hotAnglesOf(item.categoryId);
              return (
                <article
                  key={item.id}
                  data-testid="hot-item"
                  data-platforms={item.platforms.join(",")}
                  className="grid grid-cols-[26px_minmax(0,1fr)] gap-x-2.5 gap-y-3 px-3 py-4 transition-colors hover:bg-white sm:grid-cols-[32px_minmax(0,1fr)_228px] sm:gap-x-3.5 sm:px-4"
                >
                  <div
                    className={cn(
                      "self-start pt-0.5 text-center text-[20px] leading-tight font-bold whitespace-nowrap tabular-nums",
                      item.rank <= 3
                        ? "text-[var(--color-brand)]"
                        : "text-[var(--color-ink-tertiary)]",
                    )}
                  >
                    {item.rank}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <h3 className="text-[16px] leading-snug font-semibold tracking-[-0.01em]">
                        {item.title}
                      </h3>
                      <span
                        className={cn(
                          "text-[11px] font-semibold whitespace-nowrap",
                          trendBadgeClass(item),
                        )}
                      >
                        {item.changeLabel}
                      </span>
                      {isMyTrack(item) ? (
                        <span className="rounded-[3px] border border-[color-mix(in_oklab,var(--color-brand)_25%,transparent)] bg-[var(--color-brand-soft)] px-1.5 py-px text-[10.5px] font-semibold whitespace-nowrap text-[var(--color-brand-ink)]">
                          匹配赛道
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 mb-1.5 max-w-[780px] text-[12.5px] leading-relaxed text-muted-foreground">
                      {item.summary}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => {
                          setCategory(item.categoryId);
                          setOpenAngles(null);
                        }}
                        className="rounded-[3px] border border-border bg-[var(--color-canvas)] px-1.5 py-0.5 text-[11px] font-semibold text-foreground hover:border-[var(--color-separator-strong)]"
                      >
                        {categoryLabel(item.categoryId)}
                      </button>
                      {item.platforms.map((platformId) => (
                        <span
                          key={platformId}
                          className="inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <DemoPlatformMark platform={platformId} />
                          {demoPlatformOf(platformId).name}
                        </span>
                      ))}
                      {item.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="rounded-sm px-0.5 py-px text-[11.5px] text-muted-foreground transition-colors hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand-ink)]"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="col-start-2 flex flex-wrap items-center justify-between gap-2 sm:col-start-auto sm:flex-col sm:items-end sm:justify-start sm:gap-2.5">
                    <div className="flex items-center gap-2">
                      <Sparkline
                        values={item.spark}
                        label={`${item.title} 热度趋势`}
                        color="var(--color-brand)"
                        className="h-6 w-[68px]"
                      />
                      <div className="text-right">
                        <div className="text-[14px] font-bold tabular-nums">
                          {formatHeat(item.heat)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">热度 · 24h</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        aria-pressed={favorited}
                        aria-label={
                          favorited ? `取消收藏 ${item.title}` : `收藏 ${item.title}`
                        }
                        onClick={() => toggleFavorite(item.id)}
                        className={cn(
                          "inline-flex h-[27px] items-center gap-1 rounded-[3px] border px-2 text-[11.5px] transition-colors",
                          favorited
                            ? "border-[var(--color-brand)] text-[var(--color-brand-ink)]"
                            : "border-border text-muted-foreground hover:border-[var(--color-ink)] hover:text-foreground",
                        )}
                      >
                        <Star
                          className={cn("size-3.5", favorited && "fill-current")}
                          aria-hidden="true"
                        />
                        {favorited ? "已收藏" : "收藏"}
                      </button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        aria-expanded={expanded}
                        className="h-[27px] px-2 text-[11.5px]"
                        onClick={() => setOpenAngles(expanded ? null : item.id)}
                      >
                        {expanded ? "收起角度" : "选题角度"}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        disabled={pendingId === item.id}
                        onClick={() => createTopic(item)}
                        className="h-[27px] border-transparent bg-[var(--color-brand)] px-2 text-[11.5px] text-white hover:bg-[var(--color-brand-ink)]"
                      >
                        {pendingId === item.id ? "创建中…" : "做成选题"}
                      </Button>
                    </div>
                  </div>

                  {expanded ? (
                    <div
                      data-testid="hot-angles"
                      className="col-span-full mt-0.5 grid gap-x-4 gap-y-2.5 rounded-[4px] border border-dashed border-[var(--color-separator-strong)] bg-[var(--color-surface)] px-3 py-2.5 sm:grid-cols-2"
                    >
                      {angles.map((angle) => {
                        const angleKey = `${item.id}:${angle.title}`;
                        return (
                          <div key={angle.title} className="flex flex-col gap-1">
                            <b className="text-xs font-semibold">{angle.title}</b>
                            <span className="text-[11.5px] leading-relaxed text-muted-foreground">
                              {angle.desc}
                            </span>
                            <button
                              type="button"
                              disabled={pendingId === angleKey}
                              onClick={() => createTopic(item, angle)}
                              className="mt-0.5 self-start text-[11.5px] font-semibold text-[var(--color-brand-ink)] hover:underline disabled:opacity-60"
                            >
                              {pendingId === angleKey
                                ? "创建中…"
                                : `用这个角度做成选题 →`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          <span role="status">
            显示 {list.length} / {items.length} 条热点
          </span>
          <span>演示数据 · 模拟快照 · 非实时抓取</span>
        </div>
      </div>
    </div>
  );
}
