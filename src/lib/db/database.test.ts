import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "./index";
import { accounts, contentProjects } from "./schema";

const tempDirs: string[] = [];

function tempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "workbench-db-"));
  tempDirs.push(dir);
  return path.join(dir, "workbench.db");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("SQLite database", () => {
  it("opens with WAL, busy timeout, foreign keys and synchronous NORMAL, and applies migrations", () => {
    const { sqlite } = openDatabase(tempDbPath());
    try {
      expect(sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
      expect(sqlite.pragma("busy_timeout", { simple: true })).toBe(5000);
      expect(sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
      expect(sqlite.pragma("synchronous", { simple: true })).toBe(1);

      const tables = sqlite
        .prepare("select name from sqlite_master where type = 'table' order by name")
        .all()
        .map((row) => (row as { name: string }).name);
      expect(tables).toEqual(expect.arrayContaining(["accounts", "content_projects"]));
    } finally {
      sqlite.close();
    }
  });

  it("can be reopened, fills defaults, round-trips JSON and sets account_id to null on account delete", () => {
    const databasePath = tempDbPath();
    const accountId = randomUUID();
    const projectId = randomUUID();

    const first = openDatabase(databasePath);
    const before = Date.now();
    first.db.insert(accounts).values({ id: accountId, platform: "xiaohongshu", name: "演示账号" }).run();
    const project = first.db
      .insert(contentProjects)
      .values({
        id: projectId,
        title: "关于早起",
        body: "正文",
        accountId,
        platformMetrics: { xiaohongshu: { views: 10 } },
      })
      .returning()
      .get();
    first.sqlite.close();

    expect(project.status).toBe("draft");
    expect(project.platformMetrics).toEqual({ xiaohongshu: { views: 10 } });
    expect(project.createdAt).toBeInstanceOf(Date);
    expect(project.createdAt.getTime()).toBeGreaterThanOrEqual(before - 1000);

    const second = openDatabase(databasePath);
    try {
      second.db.delete(accounts).run();
      const [afterDelete] = second.db.select().from(contentProjects).all();
      expect(afterDelete.accountId).toBeNull();
    } finally {
      second.sqlite.close();
    }
  });
});
