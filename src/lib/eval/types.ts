import type { EvalCaseDefinition } from "./schema";

export type EvalObservedToolCall = {
  name: string;
  status: string;
  errorMessage: string | null;
};

export type EvalObservedApproval = {
  toolName: string;
  status: string;
  reason: string | null;
};

export type EvalObservedPromptPlan = {
  systemPrompt: string;
  injectedMemoryIds: string[];
  skillSlugs: string[];
  dataSourceTools: string[];
  availableTools: string[];
};

export type EvalObservedProject = {
  masterTitle: string;
  masterBody: string;
  status: string;
  variants: Array<{ platform: string; batch: number; titleCandidates: string[] }>;
};

export type EvalObservedMemory = {
  id: string;
  key: string | null;
  scope: string;
  kind: string;
  content: string;
  source: string;
  deletedAt: string | null;
};

export type EvalObservedReport = {
  id: string;
  generationMethod: string;
  views: number;
  narrative: string | null;
};

export type EvalObservedPreferences = {
  tone: string;
  lengthPreference: string;
  emojiUsage: string;
  revision: number;
};

export type EvalObservation = {
  runStatus: string;
  errorKind: string | null;
  errorMessage: string | null;
  output: string;
  steps: number;
  promptTokens: number;
  completionTokens: number;
  totalCalls: number;
  pricedCalls: number;
  unpricedCalls: number;
  costMicros: number | null;
  toolCalls: EvalObservedToolCall[];
  approvals: EvalObservedApproval[];
  promptPlan: EvalObservedPromptPlan | null;
  project: EvalObservedProject | null;
  memories: EvalObservedMemory[];
  reports: EvalObservedReport[];
  preferences: EvalObservedPreferences | null;
};

export type EvalCaseResult = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  status: "passed" | "failed";
  durationMs: number;
  steps: number;
  promptTokens: number;
  completionTokens: number;
  totalCalls: number;
  unpricedCalls: number;
  costMicros: number | null;
  output: string;
  failures: string[];
  toolCalls: string[];
  approvals: string[];
};

export type EvalJudgeResult = {
  caseId: string;
  status: "ok" | "skipped" | "error";
  score?: number;
  rationale?: string;
  error?: string;
};

export type EvalJudgeSummary = {
  enabled: boolean;
  results: EvalJudgeResult[];
};

export type EvalReportSummary = {
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  avgSteps: number;
  promptTokens: number;
  completionTokens: number;
  costMicros: number | null;
  unpricedCalls: number;
  durationMs: number;
  avgDurationMs: number;
};

export type EvalReport = {
  generatedAt: string;
  error?: string;
  summary: EvalReportSummary;
  cases: EvalCaseResult[];
  judge: EvalJudgeSummary;
};

export type EvalCaseRunOptions = {
  env?: NodeJS.ProcessEnv;
  baseTime?: Date;
  maxIterations?: number;
};

export type EvalFilter = {
  caseIds?: string[];
  tags?: string[];
};

export type LoadedEvalCase = EvalCaseDefinition;
