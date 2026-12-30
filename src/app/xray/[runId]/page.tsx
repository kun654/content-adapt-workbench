import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bot, ExternalLink } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { PayloadPreview } from "@/components/xray/payload-preview";
import { PromptPlanPanel } from "@/components/xray/prompt-plan-panel";
import { XrayTimeline } from "@/components/xray/timeline";
import { getDb } from "@/lib/db";
import {
  approvalStatusLabel,
  errorKindLabel,
  formatDurationMs,
  formatMicrosUsd,
  formatRunCost,
  formatTokenCount,
  formatXrayTimestamp,
  getXrayRunDetail,
  permissionModeLabel,
  riskLevelLabel,
  runStatusLabel,
  strategyLabel,
} from "@/lib/observability";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "运行详情 · 创作工作台",
};

function Stat({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-[12px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold break-words tabular-nums" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

function runStatusBadgeClass(status: string): string {
  if (status === "failed") {
    return "border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  if (status === "waiting_approval") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  if (status === "done") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  return "border-[color-mix(in_oklab,var(--color-brand)_30%,transparent)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]";
}

function approvalBadgeClass(status: string): string {
  if (status === "completed" || status === "approved") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (status === "rejected" || status === "cancelled" || status === "expired" || status === "uncertain") {
    return "border-[color-mix(in_oklab,var(--color-danger)_25%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
}

export default async function XrayRunDetailPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  const db = await getDb();
  const detail = getXrayRunDetail(db, runId, { env: process.env });
  if (!detail) notFound();

  const { run, promptPlan, timeline, approvalList, usage, budget } = detail;
  const admissionTotal = usage.reduce((sum, row) => sum + row.admissionWaitMs, 0);
  const providerTotal = usage.reduce((sum, row) => sum + row.providerLatencyMs, 0);
  const hasUsage = usage.length > 0;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="X-Ray Run"
          title="运行详情"
          description={`运行 ${run.id}`}
          badge={
            <span
              data-testid="xray-detail-status"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${runStatusBadgeClass(run.status)}`}
            >
              {runStatusLabel(run.status)}
            </span>
          }
          actions={
            <>
              <Link href="/xray" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                返回运行列表
              </Link>
              {run.projectId ? (
                <Link
                  href={`/projects/${run.projectId}`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  <Bot className="size-4" aria-hidden="true" />
                  内容项目
                </Link>
              ) : null}
            </>
          }
        />

        {!budget.ok || budget.unpricedWarning ? (
          <section
            aria-label="预算提示"
            data-testid="xray-detail-budget"
            className={`flex flex-col gap-1 rounded-[16px] border px-4 py-3 text-xs leading-relaxed ${
              !budget.ok
                ? "border-destructive/25 bg-[var(--color-danger-soft)]/70 text-destructive"
                : "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
            }`}
          >
            {!budget.ok ? <p className="break-words">当前预算已超限，新运行与模型请求会被拒绝。</p> : null}
            {budget.unpricedWarning ? (
              <p className="break-words">{budget.unpricedWarning} 成本预算只累计已定价调用。</p>
            ) : null}
            <Link href="/xray" className="w-fit font-medium underline underline-offset-2">
              查看完整用量与预算
            </Link>
          </section>
        ) : null}

        <Card className="border-border/70 bg-card/95" data-testid="xray-run-summary">
          <CardHeader>
            <CardTitle>
              <h2 className="break-words">运行概览</h2>
            </CardTitle>
            <CardDescription>
              <span className="break-words">{run.input || "（无输入）"}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {run.projectId ? (
                <Link
                  href={`/projects/${run.projectId}`}
                  className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-ink)] hover:underline"
                >
                  {run.projectTitle ?? "查看项目"}
                  <ExternalLink className="size-3" aria-hidden="true" />
                </Link>
              ) : (
                <span className="font-medium text-foreground">默认会话（未绑定任何项目）</span>
              )}
              <span>{strategyLabel(run.strategy)}</span>
              <span>{permissionModeLabel(run.permissionMode)}</span>
              <span className="tabular-nums">创建于 {formatXrayTimestamp(run.createdAt)}</span>
              {run.finishedAt ? (
                <span className="tabular-nums">结束于 {formatXrayTimestamp(run.finishedAt)}</span>
              ) : null}
            </div>

            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              <Stat label="总延迟" value={formatDurationMs(run.durationMs)} testId="xray-total-latency" />
              <Stat
                label="准入等待合计"
                value={hasUsage ? formatDurationMs(admissionTotal) : "—"}
                testId="xray-admission-wait-total"
              />
              <Stat
                label="提供方耗时合计"
                value={hasUsage ? formatDurationMs(providerTotal) : "—"}
                testId="xray-provider-latency-total"
              />
              <Stat label="步数" value={String(run.steps)} />
              <Stat label="模型提供方" value={run.provider ?? "—"} testId="xray-model-provider" />
              <Stat label="模型" value={run.model ?? "—"} testId="xray-model-name" />
              <Stat
                label="Prompt token"
                value={formatTokenCount(run.promptTokens)}
                testId="xray-prompt-tokens"
              />
              <Stat
                label="Completion token"
                value={formatTokenCount(run.completionTokens)}
                testId="xray-completion-tokens"
              />
              <Stat
                label="总 token"
                value={formatTokenCount(run.totalTokens)}
                testId="xray-total-tokens"
              />
              <Stat label="成本" value={formatRunCost(run)} testId="xray-cost-summary" />
              <Stat
                label="已定价 / 未定价调用"
                value={`${run.pricedCalls} / ${run.unpricedCalls}`}
                testId="xray-call-pricing-counts"
              />
            </dl>

            {run.errorKind || run.errorMessage ? (
              <p
                role="alert"
                className="rounded-[12px] border border-destructive/25 bg-[var(--color-danger-soft)]/70 px-3 py-2 text-xs leading-relaxed break-words text-destructive"
              >
                {errorKindLabel(run.errorKind)}
                {run.errorKind ? `（${run.errorKind}）` : ""}
                {run.errorMessage ? `：${run.errorMessage}` : ""}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95" data-testid="xray-timeline-card">
          <CardHeader>
            <CardTitle>
              <h2>时间线</h2>
            </CardTitle>
            <CardDescription>
              按事件顺序展示消息、模型调用、工具执行、审批请求与决定、运行生命周期；每项包含时间戳与耗时。工具参数与结果超过 300
              字符时截断，可展开查看完整内容。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <XrayTimeline items={timeline} />
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95" data-testid="xray-approvals-card">
          <CardHeader>
            <CardTitle>
              <h2>审批记录</h2>
            </CardTitle>
            <CardDescription>
              审批请求与决定时间、状态、原因及参数快照；参数的敏感字段已脱敏。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {approvalList.length === 0 ? (
              <p className="text-sm text-muted-foreground">本次运行没有审批请求。</p>
            ) : (
              <ul className="flex min-w-0 flex-col gap-3">
                {approvalList.map((approval) => (
                  <li
                    key={approval.id}
                    data-testid="xray-approval-item"
                    className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/25 p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold break-words">
                        {approval.toolName}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${approvalBadgeClass(approval.status)}`}
                      >
                        {approvalStatusLabel(approval.status)}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        风险：{riskLevelLabel(approval.riskLevel)}
                      </span>
                    </div>
                    <dl className="grid grid-cols-1 gap-1 text-[11px] text-muted-foreground sm:grid-cols-2">
                      <div className="flex flex-wrap gap-1">
                        <dt>请求时间</dt>
                        <dd className="tabular-nums text-foreground">
                          {formatXrayTimestamp(approval.createdAt)}
                        </dd>
                      </div>
                      <div className="flex flex-wrap gap-1" data-testid="xray-approval-decided-at">
                        <dt>决定时间</dt>
                        <dd className="tabular-nums text-foreground">
                          {approval.decidedAt ? formatXrayTimestamp(approval.decidedAt) : "尚未决定"}
                        </dd>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <dt>审批耗时</dt>
                        <dd className="tabular-nums text-foreground">
                          {formatDurationMs(approval.durationMs)}
                        </dd>
                      </div>
                    </dl>
                    {approval.reason ? (
                      <p className="text-xs leading-relaxed break-words">
                        原因：{approval.reason}
                      </p>
                    ) : null}
                    {approval.message ? (
                      <p className="text-xs leading-relaxed break-words text-muted-foreground">
                        {approval.message}
                      </p>
                    ) : null}
                    <PayloadPreview label="审批参数" value={approval.arguments} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95" data-testid="xray-usage-card">
          <CardHeader>
            <CardTitle>
              <h2>模型调用与用量</h2>
            </CardTitle>
            <CardDescription>
              每次模型调用分别记录准入等待（排队/预算检查等）与提供方耗时；未定价调用的成本为空，不计入已知成本汇总。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usage.length === 0 ? (
              <p className="text-sm text-muted-foreground">本次运行还没有模型调用。</p>
            ) : (
              <ul className="flex min-w-0 flex-col gap-2.5">
                {usage.map((row, index) => (
                  <li
                    key={row.id}
                    data-testid="xray-usage-row"
                    className="flex min-w-0 flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/25 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 font-semibold break-words">
                        #{index + 1} {row.provider} · {row.model}
                      </span>
                      <time
                        dateTime={row.createdAt.toISOString()}
                        className="text-[11px] text-muted-foreground tabular-nums"
                      >
                        {formatXrayTimestamp(row.createdAt)}
                      </time>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3 lg:grid-cols-6">
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Prompt token</dt>
                        <dd className="font-medium tabular-nums">
                          {formatTokenCount(row.promptTokens)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Completion token</dt>
                        <dd className="font-medium tabular-nums">
                          {formatTokenCount(row.completionTokens)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">准入等待</dt>
                        <dd className="font-medium tabular-nums" data-testid="xray-usage-admission-wait">
                          {formatDurationMs(row.admissionWaitMs)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">提供方耗时</dt>
                        <dd className="font-medium tabular-nums" data-testid="xray-usage-provider-latency">
                          {formatDurationMs(row.providerLatencyMs)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">成本</dt>
                        <dd className="font-medium break-words tabular-nums" data-testid="xray-usage-cost">
                          {formatMicrosUsd(row.costMicros)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">总 token</dt>
                        <dd className="font-medium tabular-nums">
                          {formatTokenCount(row.totalTokens)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <PromptPlanPanel plan={promptPlan} />
      </main>
    </div>
  );
}
