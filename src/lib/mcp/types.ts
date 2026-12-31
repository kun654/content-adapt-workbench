export const MCP_CAPABILITIES = ["public_read", "account_read", "write", "publish"] as const;
export type McpCapability = (typeof MCP_CAPABILITIES)[number];

export const MCP_READ_CAPABILITIES: readonly McpCapability[] = ["public_read", "account_read"];
export const MCP_WRITE_CAPABILITIES: readonly McpCapability[] = ["write", "publish"];

export type McpServerConfig = {
  transport: "stdio";
  command: string;
  args: string[];
  env: Record<string, string>;
};

export type McpToolAnnotations = {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  title?: string;
};

export type McpDiscoveredTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: McpToolAnnotations;
};

export const MCP_SOURCE_STATUSES = ["untested", "connected", "error", "disabled"] as const;
export type McpSourceStatus = (typeof MCP_SOURCE_STATUSES)[number];

export type McpDataSource = {
  id: string;
  name: string;
  kind: "mcp";
  description: string;
  config: McpServerConfig;
  enabled: boolean;
  status: McpSourceStatus;
  lastError: string | null;
  lastTestedAt: Date | null;
  tools: McpDiscoveredTool[] | null;
  createdAt: Date;
  updatedAt: Date;
};

export type McpToolGrant = {
  id: string;
  sourceId: string;
  toolName: string;
  capability: McpCapability;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** 公开视图：只暴露 env 键名，绝不返回 env 值。 */
export type McpDataSourcePublic = {
  id: string;
  name: string;
  kind: "mcp";
  description: string;
  transport: "stdio";
  command: string;
  args: string[];
  envKeys: string[];
  enabled: boolean;
  status: McpSourceStatus;
  lastError: string | null;
  lastTestedAt: Date | null;
  tools: McpDiscoveredTool[];
  grants: McpToolGrant[];
  createdAt: Date;
  updatedAt: Date;
};

export const EXTERNAL_ACTION_STATUSES = [
  "pending",
  "confirmed",
  "executing",
  "executed",
  "failed",
  "rejected",
  "expired",
  "uncertain",
] as const;
export type ExternalActionStatus = (typeof EXTERNAL_ACTION_STATUSES)[number];

export type ExternalAction = {
  id: string;
  sourceId: string;
  sourceName: string;
  toolName: string;
  capability: "write" | "publish";
  projectId: string | null;
  runId: string | null;
  arguments: Record<string, unknown>;
  argumentsHash: string;
  idempotencyKey: string;
  status: ExternalActionStatus;
  result: unknown | null;
  errorMessage: string | null;
  expiresAt: Date;
  confirmedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type McpCallOutcome = {
  text: string;
  truncated: boolean;
  isError: boolean;
};
