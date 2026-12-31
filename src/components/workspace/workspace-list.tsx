"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronDown, ImageIcon, Play, Plus, Search } from "lucide-react";
import { PlatformBadge } from "@/components/shared/platform-badge";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";
import { Sparkline } from "@/components/dashboard/sparkline";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPlatformConfig } from "@/lib/content/platforms";
import type { ProjectPlatformMetric } from "@/lib/dashboard/project-metrics";
import { getPlatformTheme } from "@/lib/shared/platform-theme";

export type WorkspaceProjectView = {
  id: string;
  title: string;
  excerpt: string;
  type: "video" | "image";
  mediaBadge: string;
  coverUrl?: string | null;
  platforms: string[];
  scheduleLabel: string;
  hasSchedule: boolean;
  autoPublish: boolean;
  status: "draft" | "pending" | "published";
  statusLabel: string;
  publishedAtMs: number | null;
  metrics: ProjectPlatformMetric[] | null;
  metricsUpdatedLabel: string | null;
};

type FilterKey = "all" | "draft" | "pending" | "published";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "全部" },
  { key: "draft", label: "草稿" },
  { key: "pending", label: "待发布" },
  { key: "published", label: "已发布" },
];

const STATUS_STYLES: Record<WorkspaceProjectView["status"], string> = {
  draft: "text-muted-foreground",
  pending: "text-[var(--color-warning)]",
  published: "text-[var(--color-success)]",
};

function formatCount(value: number): string {
  if (value >= 10000) {
    return `${(value / 10000).toFixed(1)}万`;
  }
  return value.toLocaleString("zh-CN");
}

function MediaThumb({ project }: { project: WorkspaceProjectView }) {
  return (
    <span className="relative inline-flex shrink-0">
      <ProjectThumbnail
        title={project.title}
        coverUrl={project.coverUrl}
        platform={project.platforms[0]}
        size="sm"
        className="h-[72px] w-32"
      />
      <span className="absolute right-1 bottom-1 inline-flex items-center gap-1 rounded-[2px] bg-black/72 px-1.5 py-0.5 text-[10.5px] leading-none font-semibold text-white">
        {project.type === "video" ? (
          <Play className="size-2.5 fill-current" aria-hidden="true" />
        ) : (
          <ImageIcon className="size-2.5" aria-hidden="true" />
        )}
        {project.mediaBadge}
      </span>
    </span>
  );
}

