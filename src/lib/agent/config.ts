export type AgentEnvironment = Record<string, string | undefined>;

export type AgentConfig = {
  maxSteps: number;
  maxToolCalls: number;
  wallTimeoutMs: number;
  maxRunTokens: number;
  maxInputChars: number;
  noProgressThreshold: number;
  leaseMs: number;
  heartbeatMs: number;
  pollMs: number;
};

export const DEFAULT_AGENT_CONFIG: AgentConfig = {
  maxSteps: 12,
  maxToolCalls: 20,
  wallTimeoutMs: 120_000,
  maxRunTokens: 20_000,
  maxInputChars: 4_000,
  noProgressThreshold: 3,
  leaseMs: 30_000,
  heartbeatMs: 10_000,
  pollMs: 1_000,
};

function readPositiveInt(env: AgentEnvironment, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) return fallback;
  return value;
}

export function loadAgentConfig(env: AgentEnvironment = process.env): AgentConfig {
  const leaseMs = readPositiveInt(env, "AGENT_LEASE_MS", DEFAULT_AGENT_CONFIG.leaseMs);
  const requestedHeartbeatMs = readPositiveInt(
    env,
    "AGENT_HEARTBEAT_MS",
    DEFAULT_AGENT_CONFIG.heartbeatMs,
  );
  const maxHeartbeatMs = Math.max(50, Math.floor(leaseMs / 2));
  return {
    maxSteps: readPositiveInt(env, "AGENT_MAX_STEPS", DEFAULT_AGENT_CONFIG.maxSteps),
    maxToolCalls: readPositiveInt(
      env,
      "AGENT_MAX_TOOL_CALLS",
      DEFAULT_AGENT_CONFIG.maxToolCalls,
    ),
    wallTimeoutMs: readPositiveInt(
      env,
      "AGENT_WALL_TIMEOUT_MS",
      DEFAULT_AGENT_CONFIG.wallTimeoutMs,
    ),
    maxRunTokens: readPositiveInt(
      env,
      "AGENT_MAX_RUN_TOKENS",
      DEFAULT_AGENT_CONFIG.maxRunTokens,
    ),
    maxInputChars: readPositiveInt(
      env,
      "AGENT_MAX_INPUT_CHARS",
      DEFAULT_AGENT_CONFIG.maxInputChars,
    ),
    noProgressThreshold: readPositiveInt(
      env,
      "AGENT_NO_PROGRESS_THRESHOLD",
      DEFAULT_AGENT_CONFIG.noProgressThreshold,
    ),
    leaseMs,
    heartbeatMs: Math.min(requestedHeartbeatMs, maxHeartbeatMs),
    pollMs: readPositiveInt(env, "WORKER_POLL_MS", DEFAULT_AGENT_CONFIG.pollMs),
  };
}
