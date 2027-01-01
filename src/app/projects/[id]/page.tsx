import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { AssetManager } from "@/components/content/asset-manager";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { ProjectContentEditor } from "@/components/projects/project-content-editor";
import { ProjectStepNav, type ProjectStepKey } from "@/components/projects/project-step-nav";
import { AddScheduleForm } from "@/components/publish/add-schedule-form";
import { AutomationPanel } from "@/components/publish/automation-panel";
import { ProjectStatusPill } from "@/components/publish/project-status-pill";
import { PlatformBadge, StatusDot } from "@/components/shared/platform-badge";
import { ExtensionPublishPanel } from "@/components/publish/extension-publish-panel";
import { PublishAssistSection } from "@/components/publish/publish-assist-section";
import { ReceiptForm } from "@/components/publish/receipt-form";
import { ScheduleEntryList } from "@/components/publish/schedule-entry-list";
import { ProjectReviewSection } from "@/components/review/project-review-section";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listAssets } from "@/lib/assets/service";
import { getPlatformConfig } from "@/lib/content/platforms";
import { listVariants } from "@/lib/content/service";
import { getProject } from "@/lib/projects/service";
import { getProjectReview } from "@/lib/review";
import { projectIdSchema } from "@/lib/projects/validation";
import { buildPublishAssistView, getPublishChecklist } from "@/lib/publish/assist";
import { getAutomationSettings } from "@/lib/publish/automation";
import { listProjectPublishJobs } from "@/lib/extension/jobs";
import { getExtensionStatus } from "@/lib/extension/devices";
import { serializeExtensionJob } from "@/lib/extension/serialize";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { getPublishPlatformConfig } from "@/lib/publish/platform-config";
import { listProjectReceipts } from "@/lib/publish/receipts";
import { listProjectCalendarEntries } from "@/lib/publish/schedule";
import {
  receiptSourceLabel,
  type ProjectReceipt,
} from "@/lib/publish/types";
import { formatDateTime } from "@/lib/shared/format";
import { receiptStatusToUnified } from "@/lib/shared/platform-theme";
import { toDateTimeLocalValue } from "@/lib/shared/time";
import { getWorkbenchAiAvailability } from "@/lib/workbench-ai/availability";

export const metadata: Metadata = {
  title: "内容项目 · 创作工作台",
};

