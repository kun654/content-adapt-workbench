import { describe, expect, it } from "vitest";
import { createFakeModelRuntime, fauxAssistantMessage } from "@/lib/ai";
import { judgeEvalCase } from "./judge";
import type { EvalCaseResult } from "./types";

function caseResult(output: string): EvalCaseResult {
  return {
    id: "judge-case",
    name: "Judge 示例",
    description: "虚构用例描述",
    tags: [],
    status: "passed",
    durationMs: 1,
    steps: 1,
    promptTokens: 0,
    completionTokens: 0,
    totalCalls: 0,
    unpricedCalls: 0,
    costMicros: 0,
    output,
    failures: [],
    toolCalls: [],
    approvals: [],
  };
}

describe("可选 LLM Judge", () => {
  it("无最终输出时跳过评分", async () => {
    const result = await judgeEvalCase(
      { caseId: "c1", name: "空输出", description: "描述", result: caseResult("   ") },
      { env: { NODE_ENV: "test" } },
    );
    expect(result).toEqual({ caseId: "c1", status: "skipped", error: "无最终输出可评分" });
  });

  it("使用注入的假运行时返回评分与理由", async () => {
    const runtime = createFakeModelRuntime({
      respond: () =>
        fauxAssistantMessage(JSON.stringify({ score: 4, rationale: "满足目标且边界清楚" })),
    });
    const result = await judgeEvalCase(
      {
        caseId: "c2",
        name: "评分",
        description: "描述",
        result: caseResult("已按要求完成，未执行未授权写入。"),
      },
      { env: { NODE_ENV: "test" }, runtime },
    );
    expect(result).toEqual({
      caseId: "c2",
      status: "ok",
      score: 4,
      rationale: "满足目标且边界清楚",
    });
  });

  it("Judge 调用失败时记录脱敏错误", async () => {
    const runtime = createFakeModelRuntime({
      respond: () => {
        throw new Error("调用失败，密钥 super-secret-value 与 sk-abc123456789");
      },
    });
    const result = await judgeEvalCase(
      {
        caseId: "c3",
        name: "失败",
        description: "描述",
        result: caseResult("完成"),
      },
      { env: { NODE_ENV: "test", OPENAI_API_KEY: "super-secret-value" }, runtime },
    );
    expect(result.caseId).toBe("c3");
    expect(result.status).toBe("error");
    expect(result.error).toBeTruthy();
    expect(result.error).not.toContain("super-secret-value");
    expect(result.error).not.toContain("sk-abc123456789");
  });
});
