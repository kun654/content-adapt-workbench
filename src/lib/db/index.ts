import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import { MIGRATIONS_FOLDER, resolveDataDir } from "./config";
import * as schema from "./schema";

// 两条数据库路径共用同一套 PostgreSQL 方言查询接口；类型以生产使用的 node-postgres 为准。
export type Database = NodePgDatabase<typeof schema>;

async function createDatabase(): Promise<Database> {
  const migrationsFolder = path.join(/* turbopackIgnore: true */ process.cwd(), MIGRATIONS_FOLDER);
  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    const db = drizzleNodePg(pool, { schema });
    await migrateNodePg(db, { migrationsFolder });
    return db;
  }

  const client = new PGlite(resolveDataDir());
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return db as unknown as Database;
}

const globalForDb = globalThis as unknown as { __workbenchDb?: Promise<Database> };

export function getDb(): Promise<Database> {
  if (!globalForDb.__workbenchDb) {
    globalForDb.__workbenchDb = createDatabase().catch((error: unknown) => {
      globalForDb.__workbenchDb = undefined;
      throw error;
    });
  }
  return globalForDb.__workbenchDb;
}