export const dynamic = "force-dynamic";

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ step?: string | string[] }>;
}) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) {
    notFound();
  }

  const project = await getProject(id);
  if (!project) {
    notFound();
  }

  const query = (await searchParams) ?? {};
  const requestedStep = typeof query.step === "string" ? query.step : "";
  const activeStep: Exclude<ProjectStepKey, "variants"> =
    requestedStep === "schedule" || requestedStep === "result" ? requestedStep : "master";

  const [
    scheduleEntries,
    receipts,
    variants,
    assetRows,
    aiAvailability,
    review,
    automationSettings,
    publishJobs,
    extensionStatus,
  ] = await Promise.all([
    listProjectCalendarEntries(id),
    listProjectReceipts(id),
    listVariants(id),
    listAssets(id),
    getWorkbenchAiAvailability(),
    getProjectReview(id),
    getAutomationSettings(),
    listProjectPublishJobs(id),
    getExtensionStatus(),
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
  const receiptByPlatform = new Map(receipts.map((receipt) => [receipt.platform, receipt]));
  const extensionPlatformOptions = PLATFORM_IDS.map((platform) => ({
    platform,
    hasVariant: variants.some((variant) => variant.platform === platform),
    variantHref: `/projects/${project.id}/variants`,
  }));
  const extensionMedia = {
    imageCount: assetRows.filter((asset) => asset.mimeType.startsWith("image/")).length,
    videoCount: assetRows.filter((asset) => asset.mimeType.startsWith("video/")).length,
  };
  const initialExtensionJobs = publishJobs.map(serializeExtensionJob);
  const initialExtensionStatus = {
    online: extensionStatus.online,
    activeDevices: extensionStatus.activeDevices,
    lastSeenAt: extensionStatus.lastSeenAt ? extensionStatus.lastSeenAt.toISOString() : null,
  };
  const resultReceipts = variants
    .map((variant) => receiptByPlatform.get(variant.platform))
    .filter((receipt): receipt is ProjectReceipt => Boolean(receipt));

  const friendlyText = (text: string) =>
    text
      .replaceAll("发布结果", "发布结果")
      .replaceAll("确定性规则", "规则")
      .replaceAll("确定性复盘", "发布检查")
      .replaceAll("复盘", "检查");
  const safeReview = {
    ...review,
    summary: review.summary.map(friendlyText),
    notes: review.notes.map(friendlyText),
    suggestions: review.suggestions.map((suggestion) => ({
      ...suggestion,
      title: friendlyText(suggestion.title),
      detail: friendlyText(suggestion.detail),
    })),
    aiAdvice: review.aiAdvice
      ? {
          ...review.aiAdvice,
          narrative: friendlyText(review.aiAdvice.narrative),
          suggestions: review.aiAdvice.suggestions.map(friendlyText),
        }
      : null,
  };

  const aiUnavailableText = !aiAvailability.modelValid
    ? "还没有配置模型，请先在设置中完成模型接入；手动编辑与规则检查不受影响。"
    : "AI 助手暂不可用；手动编辑与规则检查不受影响，稍后可在设置中检查 AI 助手状态。";

  const assets = assetRows.map((asset) => ({
    id: asset.id,
    filename: asset.filename,
    mimeType: asset.mimeType,
    size: asset.size,
    durationSeconds: asset.durationSeconds,
    sortOrder: asset.sortOrder,
  }));

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <Link
          href="/workspace"
          className="w-fit rounded-[3px] border border-border bg-card/70 px-3 py-1.5 text-[13px] text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
        >
          ← 返回内容
        </Link>

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em] break-words">
              {project.title}
            </h1>
            <p className="mt-2 text-xs text-muted-foreground">
              更新于 {formatDateTime(project.updatedAt)} · 创建于 {formatDateTime(project.createdAt)}
            </p>
          </div>
          <ProjectStatusPill
            projectId={project.id}
            status={project.status}
            testId="project-status-pill"
          />
        </header>

        <ProjectStepNav projectId={project.id} activeStep={activeStep} />

        {activeStep === "master" ? (
          <div className="flex flex-col gap-5">
            <Card className="border-border bg-card">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>作品正文</h2>
                </CardTitle>
                <CardDescription>
                  这是作品的基础信息，也是后续生成各平台内容的来源。
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <ProjectContentEditor
                  key={`${project.id}-${project.title}-${project.body}`}
                  projectId={project.id}
                  initialTitle={project.title}
                  initialBody={project.body}
                />

                <div
                  data-testid="project-ai-entry"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border bg-[var(--color-surface-muted)]/45 p-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">用 AI 生成各平台内容</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {aiAvailability.available
                        ? "在各平台内容页让 AI 按平台规则改写，也可以手动编辑；规则检查始终可用。"
                        : aiUnavailableText}
                    </p>
                  </div>
                  <Link
                    href={`/projects/${project.id}/variants`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    打开各平台内容
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border bg-card" id="assets">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>作品素材</h2>
                </CardTitle>
                <CardDescription>
                  支持视频或图片，最多 9 个；上传后可预览、调整顺序或删除。
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <AssetManager projectId={project.id} assets={assets} />
                <div className="flex justify-end border-t border-border pt-4">
                  <DeleteProjectButton projectId={project.id} />
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {activeStep === "schedule" ? (
          <div className="flex flex-col gap-5">
            <ExtensionPublishPanel
              projectId={project.id}
              platforms={extensionPlatformOptions}
              media={extensionMedia}
              initialJobs={initialExtensionJobs}
              initialExtension={initialExtensionStatus}
            />
            <Card className="border-border bg-card">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>时间与发布</h2>
                </CardTitle>
                <CardDescription>
                  为当前作品加入发布日历（到点由浏览器扩展自动发布），或使用定时时间安排提醒；时间按北京时间展示。
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <AddScheduleForm
                  projectId={project.id}
                  defaultPlatforms={
                    variants.length > 0 ? variants.map((variant) => variant.platform) : undefined
                  }
                  submitLabel="加入发布日历"
                  allowImmediatePublish
                />
                <div>
                  <h3 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
                    已加入日历
                  </h3>
                  <ScheduleEntryList
                    entries={scheduleEntries}
                    emptyText="还没有排期，选择平台和日期后加入日历。"
                  />
                </div>
              </CardContent>
            </Card>

            <AutomationPanel settings={automationSettings} />
          </div>
        ) : null}

        {activeStep === "result" ? (
          <div className="flex flex-col gap-5">
            <Card className="border-border bg-card">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>发布结果</h2>
                </CardTitle>
                <CardDescription>
                  只为已有各平台内容的平台记录发布结果；已发布时可填写发布时间与链接。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {resultReceipts.length === 0 ? (
                  <div
                    data-testid="result-empty"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-dashed border-border p-4 text-sm text-muted-foreground"
                  >
                    <span>还没有各平台内容，先生成各平台内容后再记录发布结果。</span>
                    <Link
                      href={`/projects/${project.id}/variants`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      生成各平台内容
                    </Link>
                  </div>
                ) : (
                  <ul aria-label="平台发布结果" className="flex flex-col gap-4">
                    {resultReceipts.map((receipt) => {
                      const platformName =
                        getPlatformConfig(receipt.platform)?.name ?? receipt.platform;
                      return (
                        <li key={receipt.platform}>
                          <section
                            aria-label={`${platformName} 发布结果`}
                            className="rounded-none border border-border bg-[var(--color-surface-muted)]/40 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-semibold tracking-tight">
                                <PlatformBadge platform={receipt.platform} />
                              </h3>
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusDot
                                  status={receiptStatusToUnified(
                                    receipt.status,
                                    receipt.publishedAt,
                                  )}
                                />
                                <span className="text-[13px] text-muted-foreground">
                                  来源：{receiptSourceLabel(receipt.source)}
                                </span>
                              </div>
                            </div>
                            <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">
                              {receipt.updatedAt
                                ? `更新于 ${formatDateTime(receipt.updatedAt)}`
                                : "尚未记录发布结果"}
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
                )}
              </CardContent>
            </Card>

            <details
              data-testid="publish-assist-fold"
              className="group rounded-none border border-border bg-card"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 outline-none [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-base font-semibold tracking-tight">打开发布页</span>
                  <span className="text-xs text-muted-foreground">
                    连接器预填、逐字段复制、核对清单与发布后检测，展开查看
                  </span>
                </span>
                <ChevronDown
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-border p-5">
                {assistViews.length === 0 ? (
                  <p className="rounded-none border border-dashed border-border bg-[var(--color-surface-muted)]/40 p-4 text-sm leading-relaxed text-muted-foreground">
                    还没有各平台内容，先生成各平台内容后再打开发布页。
                  </p>
                ) : (
                  <PublishAssistSection projectId={project.id} views={assistViews} />
                )}
              </div>
            </details>
          </div>
        ) : null}

        <details
          data-testid="ai-check"
          className="group rounded-none border border-border bg-card"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 outline-none [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-base font-semibold tracking-tight">AI 检查</span>
              <span className="text-xs text-muted-foreground">
                上次检查、规则建议与 AI 建议，展开查看
              </span>
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="border-t border-border p-5">
            <ProjectReviewSection review={safeReview} availability={aiAvailability} />
          </div>
        </details>
      </main>
    </div>
  );
}
