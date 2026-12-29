import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const tempRoots: string[] = [];

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("Worker 启动入口", () => {
  it("openai-compatible 配置缺失时输出中文错误并以非零状态退出，不创建数据库", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "workbench-worker-cli-"));
    tempRoots.push(tempRoot);
    const dbPath = path.join(tempRoot, "workbench.db");
    const result = spawnSync(
      process.execPath,
      [path.join(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs"), "src/worker.ts"],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          MODEL_PROVIDER: "openai-compatible",
          OPENAI_BASE_URL: "",
          OPENAI_API_KEY: "",
          MODEL_NAME: "",
          DATABASE_PATH: dbPath,
        },
        encoding: "utf8",
        timeout: 20_000,
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("模型配置错误");
    expect(result.stderr).toContain("OPENAI_BASE_URL");
    expect(result.stderr).not.toContain("OPENAI_API_KEY=");
    expect(fs.existsSync(dbPath)).toBe(false);
  }, 20_000);
});
