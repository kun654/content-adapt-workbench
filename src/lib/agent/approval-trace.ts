import { eq } from "drizzle-orm";
import type { AgentDb } from "@/lib/agent/db-tx";
import type { ApprovalView } from "@/lib/agent/approvals";
import { agentRuns } from "@/lib/db/schema";
import { createTraceRuntime } from "@/lib/observability";

export function emitApprovalDecisionTrace(
  db: AgentDb,
  runId: string,
  approval: Pick<ApprovalView, "createdAt" | "decidedAt" | "riskLevel" | "status" | "toolName">,
  env: Record<string, string | undefined> = process.env,
): void {
  const run = db
    .select({ projectId: agentRuns.projectId })
    .from(agentRuns)
    .where(eq(agentRuns.id, runId))
    .get();
  const decidedAt = approval.decidedAt ?? new Date();
  createTraceRuntime(env).emit({
    name: "approval.decision",
    runId,
    projectId: run?.projectId ?? null,
    timestamp: decidedAt,
    durationMs: Math.max(0, decidedAt.getTime() - approval.createdAt.getTime()),
    status: approval.status === "approved" ? "approved" : "rejected",
    attributes: {
      tool_name: approval.toolName,
      tool_risk_level: approval.riskLevel,
      approval_status: approval.status,
    },
  });
}
