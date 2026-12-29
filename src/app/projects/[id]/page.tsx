import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { forgetMemoryEntryAction } from "@/app/actions/memory";
import { AgentSidebar } from "@/components/agent/agent-sidebar";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { AddScheduleForm } from "@/components/publish/add-schedule-form";
import { ProjectStatusForm } from "@/components/publish/project-status-form";
import { PublishAssistSection } from "@/components/publish/publish-assist-section";
import { ReceiptForm } from "@/components/publish/receipt-form";
import { ScheduleEntryList } from "@/components/publish/schedule-entry-list";
import { ProjectReviewSection } from "@/components/review/project-review-section";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listAssets } from "@/lib/assets/service";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listVariants } from "@/lib/content/service";
import { listRecentAutoMemoriesForProject } from "@/lib/memory/entries";
import { formatMemoryKindLabel } from "@/lib/memory/labels";
import { getProject } from "@/lib/projects/service";
import { getProjectReview } from "@/lib/review";
import { projectIdSchema } from "@/lib/projects/validation";
import { buildPublishAssistView, getPublishChecklist } from "@/lib/publish/assist";
import { getPublishPlatformConfig } from "@/lib/publish/platform-config";
import { listProjectReceipts } from "@/lib/publish/receipts";
import { listProjectCalendarEntries } from "@/lib/publish/schedule";
import {
  projectStatusLabel,
  receiptSourceLabel,
  receiptStatusLabel,
  type ReceiptStatus,
} from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";
import { toDateTimeLocalValue } from "@/lib/shared/time";
import { getWorkbenchAiAvailability } from "@/lib/workbench-ai/availability";

export const metadata: Metadata = {
  title: "内容项目 · 创作工作台",
};

export const dynamic = "force-dynamic";

