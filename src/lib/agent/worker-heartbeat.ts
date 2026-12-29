import { desc, eq } from "drizzle-orm";
import { agentWorkers } from "@/lib/db/schema";
import type { AgentDb } from "./db-tx";

export const WORKER_HEARTBEAT_STALE_MS = 30_000;

export type WorkerAvailability = {
  available: boolean;
  lastSeenAt: string | null;
};

export function touchWorkerHeartbeat(
  db: AgentDb,
  owner: string,
  now: Date = new Date(),
): void {
  db.insert(agentWorkers)
    .values({ id: owner, lastSeenAt: now, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: agentWorkers.id,
      set: { lastSeenAt: now, updatedAt: now },
    })
    .run();
}

export function removeWorkerHeartbeat(db: AgentDb, owner: string): void {
  db.delete(agentWorkers).where(eq(agentWorkers.id, owner)).run();
}

export function getWorkerAvailability(
  db: AgentDb,
  options: { now?: Date; staleMs?: number } = {},
): WorkerAvailability {
  const now = options.now ?? new Date();
  const staleMs = options.staleMs ?? WORKER_HEARTBEAT_STALE_MS;
  const latest = db
    .select({ lastSeenAt: agentWorkers.lastSeenAt })
    .from(agentWorkers)
    .orderBy(desc(agentWorkers.lastSeenAt))
    .limit(1)
    .get();
  return {
    available:
      latest !== undefined && latest.lastSeenAt.getTime() >= now.getTime() - staleMs,
    lastSeenAt: latest ? latest.lastSeenAt.toISOString() : null,
  };
}
