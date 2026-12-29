import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const roots = [
  "src/lib/traffic",
  "src/lib/report",
  "src/app/(main)/reports",
  "src/app/(main)/settings/data",
  "src/app/actions/traffic.ts",
  "src/app/actions/reports.ts",
  "src/app/api/reports",
  "src/components/dashboard",
  "src/components/data",
  "src/components/reports",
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

describe("流量、周报与仪表盘与 Agent / Next 构建解耦", () => {
  it("traffic/report 模块、页面、组件与 Actions 不依赖 Agent、模型 SDK 或 Playwright", () => {
    const files = roots.flatMap(listSourceFiles);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const name = path.relative(process.cwd(), file);
      for (const pattern of forbiddenAgentImports) {
        expect(source, `${name} 不应引用 ${pattern}`).not.toMatch(pattern);
      }
      expect(source, `${name} 不应引用 Playwright`).not.toMatch(
        /from\s+["'](?:playwright|@playwright\/test)(?:\/[^"']*)?["']/,
      );
    }
  });

  it("页面、组件与流量/周报模块不引入真实浏览器自动化，也不直接引用 connector/ 目录进程代码", () => {
    const files = [
      ...listSourceFiles("src/app/(main)/reports"),
      ...listSourceFiles("src/app/(main)/settings/data"),
      ...listSourceFiles("src/components/dashboard"),
      ...listSourceFiles("src/components/data"),
      ...listSourceFiles("src/components/reports"),
      ...listSourceFiles("src/lib/traffic"),
      ...listSourceFiles("src/lib/report"),
    ];
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const name = path.relative(process.cwd(), file);
      expect(source, `${name} 不应引用 connector/ 目录进程代码`).not.toMatch(
        /from\s+["'](?:\.\.\/)+connector\//,
      );
      expect(source, `${name} 不应直接引用浏览自动化`).not.toMatch(
        /from\s+["'](?:playwright|playwright-core|puppeteer)/,
      );
    }
    for (const file of [
      ...listSourceFiles("src/lib/traffic"),
      ...listSourceFiles("src/lib/report"),
    ]) {
      const source = fs.readFileSync(file, "utf8");
      const name = path.relative(process.cwd(), file);
      expect(source, `${name} 不应直接调用连接器 HTTP client`).not.toMatch(
        /from\s+["']@\/lib\/connector\/client/,
      );
    }
  });

  it("新增页面与文案不使用夸大承诺，周报/演示数据标注来源", () => {
    const files = roots.flatMap(listSourceFiles);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      for (const pattern of bannedCopy) {
        expect(source, `${path.relative(process.cwd(), file)} 不应出现 ${pattern}`).not.toMatch(
          pattern,
        );
      }
    }
    const reportSource = fs.readFileSync(
      path.join(process.cwd(), "src/lib/report/weekly-report.ts"),
      "utf8",
    );
    expect(reportSource).toMatch(/不调用模型/);
    expect(reportSource).toContain("source=demo");
  });

  it("周报内容在服务端确定性生成并落库 weekly_reports，不依赖 Worker 或模型环境变量", () => {
    const serviceSource = fs.readFileSync(
      path.join(process.cwd(), "src/lib/report/service.ts"),
      "utf8",
    );
    expect(serviceSource).toMatch(/weeklyReports/);
    expect(serviceSource).toMatch(/generationMethod:\s*"manual"/);
    expect(serviceSource).not.toMatch(/OPENAI_API_KEY|ANTHROPIC_API_KEY|PI_/);
    expect(serviceSource).not.toMatch(/from\s+["']@\/lib\/worker/);
  });
});
