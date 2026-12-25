import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configured = process.env.PGLITE_DATA_DIR ?? path.join("data", "pgdata");
const dataDir = path.isAbsolute(configured) ? configured : path.resolve(root, configured);
fs.mkdirSync(path.dirname(dataDir), { recursive: true });

const client = new PGlite(dataDir);
const db = drizzle(client);
await migrate(db, { migrationsFolder: path.join(root, "drizzle") });
await client.close();
console.log(`数据库迁移完成：${dataDir}`);
