import path from "node:path";
import { fileURLToPath } from "node:url";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { withMigrationLock } from "../../src/lib/db/migrations.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationsFolder = path.join(root, "drizzle");
const { resolveDatabasePath } = await import("../../src/lib/db/config.ts");

const databasePath = resolveDatabasePath();

withMigrationLock(databasePath, () => {
  const sqlite = new Sqlite(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("synchronous = NORMAL");
  migrate(drizzle(sqlite), { migrationsFolder });
  sqlite.close();
});

console.log(`数据库迁移完成：${databasePath}`);
