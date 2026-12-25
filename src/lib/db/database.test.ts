import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "./index";
import { sessions, users } from "./schema";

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
      expect(tables).toEqual(
        expect.arrayContaining(["accounts", "content_projects", "sessions", "users"]),
      );
    } finally {
      sqlite.close();
    }
  });

  it("can be reopened, fills timestamp defaults and cascades session deletes", () => {
    const databasePath = tempDbPath();
    const userId = randomUUID();

    const first = openDatabase(databasePath);
    const before = Date.now();
    const user = first.db
      .insert(users)
      .values({ id: userId, email: "a@example.com", passwordHash: "hash" })
      .returning()
      .get();
    first.db
      .insert(sessions)
      .values({ id: randomUUID(), userId, tokenHash: "token", expiresAt: new Date(Date.now() + 60_000) })
      .run();
    first.sqlite.close();

    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.createdAt.getTime()).toBeGreaterThanOrEqual(before - 1000);

    const second = openDatabase(databasePath);
    try {
      second.db.delete(users).run();
      expect(second.db.select().from(sessions).all()).toEqual([]);
    } finally {
      second.sqlite.close();
    }
  });
});
