import path from "node:path";

export const MIGRATIONS_FOLDER = "drizzle";
export const DEFAULT_DATABASE_PATH = path.join("data", "workbench.db");

export function resolveDatabasePath(configured = process.env.DATABASE_PATH): string {
  const target = configured?.trim() || DEFAULT_DATABASE_PATH;
  return path.isAbsolute(target)
    ? target
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), target);
}
