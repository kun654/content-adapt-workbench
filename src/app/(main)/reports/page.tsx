import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DATA_TABS } from "@/components/layout/nav";
import { CopyButton } from "@/components/publish/copy-button";
import { EnhancedReportButton } from "@/components/reports/enhanced-report-button";
import { GenerateReportButton } from "@/components/reports/generate-report-button";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { getWeeklyReport, listWeeklyReports } from "@/lib/report/service";
import {
  WEEKLY_REPORT_METHOD_LABELS,
  type WeeklyReportRecord,
} from "@/lib/report/types";
import { formatDateTime, formatWeekRangeLabel } from "@/lib/shared/format";
import { getWorkbenchAiAvailability } from "@/lib/workbench-ai/availability";


function friendlyReport(text: string): string {
  return text
    .replaceAll("确定性汇总", "规则汇总")
    .replaceAll("Agent 增强", "AI 增强")
    .replaceAll("Agent 生成", "AI 生成")
    .replaceAll("确定性", "规则");
}

function formatMetric(value: number): string {
  return value.toLocaleString("zh-CN");
}

export const metadata: Metadata = {
  title: "周报 · 创作工作台",
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string | string[] }>;
}) {
  const query = await searchParams;
  const [reports, aiAvailability] = await Promise.all([
    listWeeklyReports(20),
    getWorkbenchAiAvailability(),
  ]);
  const requestedId = typeof query.report === "string" ? query.report : "";

  let current: WeeklyReportRecord | null = null;
  if (requestedId) {
    current = await getWeeklyReport(requestedId);
  }
  if (!current && reports.length > 0) {
    current = await getWeeklyReport(reports[0].id);
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <PageHeader
          eyebrow="数据"
          title="周报"
          description="汇总本周发布排期、发布结果与流量，查看 AI 或规则生成的周报。"
        />

        <div className="flex flex-wrap items-start gap-2">
          <GenerateReportButton />
          <EnhancedReportButton availability={aiAvailability} />
        </div>

        <SectionTabs items={DATA_TABS} ariaLabel="数据导航" />

        {!current ? (
          <Card
            data-testid="report-empty"
            className="border-border bg-card"
          >
            <CardHeader>
              <CardTitle className="text-lg">还没有周报</CardTitle>
              <CardDescription>
                点击「生成本周周报」，把本周的发布排期、发布结果与流量记录汇总为一份周报。
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <Card
            data-testid="report-card"
            className="border-border bg-card"
          >
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <CardTitle className="text-lg">
                    <h2>
                      周报：{current.weekStart} 至 {current.weekEnd}
                    </h2>
                  </CardTitle>
                  <CardDescription>
                    {formatWeekRangeLabel(current.weekStart, current.weekEnd)} · 生成方式：
                    {WEEKLY_REPORT_METHOD_LABELS[current.generationMethod]} · 生成时间：
                    {formatDateTime(current.createdAt)}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CopyButton text={friendlyReport(current.contentMarkdown)} label="复制 Markdown" />
                  <Link
                    href={`/api/reports/${current.id}/markdown`}
                    download={`weekly-report-${current.weekStart}-${current.weekEnd}.md`}
                    data-testid="report-export-link"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    导出 Markdown
                  </Link>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p
                data-testid="report-data-note"
                className="rounded-[4px] border border-border bg-[var(--color-surface-muted)]/55 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground"
              >
                本周覆盖平台{" "}
                {current.summary.traffic.platforms.length -
                  current.summary.missingPlatforms.length}{" "}
                / {current.summary.traffic.platforms.length}；发布排期{" "}
                {current.summary.publish.scheduledCount} 条；流量来源：
                {current.summary.traffic.hasData
                  ? current.summary.traffic.sources
                      .map((source) => TRAFFIC_SOURCE_LABELS[source])
                      .join("、")
                  : "暂无流量数据"}
                。缺失平台与未同步提示见周报正文。
              </p>

              <div
                data-testid="report-summary-grid"
                className="grid grid-cols-2 border-y border-border py-3.5 sm:grid-cols-4"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-[22px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
                    {current.summary.traffic.hasData
                      ? formatMetric(current.summary.traffic.totals.views)
                      : "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">播放 / 阅读</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[22px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
                    {current.summary.traffic.hasData
                      ? formatMetric(current.summary.traffic.totals.interactions)
                      : "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    互动
                    {current.summary.traffic.hasData &&
                    current.summary.traffic.totals.views > 0
                      ? ` · 互动率 ${(
                          (current.summary.traffic.totals.interactions /
                            current.summary.traffic.totals.views) *
                          100
                        ).toFixed(1)}%`
                      : ""}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[22px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
                    {current.summary.traffic.hasData
                      ? `${current.summary.traffic.totals.followerDelta >= 0 ? "+" : ""}${formatMetric(current.summary.traffic.totals.followerDelta)}`
                      : "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">涨粉</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[22px] leading-tight font-bold tracking-[-0.02em] tabular-nums">
                    {current.summary.publish.publishedCount} 篇
                  </span>
                  <span className="text-xs text-muted-foreground">
                    已发布 / 排期 {current.summary.publish.scheduledCount} 条
                  </span>
                </div>
              </div>

              {current.summary.aiNarrative ? (
                <section
                  data-testid="report-ai-narrative"
                  className="flex flex-col gap-2"
                >
                  <h3 className="text-xs font-semibold tracking-[0.04em] text-muted-foreground">
                    AI 叙述
                  </h3>
                  <p className="border-l-2 border-[var(--color-brand)] bg-[var(--color-surface-muted)]/35 p-3 text-[13px] leading-relaxed whitespace-pre-wrap">
                    {current.summary.aiNarrative}
                  </p>
                </section>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="flex flex-col gap-2" data-testid="report-highlights">
                  <h3 className="text-xs font-semibold tracking-[0.04em] text-muted-foreground">
                    本周亮点
                  </h3>
                  {current.summary.notes.length === 0 ? (
                    <p className="border border-dashed border-border p-3 text-xs text-muted-foreground">
                      本周暂无亮点记录。
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {current.summary.notes.map((note, index) => (
                        <li
                          key={`${index}-${note}`}
                          data-testid="report-highlight-item"
                          className="flex items-start gap-2.5 border border-border bg-[var(--color-surface-muted)]/35 p-3 text-[13px] leading-relaxed"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-[2px] bg-[var(--color-brand-soft)] text-[10px] font-bold text-[var(--color-brand-ink)] tabular-nums"
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0 break-words">{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="flex flex-col gap-2" data-testid="report-suggestions">
                  <h3 className="text-xs font-semibold tracking-[0.04em] text-muted-foreground">
                    下周建议
                  </h3>
                  {current.summary.suggestions.length === 0 &&
                  (current.summary.aiSuggestions?.length ?? 0) === 0 ? (
                    <p className="border border-dashed border-border p-3 text-xs text-muted-foreground">
                      本周暂无建议。
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {current.summary.suggestions.map((suggestion, index) => (
                        <li
                          key={`${index}-${suggestion}`}
                          data-testid="report-suggestion-item"
                          className="flex items-start gap-2.5 border border-border bg-[var(--color-surface-muted)]/35 p-3 text-[13px] leading-relaxed"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-[2px] bg-[var(--color-brand-soft)] text-[10px] font-bold text-[var(--color-brand-ink)] tabular-nums"
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0 break-words">{suggestion}</span>
                        </li>
                      ))}
                      {(current.summary.aiSuggestions ?? []).map((suggestion, index) => (
                        <li
                          key={`ai-${index}-${suggestion}`}
                          data-testid="report-ai-suggestion-item"
                          className="flex items-start gap-2.5 border border-border bg-card p-3 text-[13px] leading-relaxed"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-[2px] bg-[var(--color-brand)] text-[10px] font-bold text-primary-foreground"
                          >
                            AI
                          </span>
                          <span className="min-w-0 break-words">{suggestion}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <details
                data-testid="report-raw"
                className="group border-t border-border pt-3"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-sm font-semibold marker:hidden">
                  <span>原始 Markdown</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    点击展开或折叠
                  </span>
                </summary>
                <pre
                  data-testid="report-markdown"
                  className="mt-3 max-h-[600px] overflow-auto rounded-[4px] border border-border bg-[var(--color-surface-muted)]/45 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
                >
                  {friendlyReport(current.contentMarkdown)}
                </pre>
              </details>
            </CardContent>
          </Card>
        )}

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">
              <h2>历史周报</h2>
            </CardTitle>
            <CardDescription>
              每次手动生成都会保存一条记录，相同数据重复生成会得到相同内容。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {reports.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无历史周报。</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {reports.map((report) => {
                  const isCurrent = current?.id === report.id;
                  return (
                    <li
                      key={report.id}
                      data-testid={`report-history-item-${report.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/45 px-3.5 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {report.weekStart} 至 {report.weekEnd}
                          {isCurrent ? (
                            <span className="ml-2 rounded-[3px] bg-[var(--color-brand-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-brand-ink)]">
                              当前查看
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {WEEKLY_REPORT_METHOD_LABELS[report.generationMethod]} ·{" "}
                          {formatDateTime(report.createdAt)}
                        </p>
                      </div>
                      <Link
                        href={`/reports?report=${report.id}`}
                        className="text-sm text-[var(--color-brand-ink)] hover:underline"
                      >
                        查看
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
