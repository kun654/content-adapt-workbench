import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { PlatformIcon } from "@/components/publish/platform-icon";
import { ProjectStatusPill } from "@/components/publish/project-status-pill";
import { ReminderBar, type ReminderBarItem } from "@/components/publish/reminder-bar";
import { listVariants } from "@/lib/content/service";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listProjects } from "@/lib/projects/service";
import { listDueReminders } from "@/lib/publish/reminders";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { receiptStatusLabel } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";

export const metadata: Metadata = {
  title: "内容 · 创作工作台",
};

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams?: Promise<{ cleanup?: string | string[] }>;
}) {
  const [projects, reminders, entries, query] = await Promise.all([
    listProjects(),
    listDueReminders(),
    listCalendarEntries(),
    searchParams ?? Promise.resolve({} as { cleanup?: string | string[] }),
  ]);
  const cleanupFailed = query.cleanup === "files_failed";
  const now = Date.now();
  const nextScheduleByProject = new Map<string, Date>();
  for (const entry of entries) {
    if (entry.scheduledAt.getTime() < now) continue;
    const existing = nextScheduleByProject.get(entry.projectId);
    if (!existing || entry.scheduledAt.getTime() < existing.getTime()) {
      nextScheduleByProject.set(entry.projectId, entry.scheduledAt);
    }
  }
  const variantLists = await Promise.all(
    projects.map((project) => listVariants(project.id).catch(() => [])),
  );
  const platformsByProject = new Map(
    projects.map((project, index) => [
      project.id,
      Array.from(new Set(variantLists[index].map((variant) => variant.platform))),
    ]),
  );
  const pendingCount = projects.filter((project) => project.status === "pending").length;
  const reminderItems: ReminderBarItem[] = reminders.map((reminder) => ({
    id: reminder.id,
    projectId: reminder.projectId,
    projectTitle: reminder.projectTitle,
    platform: reminder.platform,
    platformName: getPlatformConfig(reminder.platform)?.name ?? reminder.platform,
    reminderKind: reminder.reminderKind,
    scheduledLabel: formatDateTime(reminder.scheduledAt),
    receiptLabel: receiptStatusLabel(reminder.receiptStatus),
  }));

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          title="内容"
          description={`${projects.length} 个项目 · ${pendingCount} 个待发布 · ${reminders.length} 条提醒`}
          actions={
            <Link
              href="/projects/new"
              className={buttonVariants({ size: "sm", className: "gap-1.5 lg:hidden" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              新建内容
            </Link>
          }
        />

        {cleanupFailed ? (
          <p
            role="alert"
            data-testid="project-cleanup-warning"
            className="rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)] px-4 py-3 text-sm leading-relaxed text-destructive"
          >
            项目已删除，但素材文件清理失败，请手动检查 data/uploads 目录。
          </p>
        ) : null}

        <ReminderBar reminders={reminderItems} />

        <section aria-label="内容项目" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold tracking-tight">内容项目</h2>
            <Link
              href="/calendar"
              className="text-[13px] font-medium text-[var(--color-brand-ink)] hover:underline"
            >
              查看日历 →
            </Link>
          </div>

          {projects.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-[22px] border border-dashed border-border/80 bg-card/80 p-6">
              <div>
                <h3 className="text-base font-semibold">还没有内容项目</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  从一个想法或主稿开始，生成各平台版本并安排发布。
                </p>
              </div>
              <Link href="/projects/new" className={buttonVariants({ size: "sm" })}>
                <Plus className="size-4" aria-hidden="true" />
                新建内容
              </Link>
            </div>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {projects.map((project) => {
                const platforms = platformsByProject.get(project.id) ?? [];
                const nextSchedule = nextScheduleByProject.get(project.id);
                return (
                  <li key={project.id} className="min-w-0">
                    <article
                      aria-label={project.title}
                      className="flex h-full flex-col gap-3 rounded-[20px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 text-base leading-6 font-semibold tracking-tight">
                          <Link
                            href={`/projects/${project.id}`}
                            className="rounded-lg outline-none hover:underline"
                          >
                            {project.title}
                          </Link>
                        </h3>
                        <ProjectStatusPill
                          projectId={project.id}
                          status={project.status}
                          testId={`project-status-pill-${project.id}`}
                        />
                      </div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-1.5" aria-label="已有平台版本">
                          {platforms.length > 0 ? (
                            platforms.map((platform) => (
                              <PlatformIcon key={platform} platform={platform} />
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">尚未生成平台版本</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarClock className="size-3.5" aria-hidden="true" />
                            {nextSchedule
                              ? `下次排期 ${formatDateTime(nextSchedule)}`
                              : "未排期"}
                          </span>
                          <span>更新于 {formatDateTime(project.updatedAt)}</span>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
