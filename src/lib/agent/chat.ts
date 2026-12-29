import { asc, desc, eq } from "drizzle-orm";
import { getPublicModelConfig, type ModelEnv } from "@/lib/ai";
import { getDb } from "@/lib/db";
import { agentRunEvents, agentRuns, contentProjects } from "@/lib/db/schema";
import {
  applyChatEvent,
  type ChatApproval,
  type ChatRunView,
  type ProjectChatState,
} from "@/lib/projects/chat-view";
import { listApprovalsForRun, type ApprovalView } from "./approvals";
import type { AgentDb } from "./db-tx";
import { getWorkerAvailability } from "./worker-heartbeat";

const PROJECT_CHAT_RUN_LIMIT = 50;

function toChatApproval(view: ApprovalView): ChatApproval {
  return {
    id: view.id,
    runId: view.runId,
    toolCallId: view.toolCallId,
    modelToolCallId: view.modelToolCallId,
    toolName: view.toolName,
    riskLevel: view.riskLevel,
    status: view.status,
    arguments: view.arguments,
    message: view.message,
    reason: view.reason,
    expiresAt: view.expiresAt.toISOString(),
    createdAt: view.createdAt.toISOString(),
    decidedAt: view.decidedAt?.toISOString() ?? null,
  };
}

export async function getProjectChatState(
  projectId: string,
  options: { db?: AgentDb; env?: ModelEnv; now?: Date } = {},
): Promise<ProjectChatState | null> {
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  const project = db
    .select({ id: contentProjects.id })
    .from(contentProjects)
    .where(eq(contentProjects.id, projectId))
    .limit(1)
    .get();
  if (!project) {
    return null;
  }
  const recentRuns = db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.projectId, projectId))
    .orderBy(desc(agentRuns.createdAt), desc(agentRuns.id))
    .limit(PROJECT_CHAT_RUN_LIMIT)
    .all()
    .reverse();

  const runs: ChatRunView[] = recentRuns.map((run) => {
    const base: ChatRunView = {
      id: run.id,
      input: run.input,
      status: run.status,
      permissionMode: run.permissionMode,
      errorKind: run.errorKind,
      errorMessage: run.errorMessage,
      createdAt: run.createdAt.toISOString(),
      updatedAt: run.updatedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      messages: [],
      toolSteps: [],
      approvals: [],
      lastEventSeq: 0,
    };
    const events = db
      .select()
      .from(agentRunEvents)
      .where(eq(agentRunEvents.runId, run.id))
      .orderBy(asc(agentRunEvents.seq))
      .all();
    const projected = events.reduce(
      (view, event) =>
        applyChatEvent(view, {
          seq: event.seq,
          type: event.type,
          payload: event.payloadJson,
          createdAt: event.createdAt.toISOString(),
        }),
      base,
    );
    const approvals = listApprovalsForRun(db, run.id, now).map(toChatApproval);
    return {
      ...projected,
      status: run.status,
      permissionMode: run.permissionMode,
      errorKind: run.errorKind,
      errorMessage: run.errorMessage,
      updatedAt: run.updatedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      approvals,
    };
  });

  const publicModel = getPublicModelConfig(options.env ?? process.env);
  const workerAvailability = getWorkerAvailability(db, { now });
  return {
    projectId,
    runs,
    model: {
      valid: publicModel.valid,
      providerLabel: publicModel.providerLabel,
      modelName: publicModel.modelName,
      error: publicModel.error,
    },
    worker: {
      available: workerAvailability.available,
      lastSeenAt: workerAvailability.lastSeenAt,
      message: workerAvailability.available
        ? null
        : "Worker 未启动或暂不可用。请先运行 npm run worker，再点击「重新检测」。",
    },
    generatedAt: now.toISOString(),
  };
}
