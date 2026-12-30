import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { ProjectStepNav, type ProjectStepKey } from "@/components/projects/project-step-nav";
import { AddScheduleForm } from "@/components/publish/add-schedule-form";
import { ProjectStatusPill } from "@/components/publish/project-status-pill";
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
import { getPublishPlatformConfig } from "@/lib/publish/platform-config";
import { listProjectReceipts } from "@/lib/publish/receipts";
import { listProjectCalendarEntries } from "@/lib/publish/schedule";
import {
  receiptSourceLabel,
  receiptStatusLabel,
  type ProjectReceipt,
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

  const [scheduleEntries, receipts, variants, assetRows, aiAvailability, review] =
    await Promise.all([
      listProjectCalendarEntries(id),
      listProjectReceipts(id),
      listVariants(id),
      listAssets(id),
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
  const receiptByPlatform = new Map(receipts.map((receipt) => [receipt.platform, receipt]));
  const resultReceipts = variants
    .map((variant) => receiptByPlatform.get(variant.platform))
    .filter((receipt): receipt is ProjectReceipt => Boolean(receipt));

  const friendlyText = (text: string) =>
    text
      .replaceAll("回执", "发布结果")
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

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <Link
          href="/workspace"
          className="w-fit rounded-full border border-border/70 bg-card/70 px-3 py-1.5 text-[13px] text-muted-foreground shadow-xs transition-colors hover:bg-card hover:text-foreground"
        >
          ← 返回内容
        </Link>

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] break-words">
              {project.title}
            </h1>
            <p className="mt-1.5 text-xs text-muted-foreground">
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
          <Card className="border-border/70 bg-card/95">
            <CardHeader className="gap-1">
              <CardTitle className="text-lg">
                <h2>主稿</h2>
              </CardTitle>
              <CardDescription>这是所有平台版本的来源；后续可分别改写为各平台版本。</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div>
                <h3 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
                  主稿正文 / 口播稿
                </h3>
                <div className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/70 p-5">
                  <p
                    data-testid="master-draft-body"
                    className="text-sm leading-7 whitespace-pre-wrap"
                  >
                    {project.body}
                  </p>
                </div>
              </div>

              <div
                data-testid="project-ai-entry"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">用 AI 生成各平台版本</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {aiAvailability.available
                      ? "在平台版本页让 AI 按平台规则改写，也可以手动编辑；规则检查始终可用。"
                      : aiUnavailableText}
                  </p>
                </div>
                <Link
                  href={`/projects/${project.id}/variants`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  打开平台版本
                </Link>
              </div>

              <div className="flex justify-end border-t border-border/60 pt-4">
                <DeleteProjectButton projectId={project.id} />
              </div>
            </CardContent>
          </Card>
        ) : null}

        {activeStep === "schedule" ? (
          <Card className="border-border/70 bg-card/95">
            <CardHeader className="gap-1">
              <CardTitle className="text-lg">
                <h2>排期</h2>
              </CardTitle>
              <CardDescription>为当前内容选择平台和计划时间，加入日历；时间按北京时间展示。</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <AddScheduleForm projectId={project.id} submitLabel="加入发布日历" />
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
        ) : null}

        {activeStep === "result" ? (
          <>
            <Card className="border-border/70 bg-card/95">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>发布结果</h2>
                </CardTitle>
                <CardDescription>只为已有平台版本的平台记录发布状态；已发布时可填写发布时间与链接。</CardDescription>
              </CardHeader>
              <CardContent>
                {resultReceipts.length === 0 ? (
                  <div
                    data-testid="result-empty"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground"
                  >
                    <span>还没有平台版本，先生成平台版本后再记录发布结果。</span>
                    <Link
                      href={`/projects/${project.id}/variants`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      生成平台版本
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
                            className="rounded-[20px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-semibold tracking-tight">
                                {platformName}
                              </h3>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${receiptBadgeClass(receipt.status)}`}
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

            <Card className="border-border/70 bg-card/95">
              <CardHeader className="gap-1">
                <CardTitle className="text-lg">
                  <h2>打开发布页</h2>
                </CardTitle>
                <CardDescription>
                  可先尝试连接器预填，失败时使用逐字段复制引导；连接器只填充与上传，不会点击发布，最终由你检查后亲手发布。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {assistViews.length === 0 ? (
                  <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-4 text-sm leading-relaxed text-muted-foreground">
                    还没有平台版本，先生成平台版本后再打开发布页。
                  </p>
                ) : (
                  <PublishAssistSection projectId={project.id} views={assistViews} />
                )}
              </CardContent>
            </Card>
          </>
        ) : null}

        <details
          data-testid="ai-check"
          className="group rounded-[22px] border border-border/70 bg-card shadow-[var(--shadow-card)]"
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
          <div className="border-t border-border/60 p-5">
            <ProjectReviewSection review={safeReview} availability={aiAvailability} />
          </div>
        </details>
      </main>
    </div>
  );
}
