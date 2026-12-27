import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "./state.ts";

export type InstanceLock = {
  lockPath: string;
  release(): void;
};

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function getDefaultLockPath(): string {
  const override = process.env.CONNECTOR_LOCK_PATH?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(getProjectRoot(), "data", "connector", "connector.lock");
}

function readLockPid(lockPath: string): number | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, "utf8")) as { pid?: unknown };
    return typeof parsed.pid === "number" ? parsed.pid : null;
  } catch {
    return null;
  }
}

function writeNewLock(lockPath: string): void {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(
    lockPath,
    `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`,
    { encoding: "utf8", flag: "wx" },
  );
}

export function acquireInstanceLock(lockPath: string = getDefaultLockPath()): InstanceLock {
  try {
    writeNewLock(lockPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw new Error(`无法创建连接器实例锁：${lockPath}`);
    }
    const existingPid = readLockPid(lockPath);
    if (existingPid !== null && isProcessAlive(existingPid)) {
      throw new Error(
        `连接器已在运行（PID ${existingPid}），同一时间只允许启动一个连接器实例。`,
      );
    }
    // 僵尸锁：持有进程已不存在，清理后重试一次。
    fs.rmSync(lockPath, { force: true });
    try {
      writeNewLock(lockPath);
    } catch {
      throw new Error(`无法获取连接器实例锁：${lockPath}`);
    }
  }

  let released = false;
  return {
    lockPath,
    release() {
      if (released) {
        return;
      }
      released = true;
      try {
        const pid = readLockPid(lockPath);
        if (pid === process.pid) {
          fs.rmSync(lockPath, { force: true });
        }
      } catch {
        // 清理失败不阻塞退出。
      }
    },
  };
}
