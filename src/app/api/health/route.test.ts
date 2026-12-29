import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";
import { closeDatabase } from "@/lib/db";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeEach(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-health-"));
});

afterEach(async () => {
  await closeDatabase();
  if (originalDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

describe("GET /api/health", () => {
  it("数据库可用时返回 200 且不缓存", async () => {
    process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", database: "ok" });
  });

  it("数据库不可用时返回 503 且不暴露细节", async () => {
    const blockedPath = path.join(tempRoot, "not-a-db");
    await fs.mkdir(blockedPath);
    process.env.DATABASE_PATH = blockedPath;
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "error", database: "error" });
  });
});
