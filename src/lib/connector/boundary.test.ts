import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const connectorRoots = [
  "connector",
  "src/lib/connector",
  "src/app/api/connector",
  "src/app/actions/connector.ts",
  "src/app/(main)/settings/connections",
  "src/components/connector",
];

const forbiddenAgentImports = [
  /from\s+["'][^"']*@\/lib\/agent/,
  /from\s+["'][^"']*@\/lib\/ai/,
  /from\s+["'](?:@mariozechner\/)?pi-(?:agent|ai)/,
  /from\s+["'](?:openai|@anthropic-ai\/sdk)/,
];

const bannedCopy = [/自动发布/, /一键分发/, /绝不封号/];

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

describe("连接器与 Agent / Next 构建解耦边界", () => {
  it("连接器、工作台连接器模块、API、页面与 Actions 不依赖 Agent 或模型包", () => {
    const files = connectorRoots.flatMap(listSourceFiles);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      for (const pattern of forbiddenAgentImports) {
        expect(source, `${path.relative(process.cwd(), file)} 不应引用 ${pattern}`).not.toMatch(
          pattern,
        );
      }
    }
  });

  it("connector/ 独立运行：不引用 Next、@/ 别名或工作台数据库", () => {
    for (const file of listSourceFiles("connector")) {
      const source = fs.readFileSync(file, "utf8");
      const name = path.relative(process.cwd(), file);
      expect(source, `${name} 不应引用 Next`).not.toMatch(/from\s+["']next(?:\/[^"']*)?["']/);
      expect(source, `${name} 不应引用 @/ 别名`).not.toMatch(/from\s+["']@\//);
      expect(source, `${name} 不应引用 src/`).not.toMatch(/from\s+["'](?:\.\.\/)+src\//);
      expect(source, `${name} 不应直接访问工作台数据库`).not.toMatch(
        /from\s+["'](?:better-sqlite3|drizzle-orm)/,
      );
    }
  });

  it("Playwright 不进入 Next 构建（src/ 不引用 playwright）", () => {
    const files = listSourceFiles("src");
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      expect(
        source,
        `${path.relative(process.cwd(), file)} 不应引用 playwright`,
      ).not.toMatch(/from\s+["'](?:playwright|@playwright\/test)(?:\/[^"']*)?["']/);
    }
  });

  it("风险确认状态不进入工作台数据库 schema / 迁移，连接器文案不含夸大承诺", () => {
    const schemaSource = fs.readFileSync(
      path.join(process.cwd(), "src/lib/db/schema.ts"),
      "utf8",
    );
    expect(schemaSource).not.toMatch(/riskAccepted|risk_accepted|cookie/i);
    const migrationFiles = fs
      .readdirSync(path.join(process.cwd(), "drizzle"))
      .filter((name) => name.endsWith(".sql"));
    for (const migration of migrationFiles) {
      const sql = fs.readFileSync(path.join(process.cwd(), "drizzle", migration), "utf8");
      expect(sql, migration).not.toMatch(/riskAccepted|risk_accepted|cookie/i);
    }

    const copyFiles = [
      ...listSourceFiles("connector"),
      ...listSourceFiles("src/app/(main)/settings/connections"),
      ...listSourceFiles("src/components/connector"),
      ...listSourceFiles("src/app/actions/connector.ts"),
    ];
    for (const file of copyFiles) {
      const source = fs.readFileSync(file, "utf8");
      for (const pattern of bannedCopy) {
        expect(source, `${path.relative(process.cwd(), file)} 不应出现 ${pattern}`).not.toMatch(
          pattern,
        );
      }
    }
  });
});
