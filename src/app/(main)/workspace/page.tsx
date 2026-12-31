import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ProjectStatusPill } from "@/components/publish/project-status-pill";
import { ReminderBar, type ReminderBarItem } from "@/components/publish/reminder-bar";
import { PlatformDot } from "@/components/shared/platform-badge";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";
import { assetFileUrl, listProjectCoverAssets } from "@/lib/assets/service";
import { listVariants } from "@/lib/content/service";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listProjects } from "@/lib/projects/service";
import { listDueReminders } from "@/lib/publish/reminders";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { receiptStatusLabel } from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";
import { parseDateKey, toDateKey } from "@/lib/shared/time";

export const metadata: Metadata = {
  title: "内容 · 创作工作台",
};

function currentTimeMs(): number {
  return Date.now();
}

function startOfWeekDateKey(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offset = weekday === 0 ? 6 : weekday - 1;
  const start = new Date(Date.UTC(year, month - 1, day - offset));
  return `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}-${String(start.getUTCDate()).padStart(2, "0")}`;
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams?: Promise<{ cleanup?: string | string[] }>;
}) {
  const [projects, reminders, entries, covers, query] = await Promise.all([
    listProjects(),
    listDueReminders(),
    listCalendarEntries(),
    listProjectCoverAssets(),
    searchParams ?? Promise.resolve({} as { cleanup?: string | string[] }),
  ]);
  const cleanupFailed = query.cleanup === "files_failed";
  const now = currentTimeMs();
  const todayKey = toDateKey(new Date(now));
  const weekStartKey = startOfWeekDateKey(todayKey);
  const nextScheduleByProject = new Map<string, Date>();
  let publishedThisWeek = 0;
  for (const entry of entries) {
    if (entry.scheduledAt.getTime() >= now) {
      const existing = nextScheduleByProject.get(entry.projectId);
      if (!existing || entry.scheduledAt.getTime() < existing.getTime()) {
        nextScheduleByProject.set(entry.projectId, entry.scheduledAt);
      }
    }
    const entryKey = toDateKey(entry.scheduledAt);
    if (
      (entry.receiptStatus === "published" || entry.receiptStatus === "partial") &&
      entryKey >= weekStartKey &&
      entryKey <= todayKey
    ) {
      publishedThisWeek += 1;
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
  const currentProject = projects[0] ?? null;
  const currentPlatforms = currentProject
    ? platformsByProject.get(currentProject.id) ?? []
    : [];
  const currentCover = currentProject ? covers.get(currentProject.id) : undefined;
  const currentNextSchedule = currentProject
    ? nextScheduleByProject.get(currentProject.id)
    : undefined;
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
  const keyStats = [
    { label: "本周发布", value: publishedThisWeek, testId: "current-project-week-count" },
    { label: "待发布", value: pendingCount, testId: "current-project-pending-count" },
    { label: "待处理提醒", value: reminders.length, testId: "current-project-reminder-count" },
  ];

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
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
            className="rounded-none border border-destructive/30 bg-[var(--color-danger-soft)] px-4 py-3 text-sm leading-relaxed text-destructive"
          >
            项目已删除，但素材文件清理失败，请手动检查 data/uploads 目录。
          </p>
        ) : null}

        <ReminderBar reminders={reminderItems} />

        {currentProject ? (
          <section
            aria-label="当前项目"
            data-testid="current-project-card"
            className="flex flex-col gap-5 rounded-none border border-border bg-card p-5 lg:flex-row lg:items-center lg:justify-between lg:p-6"
          >
            <div className="flex min-w-0 flex-1 items-start gap-4 sm:gap-5">
              <ProjectThumbnail
                title={currentProject.title}
                coverUrl={
                  currentCover
                    ? assetFileUrl(currentProject.id, currentCover.id)
                    : undefined
                }
                platform={currentPlatforms[0]}
                size="lg"
              />
              <div className="flex min-w-0 flex-col gap-2">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">当前项目</p>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 text-[21px] leading-[1.25] font-extrabold tracking-[-0.02em] break-words">
                    <Link
                      href={`/projects/${currentProject.id}`}
                      className="rounded-[4px] outline-none hover:underline"
                    >
                      {currentProject.title}
                    </Link>
                  </h2>
                  <ProjectStatusPill
                    projectId={currentProject.id}
                    status={currentProject.status}
                    testId={`project-status-pill-${currentProject.id}`}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    {currentPlatforms.length > 0 ? (
                      <>
                        {currentPlatforms.map((platform) => (
                          <PlatformDot key={platform} platform={platform} size="sm" />
                        ))}
                        <span className="ml-1">
                          {currentPlatforms
                            .map((platform) => getPlatformConfig(platform)?.name ?? platform)
                            .join(" / ")}
                        </span>
                      </>
                    ) : (
                      <span>尚未生成平台版本</span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="size-3.5" aria-hidden="true" />
                    {currentNextSchedule
                      ? `下次排期 ${formatDateTime(currentNextSchedule)}`
                      : "暂未排期"}
                  </span>
                </div>
              </div>
            </div>
            <dl className="grid shrink-0 grid-cols-3 divide-x divide-border border-t border-border pt-4 lg:min-w-[320px] lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              {keyStats.map((stat) => (
                <div
                  key={stat.label}
                  className="flex min-w-0 flex-col justify-center gap-1.5 px-3 text-center sm:px-4"
                >
                  <dd
                    data-testid={stat.testId}
                    className="order-1 text-[28px] leading-none font-extrabold tracking-[-0.03em] tabular-nums sm:text-[32px]"
                  >
                    {stat.value}
                  </dd>
                  <dt className="order-2 text-xs font-medium text-muted-foreground sm:text-[13px]">
                    {stat.label}
                  </dt>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        <section aria-label="内容项目" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold tracking-[-0.01em]">全部内容</h2>
            <Link
              href="/calendar"
              className="text-[13px] font-medium text-[var(--color-brand-ink)] hover:underline"
            >
              查看日历 →
            </Link>
          </div>

          {projects.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-none border border-dashed border-border bg-card p-6">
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
            <ul aria-label="内容项目列表" className="flex flex-col border border-border bg-card">
              {projects.map((project) => {
                const platforms = platformsByProject.get(project.id) ?? [];
                const nextSchedule = nextScheduleByProject.get(project.id);
                const cover = covers.get(project.id);
                return (
                  <li key={project.id} className="min-w-0 border-b border-border last:border-b-0">
                    <article
                      aria-label={project.title}
                      className="group flex min-w-0 items-center gap-3.5 px-3 py-3 transition-colors hover:bg-[var(--color-surface)] sm:gap-4 sm:px-4"
                    >
                      <ProjectThumbnail
                        title={project.title}
                        coverUrl={cover ? assetFileUrl(project.id, cover.id) : undefined}
                        platform={platforms[0]}
                        size="sm"
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <h3 className="min-w-0 truncate text-[16px] leading-6 font-bold tracking-[-0.01em]">
                          <Link
                            href={`/projects/${project.id}`}
                            className="rounded-[4px] outline-none hover:underline"
                          >
                            {project.title}
                          </Link>
                        </h3>
                        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:text-[13px]">
                          <span
                            className="inline-flex items-center gap-1.5"
                            aria-label="已有平台版本"
                          >
                            {platforms.length > 0 ? (
                              <>
                                {platforms.map((platform) => (
                                  <PlatformDot key={platform} platform={platform} size="sm" />
                                ))}
                                <span className="truncate">
                                  {platforms
                                    .map(
                                      (platform) =>
                                        getPlatformConfig(platform)?.name ?? platform,
                                    )
                                    .join(" / ")}
                                </span>
                              </>
                            ) : (
                              <span>尚未生成平台版本</span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                            {nextSchedule
                              ? `下次排期 ${formatDateTime(nextSchedule)}`
                              : "未排期"}
                          </span>
                        </div>
                      </div>
                      <ProjectStatusPill
                        projectId={project.id}
                        status={project.status}
                        testId={`project-status-pill-${project.id}`}
                      />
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