function DataPanel({ project }: { project: WorkspaceProjectView }) {
  if (!project.metrics || project.metrics.length === 0) {
    return (
      <div className="mt-3 border-t border-border pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-semibold">各平台数据</span>
          <span className="text-xs text-muted-foreground">数据回填中</span>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          已发布到 {project.platforms.length || 0} 个平台，数据回填后会显示每个平台的播放、互动和趋势。
        </p>
      </div>
    );
  }
  const total = project.metrics.reduce(
    (acc, item) => ({
      views: acc.views + item.views,
      likes: acc.likes + item.likes,
      favorites: acc.favorites + item.favorites,
      comments: acc.comments + item.comments,
    }),
    { views: 0, likes: 0, favorites: 0, comments: 0 },
  );
  return (
    <div className="mt-3 border-t border-border pt-3" data-testid="workspace-data-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold">
          各平台数据{project.metricsUpdatedLabel ? ` · 截至 ${project.metricsUpdatedLabel}` : ""}
        </span>
        <span className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>播放 <b className="text-foreground">{formatCount(total.views)}</b></span>
          <span>点赞 <b className="text-foreground">{formatCount(total.likes)}</b></span>
          <span>收藏 <b className="text-foreground">{formatCount(total.favorites)}</b></span>
          <span>评论 <b className="text-foreground">{formatCount(total.comments)}</b></span>
        </span>
      </div>
      <div className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        {project.metrics.map((metric) => {
          const platformName = getPlatformConfig(metric.platform)?.name ?? metric.platform;
          const unit = metric.platform === "wechat" ? "阅读" : "播放";
          return (
            <div key={metric.platform} className="min-w-0 border-l-2 border-border pl-3">
              <div className="flex items-center gap-1.5">
                <PlatformBadge platform={metric.platform} size="sm" />
              </div>
              <div className="mt-1.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[20px] leading-none font-extrabold tracking-[-0.02em] tabular-nums">
                    {formatCount(metric.views)}
                    <span className="ml-1 text-[11px] font-medium text-muted-foreground">{unit}</span>
                  </div>
                  <div className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                    赞 {formatCount(metric.likes)} · 藏 {formatCount(metric.favorites)} · 评{" "}
                    {formatCount(metric.comments)}
                  </div>
                </div>
                <Sparkline
                  values={metric.series}
                  label={`${platformName}播放趋势`}
                  color={getPlatformTheme(metric.platform).color}
                  className="h-7 w-20 shrink-0"
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex justify-end">
        <Link
          href={`/projects/${project.id}`}
          className="text-xs font-medium text-[var(--color-brand-ink)] hover:underline"
        >
          打开作品详情 →
        </Link>
      </div>
    </div>
  );
}

export function WorkspaceList({ projects }: { projects: WorkspaceProjectView[] }) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: projects.length,
      draft: projects.filter((project) => project.status === "draft").length,
      pending: projects.filter((project) => project.status === "pending").length,
      published: projects.filter((project) => project.status === "published").length,
    }),
    [projects],
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return projects.filter((project) => {
      if (filter !== "all" && project.status !== filter) return false;
      if (!query) return true;
      return `${project.title} ${project.excerpt}`.toLowerCase().includes(query);
    });
  }, [projects, filter, search]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border">
        <div role="tablist" aria-label="内容筛选" className="flex flex-wrap items-center gap-5">
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(item.key)}
                className={`relative -mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-[13.5px] font-medium transition-colors outline-none ${
                  active
                    ? "border-[var(--color-brand)] font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
                <em className="text-[11.5px] font-normal text-muted-foreground not-italic">
                  {counts[item.key]}
                </em>
              </button>
            );
          })}
        </div>
        <label className="relative mb-2 flex w-full items-center sm:w-56">
          <Search
            className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="搜索内容"
            placeholder="搜索标题或内容"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-8 pl-8 text-[13px]"
          />
        </label>
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-none border border-dashed border-border bg-card p-6">
          <div>
            <h3 className="text-base font-semibold">还没有内容项目</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              从一个想法或作品素材开始，生成各平台内容并安排发布。
            </p>
          </div>
          <Link href="/projects/new" className={buttonVariants({ size: "sm" })}>
            <Plus className="size-4" aria-hidden="true" />
            新建内容
          </Link>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-none border border-dashed border-border bg-card px-5 py-8 text-center">
          <h3 className="text-[15px] font-semibold">没有找到匹配的作品</h3>
          <p className="mt-1 text-[13px] text-muted-foreground">换个关键词或筛选条件再试试。</p>
        </div>
      ) : (
        <ul aria-label="内容项目列表" className="flex flex-col border-t border-border bg-card">
          {visible.map((project) => {
            const isPublished = project.status === "published";
            const expanded = isPublished && openId === project.id;
            return (
              <li key={project.id} className="min-w-0 border-b border-border">
                <article aria-label={project.title} className="min-w-0 px-3 py-4 sm:px-4">
                  <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
                    <MediaThumb project={project} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h3 className="min-w-0 text-[17px] leading-[1.3] font-bold tracking-[-0.015em] break-words">
                          <Link
                            href={`/projects/${project.id}`}
                            className="rounded-[3px] outline-none hover:underline"
                          >
                            {project.title}
                          </Link>
                        </h3>
                        <span className="rounded-[2px] border border-border px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                          {project.type === "video" ? "视频" : "图文"}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-[13px] leading-relaxed text-muted-foreground">
                        {project.excerpt}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-muted-foreground">
                        {project.platforms.length > 0 ? (
                          <span className="inline-flex items-center gap-1.5" aria-label="已有平台内容">
                            {project.platforms.map((platform) => (
                              <PlatformBadge key={platform} platform={platform} size="sm" showName={false} />
                            ))}
                            <span className="whitespace-nowrap">{project.platforms.length} 个平台</span>
                          </span>
                        ) : (
                          <span>未选择发布平台</span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                          {project.hasSchedule ? project.scheduleLabel : "未排期"}
                        </span>
                        {project.hasSchedule && project.autoPublish ? (
                          <span className="text-[var(--color-brand-ink)]">自动发布</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2 self-start">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap ${STATUS_STYLES[project.status]}`}
                      >
                        <span
                          aria-hidden="true"
                          className="size-[7px] rounded-full bg-current"
                        />
                        {project.statusLabel}
                      </span>
                      {isPublished ? (
                        <button
                          type="button"
                          aria-label={expanded ? "收起各平台数据" : "展开各平台数据"}
                          aria-expanded={expanded}
                          onClick={() => setOpenId(expanded ? null : project.id)}
                          className="inline-flex items-center gap-1 rounded-[3px] px-1.5 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-[var(--color-fill-2)] hover:text-foreground"
                        >
                          各平台数据
                          <ChevronDown
                            className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                            aria-hidden="true"
                          />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {expanded ? <DataPanel project={project} /> : null}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
