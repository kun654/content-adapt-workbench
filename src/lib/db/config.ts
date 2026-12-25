import path from "node:path";

export const MIGRATIONS_FOLDER = "drizzle";

export function resolveDataDir(configured = process.env.PGLITE_DATA_DIR): string {
  const target = configured ?? path.join(/* turbopackIgnore: true */ "data", "pgdata");
  return path.isAbsolute(target)
    ? target
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), target);
}
