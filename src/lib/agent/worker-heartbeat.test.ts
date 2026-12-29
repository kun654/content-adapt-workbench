import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { agentWorkers } from "@/lib/db/schema";
import { setupAgentDatabase, type AgentTestDatabase } from "./test-helpers";
import {
  getWorkerAvailability,
  removeWorkerHeartbeat,
  touchWorkerHeartbeat,
  WORKER_HEARTBEAT_STALE_MS,
} from "./worker-heartbeat";

let testDb: AgentTestDatabase;

beforeAll(async () => {
  testDb = await setupAgentDatabase("workbench-worker-heartbeat-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  testDb.db.delete(agentWorkers).run();
});

const T0 = new Date("2026-12-28T10:00:00.000Z");

describe("Worker 心跳与可用性判断", () => {
  it("无心跳时不可用，写入心跳后可用并返回最近时间", () => {
    expect(getWorkerAvailability(testDb.db, { now: T0 })).toEqual({
      available: false,
      lastSeenAt: null,
    });
    touchWorkerHeartbeat(testDb.db, "worker-a", T0);
    expect(getWorkerAvailability(testDb.db, { now: T0 })).toEqual({
      available: true,
      lastSeenAt: T0.toISOString(),
    });
  });

  it("同一 owner 重复写入幂等更新，多 Worker 取最新心跳", () => {
    touchWorkerHeartbeat(testDb.db, "worker-a", T0);
    const later = new Date(T0.getTime() + 5000);
    touchWorkerHeartbeat(testDb.db, "worker-a", later);
    touchWorkerHeartbeat(testDb.db, "worker-b", new Date(T0.getTime() + 1000));
    const rows = testDb.db.select().from(agentWorkers).all();
    expect(rows).toHaveLength(2);
    expect(getWorkerAvailability(testDb.db, { now: later }).lastSeenAt).toBe(
      later.toISOString(),
    );
  });

  it("超过过期阈值后不可用，优雅退出注销后立即不可用", () => {
    touchWorkerHeartbeat(testDb.db, "worker-a", T0);
    const atBoundary = new Date(T0.getTime() + WORKER_HEARTBEAT_STALE_MS);
    expect(getWorkerAvailability(testDb.db, { now: atBoundary }).available).toBe(true);
    const stale = new Date(T0.getTime() + WORKER_HEARTBEAT_STALE_MS + 1);
    expect(getWorkerAvailability(testDb.db, { now: stale }).available).toBe(false);
    removeWorkerHeartbeat(testDb.db, "worker-a");
    expect(getWorkerAvailability(testDb.db, { now: T0 }).available).toBe(false);
  });
});
