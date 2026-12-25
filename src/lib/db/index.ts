import fs from "node:fs";
import path from "node:path";
import Sqlite from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { MIGRATIONS_FOLDER, resolveDatabasePath } from "./config";
import * as schema from "./schema";

export type Database = BetterSQLite3Database<typeof schema>;

export type OpenedDatabase = {
  db: Database;
  sqlite: Sqlite.Database;
};

export function openDatabase(databasePath = resolveDatabasePath()): OpenedDatabase {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });

  const sqlite = new Sqlite(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("synchronous = NORMAL");

  const db = drizzle(sqlite, { schema });
  const migrationsFolder = path.join(/* turbopackIgnore: true */ process.cwd(), MIGRATIONS_FOLDER);
  migrate(db, { migrationsFolder });

  return { db, sqlite };
}

const globalForDb = globalThis as unknown as { __workbenchDb?: Promise<Database> };

async function createDatabase(): Promise<Database> {
  return openDatabase().db;
}

export function getDb(): Promise<Database> {
  if (!globalForDb.__workbenchDb) {
    globalForDb.__workbenchDb = createDatabase().catch((error: unknown) => {
      globalForDb.__workbenchDb = undefined;
      throw error;
    });
  }
  return globalForDb.__workbenchDb;
}
