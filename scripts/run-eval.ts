import { runEvalCli } from "@/lib/eval";

async function main(): Promise<void> {
  try {
    const result = await runEvalCli({ argv: process.argv.slice(2) });
    const summary = result.report.summary;
    if (result.report.error) {
      console.error(result.report.error);
    }
    console.log(
      `评测完成：${summary.passed}/${summary.total} 通过（失败 ${summary.failed}，通过率 ${(summary.passRate * 100).toFixed(1)}%），报告：${result.jsonPath}、${result.markdownPath}`,
    );
    for (const item of result.report.cases) {
      if (item.status === "failed") {
        console.error(`- ${item.id}：${item.failures.join("；")}`);
      }
    }
    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

void main();
