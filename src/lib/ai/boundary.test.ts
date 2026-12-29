import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const nonAgentRoots = [
  "src/lib/content",
  "src/lib/assets",
  "src/lib/publish",
  "src/lib/traffic",
  "src/lib/report",
  "src/lib/connector",
  "src/lib/projects",
  "src/lib/shared",
  "src/lib/db",
  "src/lib/skills",
  "src/lib/mcp",
  "src/lib/research",
  "src/lib/comments",
  "src/lib/review",
  "src/lib/data",
  "connector",
];

const forbiddenForNonAgent = [
  /from\s+["'][^"']*@\/lib\/ai/,
  /from\s+["'][^"']*@\/lib\/agent/,
  /from\s+["'][^"']*@\/lib\/workbench-ai/,
  /from\s+["'](?:@earendil-works\/)?pi-(?:agent|ai)(?:\/[^"']*)?["']/,
  /from\s+["'](?:openai|@anthropic-ai\/sdk|@google\/genai)(?:\/[^"']*)?["']/,
];

function listSourceFiles(target: string): string[] {
  const fullPath = path.join(process.cwd(), target);
  if (!fs.existsSync(fullPath)) return [];
  const stat = fs.statSync(fullPath);
  if (stat.isFile()) {
    return /\.(?:ts|tsx)$/.test(fullPath) ? [fullPath] : [];
  }
  return fs.readdirSync(fullPath, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(fullPath, entry.name);
    if (entry.isDirectory()) {
      return listSourceFiles(path.join(target, entry.name));
    }
    return /\.(?:ts|tsx)$/.test(entry.name) ? [entryPath] : [];
  });
}

describe("lib/ai 与非 Agent 模块解耦边界", () => {
  it("非 Agent 领域模块与连接器不 import lib/ai、lib/agent 或 pi/provider SDK", () => {
    const files = nonAgentRoots
      .flatMap(listSourceFiles)
      .filter((file) => !/\.test\.ts$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const name = path.relative(process.cwd(), file);
      for (const pattern of forbiddenForNonAgent) {
        expect(source, `${name} 不应匹配 ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it("lib/memory 生产代码不 import lib/agent、lib/ai 或 pi 包", () => {
    const files = listSourceFiles("src/lib/memory").filter(
      (file) => !/\.test\.ts$/.test(file),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const name = path.relative(process.cwd(), file);
      for (const pattern of forbiddenForNonAgent) {
        expect(source, `${name} 不应匹配 ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it("客户端组件不直接 import lib/ai 或模型 SDK（只能经 Server Action）", () => {
    const files = listSourceFiles("src/components");
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      if (!/^["']use client["'];/.test(source.trimStart())) continue;
      const name = path.relative(process.cwd(), file);
      expect(source, `${name} 不应引用 lib/ai`).not.toMatch(/from\s+["'][^"']*@\/lib\/ai/);
      expect(source, `${name} 不应引用 lib/workbench-ai`).not.toMatch(
        /from\s+["'][^"']*@\/lib\/workbench-ai/,
      );
      expect(source, `${name} 不应引用 pi 包`).not.toMatch(
        /from\s+["'](?:@earendil-works\/)?pi-(?:agent|ai)/,
      );
    }
  });
});
