import fs from "node:fs/promises";
import path from "node:path";
import { evalCaseSchema, type EvalCaseDefinition } from "./schema";
import type { EvalFilter } from "./types";

export async function loadEvalCases(
  directory = path.join(process.cwd(), "evals", "cases"),
): Promise<EvalCaseDefinition[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(directory);
  } catch {
    throw new Error(`无法读取评测用例目录：${directory}`);
  }
  const files = entries.filter((name) => name.endsWith(".json")).sort();
  if (files.length === 0) {
    throw new Error(`评测用例目录中没有 JSON 用例：${directory}`);
  }
  const cases: EvalCaseDefinition[] = [];
  const seen = new Map<string, string>();
  for (const file of files) {
    let raw: unknown;
    try {
      raw = JSON.parse(await fs.readFile(path.join(directory, file), "utf8"));
    } catch (error) {
      throw new Error(
        `评测用例 ${file} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const parsed = evalCaseSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.length ? `（${issue.path.join(".")}）` : "";
      throw new Error(`评测用例 ${file} 无效${where}：${issue?.message ?? "格式不合法"}`);
    }
    const existing = seen.get(parsed.data.id);
    if (existing) {
      throw new Error(`评测用例 id 重复：${parsed.data.id}（${existing} 与 ${file}）`);
    }
    seen.set(parsed.data.id, file);
    cases.push(parsed.data);
  }
  return cases;
}

export function filterEvalCases(
  cases: readonly EvalCaseDefinition[],
  filter: EvalFilter,
): EvalCaseDefinition[] {
  const ids = new Set(filter.caseIds ?? []);
  const tags = filter.tags ?? [];
  return cases.filter((item) => {
    if (ids.size > 0 && !ids.has(item.id)) return false;
    return tags.every((tag) => item.tags.includes(tag));
  });
}
