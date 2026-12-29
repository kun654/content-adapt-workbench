import fs from "node:fs/promises";
import path from "node:path";
import type { ModelRuntime } from "@/lib/ai";
import { loadEvalCases, filterEvalCases } from "./cases";
import { buildEvalReport, formatEvalMarkdown } from "./report";
import type { EvalCaseDefinition } from "./schema";
import { runEvalSuite } from "./suite";
import type { EvalReport } from "./types";

export type EvalCliArgs = {
  caseIds: string[];
  tags: string[];
  outDir?: string;
};

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function parseEvalArgs(argv: readonly string[]): EvalCliArgs {
  const result: EvalCliArgs = { caseIds: [], tags: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    const readValue = (): string => {
      const inline = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : "";
      if (inline) return inline;
      const next = argv[index + 1];
      if (next === undefined) throw new Error(`参数 ${arg} 缺少值`);
      index += 1;
      return next;
    };
    const flag = arg.includes("=") ? arg.slice(0, arg.indexOf("=")) : arg;
    if (flag === "--case") {
      result.caseIds.push(...splitList(readValue()));
    } else if (flag === "--tag") {
      result.tags.push(...splitList(readValue()));
    } else if (flag === "--out-dir") {
      result.outDir = readValue();
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return result;
}

export type RunEvalCliOptions = {
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  casesDir?: string;
  cases?: readonly EvalCaseDefinition[];
  judgeRuntime?: ModelRuntime;
  now?: () => Date;
  writeFiles?: boolean;
};

export async function runEvalCli(options: RunEvalCliOptions = {}): Promise<{
  exitCode: number;
  report: EvalReport;
  jsonPath: string;
  markdownPath: string;
}> {
  const argv = options.argv ?? process.argv.slice(2);
  const args = parseEvalArgs(argv);
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const generatedAt = options.now?.() ?? new Date();
  const cases =
    options.cases ??
    (await loadEvalCases(options.casesDir ?? path.join(cwd, "evals", "cases")));
  const selected = filterEvalCases(cases, {
    caseIds: args.caseIds,
    tags: args.tags,
  });

  let report: EvalReport;
  if (selected.length === 0) {
    report = buildEvalReport({
      results: [],
      judge: { enabled: env.EVAL_JUDGE?.trim() === "1", results: [] },
      generatedAt,
      error: "没有匹配的评测用例",
    });
  } else {
    report = await runEvalSuite(selected, {
      env,
      judgeRuntime: options.judgeRuntime,
      generatedAt,
    });
  }

  const outDir = path.resolve(cwd, args.outDir ?? ".tmp");
  const jsonPath = path.join(outDir, "eval-report.json");
  const markdownPath = path.join(outDir, "eval-report.md");
  if (options.writeFiles !== false) {
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    await fs.writeFile(markdownPath, formatEvalMarkdown(report), "utf8");
  }
  const exitCode = selected.length === 0 || report.summary.failed > 0 ? 1 : 0;
  return { exitCode, report, jsonPath, markdownPath };
}
