import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ReminderBar, type ReminderBarItem } from "@/components/publish/reminder-bar";
import { buttonVariants } from "@/components/ui/button";
import { WorkspaceList, type WorkspaceProjectView } from "@/components/workspace/workspace-list";
import { assetFileUrl, listAllAssetsByProject } from "@/lib/assets/service";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listVariants } from "@/lib/content/service";
import { listProjectPlatformMetrics } from "@/lib/dashboard/project-metrics";
import { listProjects } from "@/lib/projects/service";
import { runDueAutomation } from "@/lib/publish/automation";
import { listProjectReceipts } from "@/lib/publish/receipts";
import { listDueReminders } from "@/lib/publish/reminders";
import { listCalendarEntries } from "@/lib/publish/schedule";
import { receiptStatusLabel } from "@/lib/publish/types";
import { formatDateTime, formatExcerpt } from "@/lib/shared/format";
import { parseDateKey, toDateKey } from "@/lib/shared/time";

export const metadata: Metadata = {
  title: "内容 · 创作工作台",
};

function currentTimeMs(): number {
  return Date.now();
}

function formatShortSchedule(date: Date, now: number): string {
  const dayKey = toDateKey(date);
  const todayKey = toDateKey(new Date(now));
  const tomorrowKey = toDateKey(new Date(now + 24 * 60 * 60 * 1000));
  const time = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const { month, day } = parseDateKey(dayKey);
  if (dayKey === todayKey) return `今天 ${time}`;
  if (dayKey === tomorrowKey) return `明天 ${time}`;
  return `${month}月${day}日 ${time}`;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export default async function WorkspacePage({
  searchParams,
}: {
  searchParams?: Promise<{ cleanup?: string | string[] }>;
}) {
  await runDueAutomation().catch(() => undefined);
  const [projects, reminders, entries, assetsByProject, metricsByProject, query] =
    await Promise.all([
      listProjects(),
      listDueReminders(),
      listCalendarEntries(),
      listAllAssetsByProject(),
      listProjectPlatformMetrics(),
      searchParams ?? Promise.resolve({} as { cleanup?: string | string[] }),
    ]);
  const cleanupFailed = query.cleanup === "files_failed";
  const now = currentTimeMs();
  const nextScheduleByProject = new Map<
    string,
    { scheduledAt: Date; autoPublish: boolean }
  >();
  const scheduleExistence = new Set<string>();
  for (const entry of entries) {
    scheduleExistence.add(entry.projectId);
    if (entry.scheduledAt.getTime() >= now) {
      const existing = nextScheduleByProject.get(entry.projectId);
      if (!existing || entry.scheduledAt.getTime() < existing.scheduledAt.getTime()) {
        nextScheduleByProject.set(entry.projectId, {
          scheduledAt: entry.scheduledAt,
          autoPublish: entry.autoPublish,
        });
      }
    }
  }
  const [variantLists, receiptLists] = await Promise.all([
    Promise.all(projects.map((project) => listVariants(project.id).catch(() => []))),
    Promise.all(projects.map((project) => listProjectReceipts(project.id).catch(() => []))),
  ]);
  const platformsByProject = new Map(
    projects.map((project, index) => [
      project.id,
      Array.from(new Set(variantLists[index].map((variant) => variant.platform))),
    ]),
  );
  const publishedAtByProject = new Map<string, number>();
  receiptLists.forEach((receipts, index) => {
    const project = projects[index];
    let latest: number | null = null;
    for (const receipt of receipts) {
      if (receipt.status === "published" && receipt.publishedAt) {
        const time = receipt.publishedAt.getTime();
        if (latest === null || time > latest) latest = time;
      }
    }
    if (latest !== null && project) publishedAtByProject.set(project.id, latest);
  });

  const projectViews: WorkspaceProjectView[] = projects.map((project) => {
    const assets = assetsByProject.get(project.id) ?? [];
    const images = assets.filter((asset) => asset.mimeType.startsWith("image/"));
    const videos = assets.filter((asset) => asset.mimeType.startsWith("video/"));
    const platforms = platformsByProject.get(project.id) ?? [];
    const nextSchedule = nextScheduleByProject.get(project.id);
    const hasSchedule = scheduleExistence.has(project.id);
    const effectiveStatus: WorkspaceProjectView["status"] =
      project.status === "published" ? "published" : hasSchedule ? "pending" : "draft";
    const publishedAtMs = publishedAtByProject.get(project.id) ?? null;
    let statusLabel = "草稿";
    if (effectiveStatus === "published") {
      const diff = publishedAtMs !== null ? now - publishedAtMs : Number.POSITIVE_INFINITY;
      if (!Number.isFinite(diff) || diff < 24 * 60 * 60 * 1000) {
        statusLabel = "已发布 · 刚刚";
      } else {
        statusLabel = `已发布 · ${Math.max(1, Math.floor(diff / (24 * 60 * 60 * 1000)))} 天`;
      }
    } else if (effectiveStatus === "pending") {
      statusLabel = "待发布";
    }
    const firstVideo = videos[0];
    const isVideo = videos.length > 0;
    const mediaBadge = isVideo
      ? firstVideo?.durationSeconds != null
        ? formatDuration(firstVideo.durationSeconds)
        : "视频"
      : `${images.length} 张`;
    const scheduleLabel = nextSchedule
      ? `${formatShortSchedule(nextSchedule.scheduledAt, now)}`
      : hasSchedule
        ? "已排期"
        : "未排期";
    return {
      id: project.id,
      title: project.title,
      excerpt: formatExcerpt(project.body, 90),
      type: isVideo ? "video" : "image",
      mediaBadge,
      coverUrl: images[0] ? assetFileUrl(project.id, images[0].id) : undefined,
      platforms,
      scheduleLabel,
      hasSchedule,
      autoPublish: Boolean(nextSchedule?.autoPublish),
      status: effectiveStatus,
      statusLabel,
      publishedAtMs,
      metrics:
        effectiveStatus === "published"
          ? (metricsByProject[project.id] ?? null)
          : null,
      metricsUpdatedLabel: null,
    };
  });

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
  const pendingCount = projectViews.filter((project) => project.status === "pending").length;
  const draftCount = projectViews.filter((project) => project.status === "draft").length;
  const publishedCount = projectViews.filter((project) => project.status === "published").length;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          title="内容"
          description={`${projects.length} 个作品 · ${pendingCount} 个待发布 · ${draftCount} 个草稿 · ${publishedCount} 个已发布`}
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

        <WorkspaceList projects={projectViews} />
      </main>
    </div>
  );
}
