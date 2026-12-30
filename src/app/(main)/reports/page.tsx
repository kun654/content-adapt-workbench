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
    .replaceAll("回执", "发布结果")
    .replaceAll("确定性汇总", "规则汇总")
    .replaceAll("Agent 增强", "AI 增强")
    .replaceAll("Agent 生成", "AI 生成")
    .replaceAll("确定性", "规则");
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
      <main className="motion-rise-in mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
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
            className="border-border/70 bg-card/95"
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
            className="border-border/70 bg-card/95"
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
                className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/55 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground"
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
              <pre
                data-testid="report-markdown"
                className="max-h-[600px] overflow-auto rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
              >
                {friendlyReport(current.contentMarkdown)}
              </pre>
            </CardContent>
          </Card>
        )}

        <Card className="border-border/70 bg-card/95">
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
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/45 px-3.5 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {report.weekStart} 至 {report.weekEnd}
                          {isCurrent ? (
                            <span className="ml-2 rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-brand-ink)]">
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
