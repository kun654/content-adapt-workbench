import { judgeEvalCase } from "./judge";
import { buildEvalReport } from "./report";
import { runEvalCase } from "./runner";
import type { EvalCaseDefinition } from "./schema";
import type {
  EvalCaseResult,
  EvalJudgeResult,
  EvalReport,
} from "./types";
import type { ModelRuntime } from "@/lib/ai";

export type EvalSuiteOptions = {
  env?: NodeJS.ProcessEnv;
  baseTime?: Date;
  maxIterations?: number;
  judgeRuntime?: ModelRuntime;
  generatedAt?: Date;
};

export async function runEvalSuite(
  cases: readonly EvalCaseDefinition[],
  options: EvalSuiteOptions = {},
): Promise<EvalReport> {
  const env = options.env ?? process.env;
  const judgeEnabled = env.EVAL_JUDGE?.trim() === "1";
  const results: EvalCaseResult[] = [];
  const judgeResults: EvalJudgeResult[] = [];

  for (const item of cases) {
    const result = await runEvalCase(item, {
      env,
      baseTime: options.baseTime,
      maxIterations: options.maxIterations,
    });
    results.push(result);
    if (judgeEnabled) {
      judgeResults.push(
        await judgeEvalCase(
          {
            caseId: item.id,
            name: item.name,
            description: item.description,
            result,
          },
          { env, runtime: options.judgeRuntime },
        ),
      );
    }
  }

  return buildEvalReport({
    results,
    judge: { enabled: judgeEnabled, results: judgeResults },
    generatedAt: options.generatedAt ?? new Date(),
  });
}
