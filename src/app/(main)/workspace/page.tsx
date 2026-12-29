import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Clock, FilePlus2, Layers, Plus, Send } from "lucide-react";
import { MarkPublishedForm } from "@/components/publish/mark-published-form";
import { ProjectStatusForm } from "@/components/publish/project-status-form";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { PUBLISH_TABS } from "@/components/layout/nav";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listProjects } from "@/lib/projects/service";
import { listDueReminders } from "@/lib/publish/reminders";
import { projectStatusLabel, receiptStatusLabel } from "@/lib/publish/types";
import { formatDateTime, formatExcerpt } from "@/lib/shared/format";

export const metadata: Metadata = {
  title: "发布 · 创作工作台",
};

function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
}) {
  return (
    <article className="flex min-w-0 items-start gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-xl leading-none font-bold tracking-tight tabular-nums">
          {value}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
      </div>
    </article>
  );
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams?: Promise<{ cleanup?: string | string[] }>;
}) {
  const [projects, reminders, query] = await Promise.all([
    listProjects(),
    listDueReminders(),
    searchParams ?? Promise.resolve({} as { cleanup?: string | string[] }),
  ]);
  const cleanupFailed = query.cleanup === "files_failed";
  const draftCount = projects.filter((project) => project.status === "draft").length;
  const pendingCount = projects.filter((project) => project.status === "pending").length;
  const publishedCount = projects.filter((project) => project.status === "published").length;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="发布"
          title="发布"
          description="从一份母稿到多平台版本与发布排期，在这里统一管理内容项目和发布日历。"
          actions={
            <Link href="/projects/new" className={buttonVariants({ size: "sm" })}>
              <Plus className="size-4" aria-hidden="true" />
              新建内容项目
            </Link>
          }
        />

        <SectionTabs items={PUBLISH_TABS} ariaLabel="发布导航" />

        {cleanupFailed ? (
          <p
            role="alert"
            data-testid="project-cleanup-warning"
            className="rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)] px-4 py-3 text-sm leading-relaxed text-destructive"
          >
            项目已删除，但素材文件清理失败，请手动检查 data/uploads 目录。
          </p>
        ) : null}

        <section aria-label="发布概览" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="全部项目"
            value={`${projects.length} 个`}
            hint="包含草稿、待发布与已发布"
            icon={<Layers className="size-4" aria-hidden="true" />}
          />
          <StatCard
            label="草稿"
            value={`${draftCount} 个`}
            hint="等待适配平台版本与排期"
            icon={<FilePlus2 className="size-4" aria-hidden="true" />}
          />
          <StatCard
            label="待发布 / 已发布"
            value={`${pendingCount} / ${publishedCount}`}
            hint="按项目状态汇总"
            icon={<Send className="size-4" aria-hidden="true" />}
          />
          <StatCard
            label="待处理提醒"
            value={`${reminders.length} 条`}
            hint="已逾期或 24 小时内到期"
            icon={<Clock className="size-4" aria-hidden="true" />}
          />
        </section>

        {reminders.length > 0 ? (
          <section aria-label="发布提醒" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">发布提醒</h2>
              <Link
                href="/calendar"
                className="text-sm text-[var(--color-brand-ink)] hover:underline"
              >
                查看发布日历
              </Link>
            </div>
            <ul className="flex flex-col gap-3">
              {reminders.map((reminder) => {
                const platformName =
                  getPlatformConfig(reminder.platform)?.name ?? reminder.platform;
                const isOverdue = reminder.reminderKind === "overdue";
                return (
                  <li
                    key={reminder.id}
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-[22px] border p-4 shadow-[var(--shadow-card)] ${
                      isOverdue
                        ? "border-[color-mix(in_oklab,var(--color-danger)_28%,transparent)] bg-[var(--color-danger-soft)]/45"
                        : "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)]/45"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            isOverdue
                              ? "border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)] bg-card text-[var(--color-danger)]"
                              : "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-card text-[var(--color-warning)]"
                          }`}
                        >
                          {isOverdue ? "已逾期" : "24 小时内"}
                        </span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {platformName}
                        </span>
                      </div>
                      <Link
                        href={`/projects/${reminder.projectId}`}
                        className="mt-2 block break-words text-sm font-medium outline-none hover:underline"
                      >
                        {reminder.projectTitle}
                      </Link>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        计划时间：{formatDateTime(reminder.scheduledAt)} · 回执：
                        {receiptStatusLabel(reminder.receiptStatus)}
                      </p>
                    </div>
                    <MarkPublishedForm
                      projectId={reminder.projectId}
                      platform={reminder.platform}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section aria-label="内容项目" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight">内容项目</h2>
              <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                {projects.length} 个
              </span>
            </div>
            <Link
              href="/calendar"
              className="text-sm text-[var(--color-brand-ink)] hover:underline"
            >
              去发布日历安排排期 →
            </Link>
          </div>

          {projects.length === 0 ? (
            <Card className="border-border/70 bg-card/95">
              <CardHeader>
                <CardTitle className="text-lg">还没有内容项目</CardTitle>
                <CardDescription>
                  新建一个内容项目，把母稿标题和正文或口播稿存进来。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link
                  href="/projects/new"
                  className={buttonVariants({ variant: "outline" })}
                >
                  创建第一个内容项目
                </Link>
              </CardContent>
            </Card>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {projects.map((project) => (
                <li key={project.id} className="min-w-0">
                  <Card
                    role="article"
                    aria-label={project.title}
                    className="h-full border-border/70 bg-card/95 transition-shadow hover:shadow-[var(--shadow-card-hover)]"
                  >
                    <CardHeader className="gap-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <CardTitle className="text-lg">
                          <h3>
                            <Link
                              href={`/projects/${project.id}`}
                              className="rounded-lg outline-none hover:underline"
                            >
                              {project.title}
                            </Link>
                          </h3>
                        </CardTitle>
                        <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {projectStatusLabel(project.status)}
                        </span>
                      </div>
                      <CardDescription className="text-[13px]">
                        状态：{projectStatusLabel(project.status)} · 保存于{" "}
                        {formatDateTime(project.updatedAt)}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      <p className="line-clamp-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                        {formatExcerpt(project.body)}
                      </p>
                      <div className="mt-auto border-t border-border/60 pt-4">
                        <ProjectStatusForm projectId={project.id} status={project.status} />
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
