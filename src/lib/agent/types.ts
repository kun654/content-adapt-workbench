import type { AiErrorKind, Message } from "@/lib/ai";

export const AGENT_STRATEGIES = [
  "fast_tool_route",
  "grounded_agent_loop",
  "guarded_hitl",
  "async_event_pipeline",
  "multi_agent_orchestrator",
] as const;

export type AgentStrategy = (typeof AGENT_STRATEGIES)[number];

export const AGENT_PERMISSION_MODES = ["explore", "ask", "auto"] as const;

export type AgentPermissionMode = (typeof AGENT_PERMISSION_MODES)[number];

export const AGENT_RUN_STATUSES = [
  "queued",
  "running",
  "waiting_approval",
  "paused",
  "done",
  "failed",
] as const;

export type AgentRunStatus = (typeof AGENT_RUN_STATUSES)[number];

export const TERMINAL_RUN_STATUSES: readonly AgentRunStatus[] = ["done", "failed"];

export const AGENT_JOB_STATUSES = ["queued", "running", "waiting", "done"] as const;

export type AgentJobStatus = (typeof AGENT_JOB_STATUSES)[number];

export const TOOL_RISK_LEVELS = [
  "read",
  "draft",
  "write",
  "irreversible",
  "external",
  "external_read",
] as const;

export type ToolRiskLevel = (typeof TOOL_RISK_LEVELS)[number];

export const TOOL_CALL_STATUSES = [
  "pending",
  "dispatching",
  "completed",
  "failed",
  "rejected",
  "uncertain",
] as const;

export type ToolCallStatus = (typeof TOOL_CALL_STATUSES)[number];

export const APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "expired",
  "cancelled",
  "dispatching",
  "completed",
  "uncertain",
] as const;

export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const AGENT_ERROR_KINDS = [
  "provider",
  "rate_limit",
  "timeout",
  "invalid_output",
  "cancelled",
  "tool_error",
  "budget_exceeded",
  "no_progress",
  "uncertain",
  "worker_error",
] as const;

export type AgentErrorKind = AiErrorKind | Exclude<(typeof AGENT_ERROR_KINDS)[number], AiErrorKind>;

export type AgentUsage = {
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
};

export type AgentCheckpoint = {
  version: 1;
  step: number;
  /** pi-ai 消息（user/assistant/toolResult），不含 system；恢复时由 worker 重新注入 PromptPlan。 */
  messages: Message[];
  completedToolCalls: string[];
  usage: AgentUsage;
};

export type PromptPlanTool = {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  proposalOnly?: boolean;
};

export type PromptPlanSkill = {
  slug: string;
  name: string;
  version: number;
  appliesTo: string[];
  tools: string[] | null;
};

export type PromptPlanInjectedMemory = {
  id: string;
  scope: string;
  kind: string;
  source: string;
  sourceRef: string;
};

export type PromptPlan = {
  version: 1;
  systemRules: string;
  projectSummary: string;
  availableTools: PromptPlanTool[];
  recentMessages: Array<{ role: string; content: string }>;
  stylePreferences?: {
    revision: number;
    text: string;
  };
  injectedMemoryIds: string[];
  injectedMemories: PromptPlanInjectedMemory[];
  skills?: PromptPlanSkill[];
  dataSourceTools?: string[];
  systemPrompt: string;
  builtAt: number;
};

export type AgentLease = {
  jobId: string;
  runId: string;
  owner: string;
  attempts: number;
};

export type StoredToolResult = {
  content: Array<{ type: "text"; text: string }>;
  details: unknown;
  isError?: boolean;
  terminate?: boolean;
};

export type AgentInput = {
  projectId?: string | null;
  input: string;
};

export type AgentRunCreation = {
  runId: string;
  jobId: string;
  status: AgentRunStatus;
};

export type AgentOutcome =
  | { kind: "idle" }
  | { kind: "completed"; runId: string; jobId: string }
  | { kind: "failed"; runId: string; jobId: string; errorKind: AgentErrorKind; message: string }
  | { kind: "waiting_approval"; runId: string; jobId: string; approvalId: string }
  | { kind: "requeued"; runId: string; jobId: string; reason: "worker_shutdown" }
  | { kind: "lease_lost"; runId: string; jobId: string };
