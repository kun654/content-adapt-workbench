import type { Metadata } from "next";
import Link from "next/link";
import { MarkPublishedForm } from "@/components/publish/mark-published-form";
import { ProjectStatusForm } from "@/components/publish/project-status-form";
import { SiteHeader } from "@/components/ui/site-header";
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
  title: "工作台 · 创作工作台",
};

export default async function WorkspacePage() {
  const [projects, reminders] = await Promise.all([listProjects(), listDueReminders()]);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <SiteHeader active="workspace" />

      <main className="motion-rise-in mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-[-0.02em] sm:text-[32px] sm:leading-[38px]">
            我的内容项目
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            粘贴一份母稿，后续可适配到小红书、公众号、抖音、视频号。
          </p>
        </div>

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
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-[20px] border p-4 shadow-[var(--shadow-card)] ${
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
                        className="mt-2 block break-words text-sm font-medium outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/25"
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

        {projects.length === 0 ? (
          <Card className="border-border/70 bg-card/90">
            <CardHeader>
              <CardTitle className="text-lg">还没有内容项目</CardTitle>
              <CardDescription>新建一个内容项目，把母稿标题和正文或口播稿存进来。</CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/projects/new" className={buttonVariants({ variant: "outline" })}>
                创建第一个内容项目
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-4">
            {projects.map((project) => (
              <li key={project.id}>
                <Card
                  role="article"
                  aria-label={project.title}
                  className="border-border/70 bg-card/90"
                >
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <CardTitle className="text-lg">
                        <h2>
                          <Link
                            href={`/projects/${project.id}`}
                            className="rounded-lg outline-none hover:underline focus-visible:ring-4 focus-visible:ring-ring/25"
                          >
                            {project.title}
                          </Link>
                        </h2>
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
                    <div className="border-t border-border/60 pt-4">
                      <ProjectStatusForm projectId={project.id} status={project.status} />
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
