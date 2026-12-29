import { formatMicrosUsd } from "@/lib/observability/pricing";
import type {
  EvalCaseResult,
  EvalJudgeResult,
  EvalJudgeSummary,
  EvalReport,
  EvalReportSummary,
} from "./types";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function summarizeEvalResults(results: readonly EvalCaseResult[]): EvalReportSummary {
  const total = results.length;
  const passed = results.filter((item) => item.status === "passed").length;
  const failed = total - passed;
  const steps = results.reduce((sum, item) => sum + item.steps, 0);
  const promptTokens = results.reduce((sum, item) => sum + item.promptTokens, 0);
  const completionTokens = results.reduce((sum, item) => sum + item.completionTokens, 0);
  const durationMs = results.reduce((sum, item) => sum + item.durationMs, 0);
  const unpricedCalls = results.reduce((sum, item) => sum + item.unpricedCalls, 0);
  const totalCalls = results.reduce((sum, item) => sum + item.totalCalls, 0);
  const priced = results.filter((item) => item.costMicros !== null);
  const pricedCost = priced.reduce((sum, item) => sum + (item.costMicros ?? 0), 0);
  const costMicros =
    totalCalls === 0 ? 0 : unpricedCalls === totalCalls ? null : pricedCost;
  return {
    total,
    passed,
    failed,
    passRate: total === 0 ? 0 : round2(passed / total),
    avgSteps: total === 0 ? 0 : round2(steps / total),
    promptTokens,
    completionTokens,
    costMicros,
    unpricedCalls,
    durationMs,
    avgDurationMs: total === 0 ? 0 : Math.round(durationMs / total),
  };
}

export function buildEvalReport(input: {
  results: EvalCaseResult[];
  judge?: EvalJudgeSummary;
  generatedAt: Date;
  error?: string;
}): EvalReport {
  const report: EvalReport = {
    generatedAt: input.generatedAt.toISOString(),
    summary: summarizeEvalResults(input.results),
    cases: input.results,
    judge: input.judge ?? { enabled: false, results: [] },
  };
  if (input.error) report.error = input.error;
  return report;
}

function formatCost(result: Pick<EvalCaseResult, "costMicros" | "unpricedCalls">): string {
  if (result.costMicros === null) {
    return `未定价（${result.unpricedCalls} 次调用未定价）`;
  }
  const base = formatMicrosUsd(result.costMicros);
  return result.unpricedCalls > 0 ? `${base}（另有 ${result.unpricedCalls} 次未定价调用）` : base;
}

function formatJudgeScore(result: EvalJudgeResult): string {
  if (result.status === "ok") {
    return `${result.score}/5${result.rationale ? `（${result.rationale}）` : ""}`;
  }
  if (result.status === "skipped") return `跳过${result.error ? `：${result.error}` : ""}`;
  return `失败${result.error ? `：${result.error}` : ""}`;
}

export function formatEvalMarkdown(report: EvalReport): string {
  const lines: string[] = [];
  const { summary } = report;
  lines.push("# 评测报告");
  lines.push("");
  lines.push(`- 生成时间：${report.generatedAt}`);
  if (report.error) lines.push(`- 错误：${report.error}`);
  lines.push(`- 用例：${summary.total}（通过 ${summary.passed} / 失败 ${summary.failed}）`);
  lines.push(`- 通过率：${(summary.passRate * 100).toFixed(1)}%`);
  lines.push(`- 平均步数：${summary.avgSteps}`);
  lines.push(
    `- Token：prompt ${summary.promptTokens} / completion ${summary.completionTokens}`,
  );
  lines.push(`- 成本：${formatCost(summary)}`);
  lines.push(`- 耗时：总 ${summary.durationMs} ms / 平均 ${summary.avgDurationMs} ms`);
  if (report.judge.enabled) {
    const scored = report.judge.results.filter((item) => item.status === "ok").length;
    lines.push(
      `- LLM Judge：已启用（评分成功 ${scored} / ${report.judge.results.length}，不影响确定性用例退出码）`,
    );
  } else {
    lines.push("- LLM Judge：未启用（默认关闭）");
  }
  lines.push("");
  lines.push("## 失败用例");
  lines.push("");
  const failed = report.cases.filter((item) => item.status === "failed");
  if (report.error && report.cases.length === 0) {
    lines.push(`- ${report.error}`);
  } else if (failed.length === 0) {
    lines.push("（无）");
  } else {
    for (const item of failed) {
      lines.push(`- **${item.id}**（${item.name}）：${item.failures.join("；") || "未满足期望"}`);
    }
  }
  lines.push("");
  lines.push("## 用例明细");
  lines.push("");
  lines.push("| 用例 | 标签 | 结果 | 步数 | Token（prompt/completion） | 成本 | 耗时 |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const item of report.cases) {
    const resultLabel = item.status === "passed" ? "通过" : "失败";
    lines.push(
      `| ${item.id} | ${item.tags.join(", ") || "-"} | ${resultLabel} | ${item.steps} | ${item.promptTokens}/${item.completionTokens} | ${formatCost(item)} | ${item.durationMs} ms |`,
    );
  }
  if (report.judge.enabled && report.judge.results.length > 0) {
    lines.push("");
    lines.push("## LLM Judge");
    lines.push("");
    for (const item of report.judge.results) {
      lines.push(`- ${item.caseId}：${formatJudgeScore(item)}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}
