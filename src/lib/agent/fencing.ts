import { and, eq, gt } from "drizzle-orm";
import { agentJobs, agentRuns } from "@/lib/db/schema";
import type { AgentDb, AgentTx } from "./db-tx";
import type { AgentLease } from "./types";

export class LeaseLostError extends Error {
  constructor(message = "租约已失效，停止写入。") {
    super(message);
    this.name = "LeaseLostError";
  }
}

export function assertLeaseTx(tx: AgentTx, lease: AgentLease, now: Date): void {
  const result = tx
    .update(agentJobs)
    .set({ updatedAt: now })
    .where(
      and(
        eq(agentJobs.id, lease.jobId),
        eq(agentJobs.status, "running"),
        eq(agentJobs.leaseOwner, lease.owner),
        eq(agentJobs.attempts, lease.attempts),
      ),
    )
    .run();
  if (result.changes !== 1) {
    throw new LeaseLostError();
  }
}

export function fencedWrite<T>(
  db: AgentDb,
  lease: AgentLease,
  fn: (tx: AgentTx) => T,
  now: Date = new Date(),
): T {
  return db.transaction(
    (tx) => {
      assertLeaseTx(tx, lease, now);
      return fn(tx);
    },
    { behavior: "immediate" },
  );
}

export function verifyLease(db: AgentDb, lease: AgentLease, now: Date): boolean {
  const row = db
    .select({ id: agentJobs.id })
    .from(agentJobs)
    .where(
      and(
        eq(agentJobs.id, lease.jobId),
        eq(agentJobs.status, "running"),
        eq(agentJobs.leaseOwner, lease.owner),
        eq(agentJobs.attempts, lease.attempts),
        gt(agentJobs.leaseExpiresAt, now),
      ),
    )
    .get();
  return Boolean(row);
}

export function heartbeatLease(
  db: AgentDb,
  lease: AgentLease,
  now: Date,
  leaseMs: number,
): boolean {
  const expiresAt = new Date(now.getTime() + leaseMs);
  return db.transaction(
    (tx) => {
      const jobResult = tx
        .update(agentJobs)
        .set({ leaseExpiresAt: expiresAt, updatedAt: now })
        .where(
          and(
            eq(agentJobs.id, lease.jobId),
            eq(agentJobs.status, "running"),
            eq(agentJobs.leaseOwner, lease.owner),
            eq(agentJobs.attempts, lease.attempts),
          ),
        )
        .run();
      if (jobResult.changes !== 1) {
        return false;
      }
      const runResult = tx
        .update(agentRuns)
        .set({ leaseExpiresAt: expiresAt, updatedAt: now })
        .where(
          and(
            eq(agentRuns.id, lease.runId),
            eq(agentRuns.status, "running"),
            eq(agentRuns.leaseOwner, lease.owner),
          ),
        )
        .run();
      if (runResult.changes !== 1) {
        throw new LeaseLostError();
      }
      return true;
    },
    { behavior: "immediate" },
  );
}
