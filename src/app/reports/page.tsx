import type { Metadata } from "next";
import Link from "next/link";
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
import { SiteHeader } from "@/components/ui/site-header";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { getWeeklyReport, listWeeklyReports } from "@/lib/report/service";
import {
  WEEKLY_REPORT_METHOD_LABELS,
  type WeeklyReportRecord,
} from "@/lib/report/types";
import { formatDateTime, formatWeekRangeLabel } from "@/lib/shared/format";
import { getWorkbenchAiAvailability } from "@/lib/workbench-ai/availability";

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
      <SiteHeader active="reports" />

      <main className="motion-rise-in mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-2">
            <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[32px] sm:leading-[38px]">
              周报
            </h1>
            <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              基础周报由确定性汇总生成（不调用模型），包含本周发布与回执、流量汇总、表现最好内容、数据缺失提示与基础待办建议；生成后保存在本地，刷新后仍在。
            </p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <GenerateReportButton />
            <EnhancedReportButton availability={aiAvailability} />
          </div>
        </div>

        {!current ? (
          <Card
            data-testid="report-empty"
            className="border-border/70 bg-card/95"
          >
            <CardHeader>
              <CardTitle className="text-lg">还没有周报</CardTitle>
              <CardDescription>
                点击「生成本周周报」，将当前本周的发布排期、回执与流量记录汇总为一份 Markdown 周报。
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
                  <CopyButton text={current.contentMarkdown} label="复制 Markdown" />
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
                className="max-h-[600px] overflow-auto rounded-[16px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
              >
                {current.contentMarkdown}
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
              每次手动生成都会保存一条记录；相同数据重复生成会得到相同的确定性内容。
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
                            <span className="ml-2 rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-brand-ink)]">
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
