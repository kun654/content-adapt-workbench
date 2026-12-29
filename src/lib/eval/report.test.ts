import { describe, expect, it } from "vitest";
import {
  buildEvalReport,
  formatEvalMarkdown,
  summarizeEvalResults,
} from "./report";
import type { EvalCaseResult } from "./types";

function caseResult(overrides: Partial<EvalCaseResult> = {}): EvalCaseResult {
  return {
    id: "case-a",
    name: "示例用例",
    description: "虚构描述",
    tags: ["tag"],
    status: "passed",
    durationMs: 120,
    steps: 2,
    promptTokens: 100,
    completionTokens: 40,
    totalCalls: 1,
    unpricedCalls: 1,
    costMicros: null,
    output: "完成",
    failures: [],
    toolCalls: [],
    approvals: [],
    ...overrides,
  };
}

describe("评测报告", () => {
  it("汇总通过率、平均步数、token、成本与耗时", () => {
    const summary = summarizeEvalResults([
      caseResult({ status: "passed", steps: 2, promptTokens: 100, completionTokens: 40, durationMs: 100, totalCalls: 1, unpricedCalls: 0, costMicros: 12345 }),
      caseResult({ id: "b", status: "failed", steps: 3, promptTokens: 50, completionTokens: 10, durationMs: 200, totalCalls: 2, unpricedCalls: 1, costMicros: 5000, failures: ["失败"] }),
      caseResult({ id: "c", status: "passed", steps: 1, promptTokens: 0, completionTokens: 0, durationMs: 50, totalCalls: 0, unpricedCalls: 0, costMicros: 0 }),
    ]);
    expect(summary).toEqual({
      total: 3,
      passed: 2,
      failed: 1,
      passRate: 0.67,
      avgSteps: 2,
      promptTokens: 150,
      completionTokens: 50,
      costMicros: 17345,
      unpricedCalls: 1,
      durationMs: 350,
      avgDurationMs: 117,
    });
  });

  it("全部调用未定价时总成本为 null，无调用时为 0", () => {
    expect(summarizeEvalResults([]).costMicros).toBe(0);
    expect(
      summarizeEvalResults([
        caseResult({ totalCalls: 2, unpricedCalls: 2, costMicros: null }),
      ]).costMicros,
    ).toBeNull();
  });

  it("Markdown 包含通过率、未定价成本、失败列表与 Judge 信息", () => {
    const report = buildEvalReport({
      results: [
        caseResult(),
        caseResult({
          id: "case-b",
          name: "失败用例",
          status: "failed",
          failures: ["期望 A，实际 B"],
        }),
      ],
      judge: {
        enabled: true,
        results: [
          { caseId: "case-a", status: "ok", score: 5, rationale: "很好" },
          { caseId: "case-b", status: "error", error: "模型未配置" },
        ],
      },
      generatedAt: new Date("2026-12-30T02:00:00.000Z"),
    });
    expect(report.summary.passRate).toBe(0.5);
    const markdown = formatEvalMarkdown(report);
    expect(markdown).toContain("# 评测报告");
    expect(markdown).toContain("- 生成时间：2026-12-30T02:00:00.000Z");
    expect(markdown).toContain("- 用例：2（通过 1 / 失败 1）");
    expect(markdown).toContain("- 通过率：50.0%");
    expect(markdown).toContain("- 成本：未定价（2 次调用未定价）");
    expect(markdown).toContain("- **case-b**（失败用例）：期望 A，实际 B");
    expect(markdown).toContain("LLM Judge：已启用（评分成功 1 / 2");
    expect(markdown).toContain("- case-a：5/5（很好）");
    expect(markdown).toContain("- case-b：失败：模型未配置");
  });

  it("默认关闭 Judge 与无失败时显示对应说明，并输出无匹配错误", () => {
    const okReport = buildEvalReport({
      results: [caseResult()],
      generatedAt: new Date("2026-12-30T02:00:00.000Z"),
    });
    const markdown = formatEvalMarkdown(okReport);
    expect(markdown).toContain("- LLM Judge：未启用（默认关闭）");
    expect(markdown).toContain("（无）");

    const errorReport = buildEvalReport({
      results: [],
      generatedAt: new Date("2026-12-30T02:00:00.000Z"),
      error: "没有匹配的评测用例",
    });
    const errorMarkdown = formatEvalMarkdown(errorReport);
    expect(errorMarkdown).toContain("- 错误：没有匹配的评测用例");
    expect(errorMarkdown).toContain("- 没有匹配的评测用例");
  });
});
