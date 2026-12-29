import fs from "node:fs";
import path from "node:path";
import Sqlite from "better-sqlite3";

const { resolveDatabasePath } = await import("../../src/lib/db/config.ts");

const sourcePath = resolveDatabasePath();
if (!fs.existsSync(sourcePath)) {
  console.error(`数据库文件不存在：${sourcePath}`);
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const targetArg = process.argv[2];
const targetPath = path.resolve(
  process.cwd(),
  targetArg ?? path.join(path.dirname(sourcePath), "backups", `workbench-${stamp}.db`),
);

if (fs.existsSync(targetPath)) {
  console.error(`备份目标已存在：${targetPath}`);
  process.exit(1);
}
fs.mkdirSync(path.dirname(targetPath), { recursive: true });

const sqlite = new Sqlite(sourcePath);
try {
  sqlite.pragma("busy_timeout = 5000");
  sqlite.prepare("VACUUM INTO ?").run(targetPath);
} finally {
  sqlite.close();
}

console.log(`数据库备份完成：${targetPath}`);
