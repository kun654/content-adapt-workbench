import type { ProjectReview } from "@/lib/review";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { receiptSourceLabel, receiptStatusLabel } from "@/lib/publish/types";
import {
  INSPIRATION_SOURCE_LABELS,
  INSPIRATION_STATUS_LABELS,
} from "@/lib/research/labels";
import { formatDateTime } from "@/lib/shared/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ProjectReviewAiButton } from "./project-review-ai-button";

function formatIso(value: string | null): string {
  return value ? formatDateTime(new Date(value)) : "未记录";
}

export function ProjectReviewSection({
  review,
  availability,
}: {
  review: ProjectReview;
  availability: {
    available: boolean;
    modelValid: boolean;
    message: string | null;
  };
}) {
  return (
    <Card className="border-border/70 bg-card/95" data-testid="project-review-section">
      <CardHeader className="gap-1">
        <CardTitle className="text-lg">
          <h2>内容复盘</h2>
        </CardTitle>
        <CardDescription>
          汇总同一篇内容的平台版本、排期、回执、关联流量与评论洞察，给出确定性复盘；未同步的流量数据不按 0 计。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <ul
          data-testid="project-review-summary"
          className="flex flex-col gap-1.5 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4 text-sm leading-relaxed"
        >
          {review.summary.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>

        {!review.hasAnyData ? (
          <p
            data-testid="project-review-empty"
            className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-4 text-sm leading-relaxed text-muted-foreground"
          >
            暂无平台版本、排期、回执、流量或评论数据，暂不生成复盘建议。可先创建平台版本、加入发布日历或补录回执。
          </p>
        ) : (
          <>
            <div>
              <h3 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
                平台概览
              </h3>
              <ul aria-label="复盘平台概览" className="flex flex-col gap-3">
                {review.platforms.map((platform) => (
                  <li
                    key={platform.platform}
                    data-testid={`project-review-platform-${platform.platform}`}
                    className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-base font-semibold tracking-tight">
                        {platform.displayName}
                      </h4>
                      <span className="text-xs text-muted-foreground">
                        排期 {platform.schedule.count} 条 · 回执{" "}
                        {receiptStatusLabel(platform.receipt.status)}（
                        {receiptSourceLabel(platform.receipt.source)}）
                      </span>
                    </div>
                    <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">
                      {platform.variant
                        ? `版本：${platform.variant.selectedTitle || "（未填写标题）"} · 规格硬上限 ${platform.variant.specHardCount} / 提醒 ${platform.variant.specWarningCount} · 高风险合规 ${platform.variant.complianceHighCount} / 命中 ${platform.variant.complianceHitCount}`
                        : "版本：未创建"}
                    </p>
                    <p className="mt-1 break-words text-xs leading-relaxed">
                      {platform.receipt.publishedAt
                        ? `发布时间：${formatIso(platform.receipt.publishedAt)}`
                        : "发布时间：未记录"}
                      {platform.receipt.link ? (
                        <>
                          {" · "}
                          <a
                            href={platform.receipt.link}
                            target="_blank"
                            rel="noreferrer"
                            className="break-all text-[var(--color-brand-ink)] hover:underline"
                          >
                            发布链接
                          </a>
                        </>
                      ) : null}
                    </p>
                    <p
                      data-testid={`project-review-traffic-${platform.platform}`}
                      className="mt-1 text-xs leading-relaxed"
                    >
                      {platform.traffic
                        ? `流量：${platform.traffic.views} 播放/阅读、${platform.traffic.interactions} 互动（赞 ${platform.traffic.likes} / 评 ${platform.traffic.comments} / 转 ${platform.traffic.shares} / 藏 ${platform.traffic.favorites}）、粉丝变化 ${platform.traffic.followerDelta >= 0 ? "+" : ""}${platform.traffic.followerDelta}；来源：${platform.traffic.sources
                            .map((source) => TRAFFIC_SOURCE_LABELS[source] ?? source)
                            .join("、")}；统计至 ${platform.traffic.latestStatDate ?? "未知"}`
                        : "流量：未同步流量数据（不按 0 计）"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {platform.comments.count > 0
                        ? `评论：${platform.comments.count} 条（提问 ${platform.comments.questionCount} / 异议 ${platform.comments.objectionCount} / 需求 ${platform.comments.demandCount}）${
                            platform.comments.topicTitles.length > 0
                              ? ` · 可转选题：${platform.comments.topicTitles.join("；")}`
                              : ""
                          }`
                        : "评论：暂无关联评论（未同步不按 0 计）"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
                确定性建议（{review.version}）
              </h3>
              {review.suggestions.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/40 p-4 text-sm text-muted-foreground">
                  当前数据未触发确定性规则建议。
                </p>
              ) : (
                <ul
                  data-testid="project-review-suggestions"
                  className="flex flex-col gap-2"
                >
                  {review.suggestions.map((suggestion) => (
                    <li
                      key={suggestion.id}
                      data-testid="project-review-suggestion"
                      className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-3 text-sm"
                    >
                      <p className="font-medium">{suggestion.title}</p>
                      <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                        {suggestion.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {review.inspirations.length > 0 ? (
          <div data-testid="project-review-inspirations">
            <h3 className="mb-2 text-[13px] font-medium tracking-wide text-muted-foreground">
              灵感来源
            </h3>
            <ul className="flex flex-col gap-1 text-xs leading-relaxed">
              {review.inspirations.map((item) => (
                <li key={item.id}>
                  《{item.title}》（{INSPIRATION_SOURCE_LABELS[item.sourceType]} ·{" "}
                  {INSPIRATION_STATUS_LABELS[item.status]}）
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div
          data-testid="project-review-meta"
          className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-3 text-xs leading-relaxed text-muted-foreground"
        >
          <p>
            数据来源与时间：规则 {review.dataSources.rulesVersion} · 生成于{" "}
            {formatDateTime(new Date(review.generatedAt))} · 流量记录{" "}
            {review.dataSources.traffic.recordCount} 条
            {review.dataSources.traffic.latestStatDate
              ? `（统计至 ${review.dataSources.traffic.latestStatDate}）`
              : "（未同步）"}
            {review.dataSources.traffic.latestSyncedAt
              ? ` · 最近同步 ${formatIso(review.dataSources.traffic.latestSyncedAt)}`
              : ""}{" "}
            · 关联评论 {review.dataSources.comments.count} 条
            {review.dataSources.comments.algorithmVersion
              ? `（洞察 ${review.dataSources.comments.algorithmVersion}）`
              : ""}
          </p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {review.notes.map((note) => (
              <li key={note} data-testid="project-review-note">
                · {note}
              </li>
            ))}
          </ul>
        </div>

        <div
          data-testid="project-review-ai"
          className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">AI 复盘建议（可选）</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                基于上方确定性复盘生成叙述与下一步建议，仅供参考；不修改项目内容、不生成发布任务。失败或无数据时不落库。
              </p>
            </div>
            {review.hasAnyData ? (
              <ProjectReviewAiButton
                projectId={review.project.id}
                availability={availability}
              />
            ) : null}
          </div>
          {review.aiAdvice ? (
            <div
              data-testid="project-review-ai-advice"
              className="mt-3 rounded-[14px] border border-border/70 bg-card/80 p-4 text-sm"
            >
              <p className="whitespace-pre-wrap leading-relaxed">{review.aiAdvice.narrative}</p>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-xs leading-relaxed text-muted-foreground">
                {review.aiAdvice.suggestions.map((suggestion) => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-muted-foreground">
                模型：{review.aiAdvice.model} · 生成于{" "}
                {formatDateTime(new Date(review.aiAdvice.generatedAt))} · 仅为参考，不代表已修改项目或已执行任何操作。
              </p>
            </div>
          ) : review.hasAnyData ? (
            <p
              data-testid="project-review-ai-empty"
              className="mt-3 text-xs leading-relaxed text-muted-foreground"
            >
              尚未生成 AI 复盘建议。
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
