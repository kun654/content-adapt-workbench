import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const roots = [
  "src/lib/publish",
  "src/app/actions/publish.ts",
  "src/app/(main)/calendar",
  "src/components/publish",
];

const forbidden = [
  /from\s+["'][^"']*@\/lib\/agent/,
  /from\s+["'][^"']*@\/lib\/ai/,
  /from\s+["'](?:@mariozechner\/)?pi-(?:agent|ai)/,
  /from\s+["'](?:openai|@anthropic-ai\/sdk)/,
];

function listSourceFiles(target: string): string[] {
  const fullPath = path.join(process.cwd(), target);
  const stat = fs.statSync(fullPath);
  if (stat.isFile()) {
    return fullPath.endsWith(".ts") || fullPath.endsWith(".tsx") ? [fullPath] : [];
  }
  return fs.readdirSync(fullPath, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(fullPath, entry.name);
    if (entry.isDirectory()) {
      return listSourceFiles(path.join(target, entry.name));
    }
    if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts")
    ) {
      return [entryPath];
    }
    return [];
  });
}

describe("发布模块与 Agent 解耦", () => {
  it("publish 服务、日历页面、组件与 Server Actions 不依赖 Agent 或模型包", () => {
    const files = roots.flatMap(listSourceFiles);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      for (const pattern of forbidden) {
        expect(source, `${path.relative(process.cwd(), file)} 不应引用 ${pattern}`).not.toMatch(
          pattern,
        );
      }
    }
  });
});
