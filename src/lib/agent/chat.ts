import { asc, desc, eq, isNull } from "drizzle-orm";
import { type ModelEnv } from "@/lib/ai";
import { getEffectivePublicModelConfigFromDb } from "@/lib/settings/model-settings";
import { getDb } from "@/lib/db";
import { agentRunEvents, agentRuns, contentProjects } from "@/lib/db/schema";
import { listDataSources } from "@/lib/mcp";
import { listRecentAutoMemoriesForProject } from "@/lib/memory/entries";
import {
  applyChatEvent,
  type ChatApproval,
  type ChatRunView,
  type ProjectChatState,
} from "@/lib/projects/chat-view";
import { listSkills } from "@/lib/skills";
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

async function buildChatState(
  projectId: string | null,
  options: { db?: AgentDb; env?: ModelEnv; now?: Date } = {},
): Promise<ProjectChatState> {
  const db = options.db ?? (await getDb());
  const now = options.now ?? new Date();
  const recentRuns = db
    .select()
    .from(agentRuns)
    .where(
      projectId === null
        ? isNull(agentRuns.projectId)
        : eq(agentRuns.projectId, projectId),
    )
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

  const publicModel = await getEffectivePublicModelConfigFromDb(options.env ?? process.env);
  const workerAvailability = getWorkerAvailability(db, { now });
  const memories =
    projectId === null
      ? []
      : await listRecentAutoMemoriesForProject(projectId, { db, limit: 5 });
  const availableSkills = listSkills(db)
    .filter((skill) => skill.enabled)
    .map((skill) => ({ id: skill.id, name: skill.name, slug: skill.slug }));
  const availableDataSources = listDataSources(db)
    .filter((source) => source.enabled)
    .map((source) => ({ id: source.id, name: source.name }));
  return {
    projectId,
    runs,
    memories: memories.map((memory) => ({
      id: memory.id,
      kind: memory.kind,
      content: memory.content,
      createdAt: memory.createdAt.toISOString(),
      revision: memory.revision,
      sourceRef: memory.sourceRef,
    })),
    availableSkills,
    availableDataSources,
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

export async function getProjectChatState(
  projectId: string,
  options: { db?: AgentDb; env?: ModelEnv; now?: Date } = {},
): Promise<ProjectChatState | null> {
  const db = options.db ?? (await getDb());
  const project = db
    .select({ id: contentProjects.id })
    .from(contentProjects)
    .where(eq(contentProjects.id, projectId))
    .limit(1)
    .get();
  if (!project) {
    return null;
  }
  return buildChatState(projectId, { ...options, db });
}

export async function getDefaultChatState(
  options: { db?: AgentDb; env?: ModelEnv; now?: Date } = {},
): Promise<ProjectChatState> {
  return buildChatState(null, options);
}
