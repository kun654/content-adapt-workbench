import { getWeeklyReport } from "@/lib/report/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ reportId: string }> },
) {
  const { reportId } = await context.params;
  const report = await getWeeklyReport(reportId);
  if (!report) {
    return new Response("周报不存在", { status: 404 });
  }
  const safeStart = report.weekStart.replace(/[^0-9-]/g, "");
  const safeEnd = report.weekEnd.replace(/[^0-9-]/g, "");
  return new Response(report.contentMarkdown, {
    status: 200,
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="weekly-report-${safeStart}-${safeEnd}.md"`,
      "cache-control": "no-store",
    },
  });
}
