import fs from "node:fs";
import path from "node:path";

const LOCK_TIMEOUT_MS = 30_000;
const LOCK_STALE_MS = 60_000;
const LOCK_RETRY_MS = 50;

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function readLockPid(lockPath: string): number | null {
  try {
    const raw = fs.readFileSync(lockPath, "utf8").trim().split(/\s+/)[0] ?? "";
    const pid = Number.parseInt(raw, 10);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isLockStale(lockPath: string): boolean {
  let mtimeMs: number;
  try {
    mtimeMs = fs.statSync(lockPath).mtimeMs;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
  const pid = readLockPid(lockPath);
  if (pid !== null) {
    try {
      process.kill(pid, 0);
      return false;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EPERM") return false;
      if (code === "ESRCH") return true;
    }
  }
  return Date.now() - mtimeMs > LOCK_STALE_MS;
}

function acquireMigrationLock(lockPath: string): () => void {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  for (;;) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      try {
        fs.writeFileSync(fd, `${process.pid}\n`);
      } catch {
        // 写 PID 仅用于过期锁判断，失败不影响持锁。
      }
      return () => {
        try {
          fs.closeSync(fd);
        } catch {
          // 文件描述符已关闭时忽略。
        }
        try {
          fs.unlinkSync(lockPath);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw error;
          }
        }
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (isLockStale(lockPath)) {
        try {
          fs.unlinkSync(lockPath);
        } catch (unlinkError) {
          if ((unlinkError as NodeJS.ErrnoException).code !== "ENOENT") {
            throw unlinkError;
          }
        }
        continue;
      }
      if (Date.now() >= deadline) {
        throw new Error(`数据库迁移等待锁超时：${lockPath}`);
      }
      sleepSync(LOCK_RETRY_MS);
    }
  }
}

export function withMigrationLock<T>(databasePath: string, fn: () => T): T {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const release = acquireMigrationLock(`${databasePath}.migrate.lock`);
  try {
    return fn();
  } finally {
    release();
  }
}
