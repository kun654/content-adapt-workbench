import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { acquireInstanceLock } from "./lock.ts";

const tempDirs: string[] = [];

function tempLockPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "connector-lock-"));
  tempDirs.push(dir);
  return path.join(dir, "connector.lock");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("连接器单实例锁", () => {
  it("同一时间只允许一个存活实例，释放后可重新获取", () => {
    const lockPath = tempLockPath();
    const first = acquireInstanceLock(lockPath);
    expect(fs.existsSync(lockPath)).toBe(true);
    expect(() => acquireInstanceLock(lockPath)).toThrow(/连接器已在运行/);
    first.release();
    expect(fs.existsSync(lockPath)).toBe(false);
    first.release();

    const second = acquireInstanceLock(lockPath);
    second.release();
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  it("持有进程已退出时清理僵尸锁并重新获取", () => {
    const lockPath = tempLockPath();
    fs.writeFileSync(
      lockPath,
      JSON.stringify({ pid: 2147483646, startedAt: new Date().toISOString() }),
    );
    const lock = acquireInstanceLock(lockPath);
    const parsed = JSON.parse(fs.readFileSync(lockPath, "utf8")) as { pid: number };
    expect(parsed.pid).toBe(process.pid);
    lock.release();
    expect(fs.existsSync(lockPath)).toBe(false);
  });
});
