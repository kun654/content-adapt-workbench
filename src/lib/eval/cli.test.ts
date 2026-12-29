import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseEvalArgs, runEvalCli } from "./cli";
import { evalCaseSchema, type EvalCaseDefinition } from "./schema";

const tempRoots: string[] = [];

afterEach(async () => {
  for (const root of tempRoots.splice(0)) {
    await fs.rm(root, { recursive: true, force: true });
  }
});

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-eval-cli-"));
  tempRoots.push(dir);
  return dir;
}

function passingCase(id: string, tags: string[] = []): EvalCaseDefinition {
  return evalCaseSchema.parse({
    id,
    name: `通过用例 ${id}`,
    description: "虚构 CLI 测试用例",
    tags,
    input: "你好",
    script: [{ type: "text", text: `完成 ${id}` }],
    expected: { runStatus: "done", outputIncludes: [`完成 ${id}`] },
  });
}

function failingCase(id: string, tags: string[] = []): EvalCaseDefinition {
  return evalCaseSchema.parse({
    id,
    name: `失败用例 ${id}`,
    description: "虚构 CLI 测试用例",
    tags,
    input: "你好",
    script: [{ type: "text", text: "实际输出" }],
    expected: { runStatus: "done", outputIncludes: ["不会出现"] },
  });
}

describe("评测 CLI 参数解析", () => {
  it("解析 --case、--tag、--out-dir 的重复与等号形式", () => {
    expect(
      parseEvalArgs([
        "--case",
        "a,b",
        "--case=c",
        "--tag",
        "skill",
        "--tag=prompt-plan,memory",
        "--out-dir",
        "reports",
      ]),
    ).toEqual({
      caseIds: ["a", "b", "c"],
      tags: ["skill", "prompt-plan", "memory"],
      outDir: "reports",
    });
    expect(parseEvalArgs(["--out-dir=custom/out"])).toEqual({
      caseIds: [],
      tags: [],
      outDir: "custom/out",
    });
  });

  it("缺少参数值或未知参数时抛错", () => {
    expect(() => parseEvalArgs(["--case"])).toThrow(/缺少值/);
    expect(() => parseEvalArgs(["--unknown"])).toThrow(/未知参数/);
  });
});

describe("评测 CLI 运行与退出码", () => {
  it("全部通过时退出码为 0 并写出 JSON/Markdown 报告", async () => {
    const cwd = await makeTempDir();
    const result = await runEvalCli({
      argv: ["--out-dir", "custom-out"],
      env: { NODE_ENV: "test" },
      cwd,
      cases: [passingCase("p1", ["smoke"])],
      now: () => new Date("2026-12-30T02:00:00.000Z"),
    });
    expect(result.exitCode).toBe(0);
    expect(result.report.summary).toMatchObject({ total: 1, passed: 1, failed: 0 });
    expect(result.report.judge).toEqual({ enabled: false, results: [] });
    expect(result.jsonPath).toBe(path.join(cwd, "custom-out", "eval-report.json"));
    expect(result.markdownPath).toBe(path.join(cwd, "custom-out", "eval-report.md"));
    const json = JSON.parse(await fs.readFile(result.jsonPath, "utf8")) as {
      summary: { passed: number };
      cases: Array<{ id: string; status: string }>;
    };
    expect(json.summary.passed).toBe(1);
    expect(json.cases).toEqual([
      expect.objectContaining({ id: "p1", status: "passed" }),
    ]);
    const markdown = await fs.readFile(result.markdownPath, "utf8");
    expect(markdown).toContain("- 通过率：100.0%");
    expect(markdown).toContain("| p1 | smoke | 通过 |");
  }, 20_000);

  it("存在失败用例时退出码为 1 且默认写入 .tmp", async () => {
    const cwd = await makeTempDir();
    const result = await runEvalCli({
      env: { NODE_ENV: "test" },
      cwd,
      cases: [passingCase("p1"), failingCase("f1")],
    });
    expect(result.exitCode).toBe(1);
    expect(result.report.summary).toMatchObject({ total: 2, passed: 1, failed: 1 });
    expect(result.jsonPath).toBe(path.join(cwd, ".tmp", "eval-report.json"));
    const markdown = await fs.readFile(result.markdownPath, "utf8");
    expect(markdown).toContain("- **f1**（失败用例 f1）：最终输出应包含「不会出现」");
  }, 20_000);

  it("支持 --case 与 --tag 筛选，无匹配时退出码为 1", async () => {
    const cwd = await makeTempDir();
    const cases = [
      passingCase("p-skill", ["skill", "prompt-plan"]),
      passingCase("p-report", ["report"]),
      failingCase("f-skill", ["skill"]),
    ];
    const byCase = await runEvalCli({
      argv: ["--case", "p-skill"],
      env: { NODE_ENV: "test" },
      cwd,
      cases,
    });
    expect(byCase.exitCode).toBe(0);
    expect(byCase.report.cases.map((item) => item.id)).toEqual(["p-skill"]);

    const byTag = await runEvalCli({
      argv: ["--tag", "report"],
      env: { NODE_ENV: "test" },
      cwd,
      cases,
    });
    expect(byTag.exitCode).toBe(0);
    expect(byTag.report.cases.map((item) => item.id)).toEqual(["p-report"]);

    const unmatched = await runEvalCli({
      argv: ["--case", "missing"],
      env: { NODE_ENV: "test" },
      cwd,
      cases,
    });
    expect(unmatched.exitCode).toBe(1);
    expect(unmatched.report.error).toBe("没有匹配的评测用例");
    const markdown = await fs.readFile(unmatched.markdownPath, "utf8");
    expect(markdown).toContain("- 错误：没有匹配的评测用例");
  }, 20_000);

  it("EVAL_JUDGE=1 时 Judge 未配置只记录错误，不改变确定性用例退出码", async () => {
    const cwd = await makeTempDir();
    const result = await runEvalCli({
      argv: ["--case", "p1"],
      env: {
        NODE_ENV: "test",
        EVAL_JUDGE: "1",
        MODEL_PROVIDER: "openai-compatible",
        OPENAI_BASE_URL: "",
        OPENAI_API_KEY: "",
        MODEL_NAME: "",
      },
      cwd,
      cases: [passingCase("p1")],
    });
    expect(result.exitCode).toBe(0);
    expect(result.report.summary).toMatchObject({ passed: 1, failed: 0 });
    expect(result.report.judge.enabled).toBe(true);
    expect(result.report.judge.results).toHaveLength(1);
    expect(result.report.judge.results[0]).toMatchObject({
      caseId: "p1",
      status: "error",
    });
    expect(result.report.judge.results[0]?.error).toBeTruthy();
  }, 20_000);
});
