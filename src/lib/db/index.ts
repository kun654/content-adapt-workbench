import path from "node:path";
import Sqlite from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { MIGRATIONS_FOLDER, resolveDatabasePath } from "./config";
import { withMigrationLock } from "./migrations";
import * as schema from "./schema";

export type Database = BetterSQLite3Database<typeof schema>;

export type OpenedDatabase = {
  db: Database;
  sqlite: Sqlite.Database;
};

export function openDatabase(databasePath = resolveDatabasePath()): OpenedDatabase {
  const migrationsFolder = path.join(/* turbopackIgnore: true */ process.cwd(), MIGRATIONS_FOLDER);
  return withMigrationLock(databasePath, () => {
    const sqlite = new Sqlite(databasePath);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("busy_timeout = 5000");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("synchronous = NORMAL");

    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder });

    return { db, sqlite };
  });
}

const globalForDb = globalThis as unknown as { __workbenchDb?: Promise<OpenedDatabase> };

async function createDatabase(): Promise<OpenedDatabase> {
  return openDatabase();
}

export async function getDb(): Promise<Database> {
  if (!globalForDb.__workbenchDb) {
    globalForDb.__workbenchDb = createDatabase().catch((error: unknown) => {
      globalForDb.__workbenchDb = undefined;
      throw error;
    });
  }
  return (await globalForDb.__workbenchDb).db;
}

export async function closeDatabase(): Promise<void> {
  const pending = globalForDb.__workbenchDb;
  globalForDb.__workbenchDb = undefined;
  if (!pending) {
    return;
  }
  try {
    (await pending).sqlite.close();
  } catch {
    // 数据库打开失败时没有需要关闭的连接
  }
}