function receiptBadgeClass(status: ReceiptStatus): string {
  if (status === "published") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "partial") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-[var(--color-surface-muted)]/70 text-muted-foreground";
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) {
    notFound();
  }

  const project = await getProject(id);
  if (!project) {
    notFound();
  }

  const [
    scheduleEntries,
    receipts,
    variants,
    assetRows,
    recentAutoMemories,
    aiAvailability,
    review,
  ] = await Promise.all([
    listProjectCalendarEntries(id),
    listProjectReceipts(id),
    listVariants(id),
    listAssets(id),
    listRecentAutoMemoriesForProject(id, { limit: 5 }),
    getWorkbenchAiAvailability(),
    getProjectReview(id),
  ]);
  const assistViews = (
    await Promise.all(
      variants.map(async (variant) => {
        const config = getPublishPlatformConfig(variant.platform);
        if (!config) {
          return null;
        }
        const checkedKeys = await getPublishChecklist(id, variant.platform);
        return buildPublishAssistView(config, variant, assetRows, checkedKeys);
      }),
    )
  ).filter((view): view is NonNullable<typeof view> => view !== null);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href="/workspace"
          className="w-fit rounded-full border border-border/70 bg-card/70 px-3 py-1.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
        >
          ← 返回工作台
        </Link>

        <div className="flex min-w-0 flex-col gap-5 xl:flex-row xl:items-start xl:gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <Card className="border-border/70 bg-card/95">
          <CardHeader className="gap-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <CardTitle className="text-2xl font-bold tracking-[-0.02em] sm:text-[28px] sm:leading-[34px]">
                <h1>{project.title}</h1>
              </CardTitle>
              <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-3 py-1 text-xs font-medium text-muted-foreground">
                {projectStatusLabel(project.status)}
              </span>
            </div>
            <CardDescription className="text-[13px]">
              状态：{projectStatusLabel(project.status)} · 保存于{" "}
              {formatDateTime(project.updatedAt)} · 创建于 {formatDateTime(project.createdAt)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/projects/${project.id}/variants`}
                className={buttonVariants({ size: "sm" })}
              >
                平台版本与素材
              </Link>
              <Link
                href={`/projects/${project.id}/publish-pack`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                发布包
              </Link>
              <Link href="/calendar" className={buttonVariants({ variant: "outline", size: "sm" })}>
                发布日历
              </Link>
            </div>

            <div className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4">
              <ProjectStatusForm projectId={project.id} status={project.status} />
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                内容项目状态独立维护，不会因平台回执变化而自动联动。
              </p>
            </div>

            <div data-testid="project-ai-entry" className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">AI 平台适配与合规建议</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    在平台版本页生成/重生成 4 平台版本或获取 AI 合规建议；模型或 Worker 不可用时手动功能不受影响。
                  </p>
                </div>
                {aiAvailability.available ? (
                  <Link
                    href={`/projects/${project.id}/variants`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    前往 AI 适配
                  </Link>
                ) : null}
              </div>
              {!aiAvailability.available && aiAvailability.message ? (
                <p
                  role="status"
                  data-testid="project-ai-unavailable-hint"
                  className="mt-2 text-xs leading-relaxed text-muted-foreground"
                >
                  {aiAvailability.message}
                </p>
              ) : null}
            </div>

            <div>
              <h2 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
                母稿正文/口播稿
              </h2>
              <div className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/70 p-5">
                <p data-testid="master-draft-body" className="text-[15px] leading-7 whitespace-pre-wrap">
                  {project.body}
                </p>
              </div>
            </div>
            <div className="flex justify-end border-t border-border/60 pt-4">
              <DeleteProjectButton projectId={project.id} />
            </div>
          </CardContent>
        </Card>

        {recentAutoMemories.length > 0 ? (
          <Card className="border-border/70 bg-card/95" data-testid="remembered-section">
            <CardHeader className="gap-1">
              <CardTitle className="text-lg">
                <h2>已记住</h2>
              </CardTitle>
              <CardDescription>
                Agent 运行完成后自动抽取的长期记忆摘要；可在这里撤销（软删除），撤销后不再参与检索。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2.5" aria-label="已记住的条目">
                {recentAutoMemories.map((memory) => (
                  <li
                    key={memory.id}
                    data-testid="remembered-memory"
                    className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 font-medium text-[var(--color-brand-ink)]">
                          {formatMemoryKindLabel(memory.kind)}
                        </span>
                        <span>{formatDateTime(memory.createdAt)}</span>
                        <span className="break-all">来源运行：{memory.sourceRef}</span>
                      </div>
                      <p className="mt-1.5 break-words text-sm leading-relaxed">{memory.content}</p>
                    </div>
                    <form action={forgetMemoryEntryAction}>
                      <input type="hidden" name="memoryId" value={memory.id} />
                      <input type="hidden" name="expectedRevision" value={memory.revision} />
                      <input type="hidden" name="idempotencyKey" value={`manual:${randomUUID()}`} />
                      <input type="hidden" name="projectId" value={project.id} />
                      <Button type="submit" variant="outline" size="xs">
                        撤销
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        <ProjectReviewSection review={review} availability={aiAvailability} />

        <Card className="border-border/70 bg-card/95">
          <CardHeader className="gap-1">
            <CardTitle className="text-lg">
              <h2>发布排期</h2>
            </CardTitle>
            <CardDescription>
              把当前内容按平台加入发布日历；时间按本地时区（Asia/Shanghai）填写与展示。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <AddScheduleForm projectId={project.id} submitLabel="加入发布日历" />
            <div>
              <h3 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
                已加入日历
              </h3>
              <ScheduleEntryList
                entries={scheduleEntries}
                emptyText="还没有排期，选择平台和计划时间后加入日历。"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader className="gap-1">
            <CardTitle className="text-lg">
              <h2>发布辅助</h2>
            </CardTitle>
            <CardDescription>
              先尝试连接器预填（发布辅助 B），连接器不可用或预填失败时使用去发布与逐字段复制引导（发布辅助 A）；
              连接器只填充与上传，绝不点击发布或提交，最终由你检查后亲手发布。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {assistViews.length === 0 ? (
              <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-4 text-sm leading-relaxed text-muted-foreground">
                还没有平台版本，请先点击上方「平台版本与素材」初始化并保存至少一个平台版本后再使用发布辅助。
              </p>
            ) : (
              <PublishAssistSection projectId={project.id} views={assistViews} />
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader className="gap-1">
            <CardTitle className="text-lg">
              <h2>发布回执</h2>
            </CardTitle>
            <CardDescription>
              按平台手动标记回执，已发布或部分发布时可填写发布时间与 https 链接；回执可回退修改。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul aria-label="平台回执" className="flex flex-col gap-4">
              {receipts.map((receipt) => {
                const platformName =
                  getPlatformConfig(receipt.platform)?.name ?? receipt.platform;
                return (
                  <li key={receipt.platform}>
                    <section
                      aria-label={`${platformName} 回执`}
                      className="rounded-[22px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-semibold tracking-tight">
                          {platformName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${receiptBadgeClass(receipt.status)}`}
                          >
                            {receiptStatusLabel(receipt.status)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            来源：{receiptSourceLabel(receipt.source)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">
                        {receipt.updatedAt
                          ? `更新于 ${formatDateTime(receipt.updatedAt)}`
                          : "尚未记录回执"}
                        {receipt.publishedAt
                          ? ` · 发布时间：${formatDateTime(receipt.publishedAt)}`
                          : ""}
                      </p>
                      {receipt.link ? (
                        <p className="mt-1 break-all text-xs leading-relaxed">
                          <span className="text-muted-foreground">发布链接：</span>
                          <a
                            href={receipt.link}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[var(--color-brand-ink)] hover:underline"
                          >
                            {receipt.link}
                          </a>
                        </p>
                      ) : null}
                      <div className="mt-3">
                        <ReceiptForm
                          projectId={project.id}
                          platform={receipt.platform}
                          status={receipt.status}
                          publishedAtValue={
                            receipt.publishedAt
                              ? toDateTimeLocalValue(receipt.publishedAt)
                              : ""
                          }
                          link={receipt.link ?? ""}
                        />
                      </div>
                    </section>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
          </div>

          <AgentSidebar projectId={project.id} />
        </div>
      </main>
    </div>
  );
}
