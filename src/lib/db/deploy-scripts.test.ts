import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Sqlite from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";

const tempRoots: string[] = [];

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function runScript(
  script: string,
  args: string[],
  env: Record<string, string>,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(process.cwd(), script), ...args], {
      cwd: process.cwd(),
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`脚本超时：${script}`));
    }, 25_000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

describe("数据库部署脚本", () => {
  it("多个进程并发执行迁移脚本时安全完成且只记录一次迁移", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "workbench-migrate-"));
    tempRoots.push(tempRoot);
    const dbPath = path.join(tempRoot, "workbench.db");
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        runScript("scripts/db/migrate.mjs", [], { DATABASE_PATH: dbPath }),
      ),
    );
    for (const result of results) {
      expect(result.code, result.stderr).toBe(0);
      expect(result.stdout).toContain("数据库迁移完成");
    }
    expect(fs.existsSync(`${dbPath}.migrate.lock`)).toBe(false);

    const migrationCount = fs
      .readdirSync(path.join(process.cwd(), "drizzle"))
      .filter((name) => name.endsWith(".sql")).length;
    const sqlite = new Sqlite(dbPath, { readonly: true });
    try {
      const row = sqlite
        .prepare("SELECT COUNT(*) AS count FROM __drizzle_migrations")
        .get() as { count: number };
      expect(row.count).toBe(migrationCount);
      const projectTable = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'content_projects'")
        .get();
      expect(projectTable).toBeDefined();
    } finally {
      sqlite.close();
    }
  }, 30_000);

  it("备份脚本默认写入数据库同目录下 backups 并生成可读备份", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "workbench-backup-"));
    tempRoots.push(tempRoot);
    const dbPath = path.join(tempRoot, "workbench.db");
    const migrate = await runScript("scripts/db/migrate.mjs", [], { DATABASE_PATH: dbPath });
    expect(migrate.code, migrate.stderr).toBe(0);

    const backup = await runScript("scripts/db/backup.mjs", [], { DATABASE_PATH: dbPath });
    expect(backup.code, backup.stderr).toBe(0);
    expect(backup.stdout).toContain("数据库备份完成");

    const backupDir = path.join(tempRoot, "backups");
    const files = fs.readdirSync(backupDir).filter((name) => name.endsWith(".db"));
    expect(files).toHaveLength(1);
    const sqlite = new Sqlite(path.join(backupDir, files[0]), { readonly: true });
    try {
      const table = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'content_projects'")
        .get();
      expect(table).toBeDefined();
    } finally {
      sqlite.close();
    }
  }, 30_000);
});
