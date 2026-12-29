import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, max } from "drizzle-orm";
import { agentRunEvents } from "@/lib/db/schema";
import type { AgentDb, AgentTx } from "./db-tx";

export const AGENT_EVENT_TYPES = [
  "run.queued",
  "message.user",
  "run.started",
  "run.requeued",
  "run.resumed",
  "assistant.delta",
  "assistant.message",
  "tool.started",
  "tool.completed",
  "usage.recorded",
  "run.completed",
  "run.failed",
  "approval.requested",
  "approval.approved",
  "approval.rejected",
  "approval.expired",
  "approval.cancelled",
  "approval.dispatched",
  "approval.completed",
  "approval.uncertain",
  "memory.extracted",
  "memory.extraction_failed",
] as const;

export type AgentEventType = (typeof AGENT_EVENT_TYPES)[number];

export type AgentRunEventRecord = {
  id: string;
  runId: string;
  seq: number;
  type: AgentEventType;
  payload: Record<string, unknown>;
  createdAt: Date;
};

export function appendRunEventTx(
  tx: AgentTx,
  runId: string,
  type: AgentEventType,
  payload: Record<string, unknown>,
  now: Date,
): AgentRunEventRecord {
  const current = tx
    .select({ maxSeq: max(agentRunEvents.seq) })
    .from(agentRunEvents)
    .where(eq(agentRunEvents.runId, runId))
    .get();
  const seq = (current?.maxSeq ?? 0) + 1;
  const row = tx
    .insert(agentRunEvents)
    .values({
      id: randomUUID(),
      runId,
      seq,
      type,
      payloadJson: payload,
      createdAt: now,
    })
    .returning()
    .get();
  return {
    id: row.id,
    runId: row.runId,
    seq: row.seq,
    type: row.type as AgentEventType,
    payload: row.payloadJson,
    createdAt: row.createdAt,
  };
}

export function listRunEvents(
  db: AgentDb,
  runId: string,
  afterSeq = 0,
  limit = 200,
): AgentRunEventRecord[] {
  const rows = db
    .select()
    .from(agentRunEvents)
    .where(and(eq(agentRunEvents.runId, runId), gt(agentRunEvents.seq, afterSeq)))
    .orderBy(asc(agentRunEvents.seq))
    .limit(limit)
    .all();
  return rows.map((row) => ({
    id: row.id,
    runId: row.runId,
    seq: row.seq,
    type: row.type as AgentEventType,
    payload: row.payloadJson,
    createdAt: row.createdAt,
  }));
}
