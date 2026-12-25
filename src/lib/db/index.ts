import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";

export type Database = PgliteDatabase<typeof schema>;

function resolveDataDir(): string {
  const configured = process.env.PGLITE_DATA_DIR ?? path.join("data", "pgdata");
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
}

async function createDatabase(): Promise<Database> {
  const client = new PGlite(resolveDataDir());
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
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
