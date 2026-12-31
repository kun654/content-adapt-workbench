import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, gt, lte, or } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { isSqliteUniqueError } from "@/lib/db/errors";
import {
  dataSources,
  externalActions,
  mcpCallRecords,
  mcpToolGrants,
} from "@/lib/db/schema";
import {
  callMcpTool,
  McpConnectionError,
  McpTimeoutError,
  testMcpConnection,
} from "./client";
import {
  EXTERNAL_ACTION_TTL_MS,
  loadMcpRuntimeConfig,
  McpConfigError,
  parseEnvText,
  parseStoredConfig,
  redactMcpMessage,
  validateMcpConfig,
} from "./config";
import {
  checkPersistentRateLimit,
  isMcpCapability,
  isReadCapability,
  isWriteCapability,
  McpRateLimitError,
  type ActiveMcpTool,
} from "./policy";
import { parseToolArguments } from "./schemas";
import type {
  ExternalAction,
  ExternalActionStatus,
  McpCapability,
  McpCallOutcome,
  McpDataSource,
  McpDataSourcePublic,
  McpDiscoveredTool,
  McpServerConfig,
  McpToolGrant,
} from "./types";

export type McpServiceErrorCode =
  | "validation_error"
  | "not_found"
  | "conflict"
  | "disabled"
  | "not_granted"
  | "rate_limited"
  | "timeout"
  | "tool_error"
  | "expired"
  | "invalid_state";

export class McpServiceError extends Error {
  readonly code: McpServiceErrorCode;

  constructor(code: McpServiceErrorCode, message: string) {
    super(message);
    this.name = "McpServiceError";
    this.code = code;
  }
}

type DataSourceRow = typeof dataSources.$inferSelect;
type GrantRow = typeof mcpToolGrants.$inferSelect;
type ActionRow = typeof externalActions.$inferSelect;

function toGrant(row: GrantRow): McpToolGrant {
  return {
    id: row.id,
    sourceId: row.sourceId,
    toolName: row.toolName,
    capability: row.capability,
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toDataSource(row: DataSourceRow): McpDataSource {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    description: row.description,
    config: parseStoredConfig(row.configJson),
    enabled: row.enabled,
    status: row.status,
    lastError: row.lastError,
    lastTestedAt: row.lastTestedAt,
    tools: row.toolsJson ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toPublicSource(row: DataSourceRow, grants: GrantRow[]): McpDataSourcePublic {
  const config = parseStoredConfig(row.configJson);
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    description: row.description,
    transport: config.transport,
    command: config.command,
    args: config.args,
    envKeys: Object.keys(config.env).sort(),
    enabled: row.enabled,
    status: row.status,
    lastError: row.lastError,
    lastTestedAt: row.lastTestedAt,
    tools: row.toolsJson ?? [],
    grants: grants.map(toGrant),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const NAME_MAX = 60;
const DESCRIPTION_MAX = 300;

function validateDescription(raw: unknown): string {
  if (raw === undefined) return "";
  if (typeof raw !== "string") {
    throw new McpServiceError("validation_error", "用途说明必须是文本。");
  }
  const text = raw.trim();
  if (text.length > DESCRIPTION_MAX) {
    throw new McpServiceError("validation_error", `用途说明不能超过 ${DESCRIPTION_MAX} 字。`);
  }
  return text;
}

function validateName(raw: unknown): string {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new McpServiceError("validation_error", "数据源名称不能为空。");
  }
  const name = raw.trim();
  if (name.length > NAME_MAX) {
    throw new McpServiceError("validation_error", `数据源名称不能超过 ${NAME_MAX} 字。`);
  }
  return name;
}

function validateArgs(raw: unknown): string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    throw new McpServiceError("validation_error", "参数必须是字符串数组。");
  }
  return raw.map((item) => {
    if (typeof item !== "string" || item.length > 2000) {
      throw new McpServiceError("validation_error", "参数必须是长度不超过 2000 字的字符串。");
    }
    return item;
  });
}

function validateEnvMap(raw: unknown): Record<string, string> {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new McpServiceError("validation_error", "环境变量格式不合法。");
  }
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== "string") {
      throw new McpServiceError("validation_error", "环境变量值必须是字符串。");
    }
    env[key] = value;
  }
  return env;
}

function assertConfig(raw: unknown): McpServerConfig {
  try {
    return validateMcpConfig(raw);
  } catch (error) {
    if (error instanceof McpConfigError) {
      throw new McpServiceError("validation_error", error.message);
    }
    throw error;
  }
}

export function listDataSources(db: Database): McpDataSourcePublic[] {
  const rows = db.select().from(dataSources).orderBy(dataSources.name).all();
  const grants = db.select().from(mcpToolGrants).all();
  return rows.map((row) =>
    toPublicSource(
      row,
      grants.filter((grant) => grant.sourceId === row.id),
    ),
  );
}

export function createDataSource(
  db: Database,
  rawInput: unknown,
  options: { now?: Date } = {},
): McpDataSourcePublic {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  const name = validateName(input.name);
  const config = assertConfig({
    transport: "stdio",
    command: input.command,
    args: validateArgs(input.args),
    env: validateEnvMap(input.env ?? {}),
  });
  const description = validateDescription(input.description);
  const enabled = typeof input.enabled === "boolean" ? input.enabled : true;
  const now = options.now ?? new Date();
  const existing = db.select().from(dataSources).where(eq(dataSources.name, name)).get();
  if (existing) {
    throw new McpServiceError("conflict", `数据源名称「${name}」已存在。`);
  }
  const id = randomUUID();
  try {
    db.insert(dataSources)
      .values({
        id,
        name,
        kind: "mcp",
        description,
        configJson: config,
        enabled,
        status: enabled ? "untested" : "disabled",
        lastError: null,
        lastTestedAt: null,
        toolsJson: null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  } catch (error) {
    if (isSqliteUniqueError(error)) {
      throw new McpServiceError("conflict", `数据源名称「${name}」已存在。`);
    }
    throw error;
  }
  const row = db.select().from(dataSources).where(eq(dataSources.id, id)).get();
  if (!row) throw new McpServiceError("not_found", "数据源创建失败。");
  return toPublicSource(row, []);
}

export function deleteDataSource(
  db: Database,
  input: { id: string },
): { id: string; name: string } {
  const id = typeof input?.id === "string" ? input.id : "";
  const row = db.select().from(dataSources).where(eq(dataSources.id, id)).get();
  if (!row) throw new McpServiceError("not_found", "数据源不存在。");
  db.transaction(
    (tx) => {
      // 显式清理关联数据，避免残留待确认任务或审计记录指向已删除的数据源。
      tx.delete(externalActions).where(eq(externalActions.sourceId, row.id)).run();
      tx.delete(mcpCallRecords).where(eq(mcpCallRecords.sourceId, row.id)).run();
      tx.delete(mcpToolGrants).where(eq(mcpToolGrants.sourceId, row.id)).run();
      tx.delete(dataSources).where(eq(dataSources.id, row.id)).run();
    },
    { behavior: "immediate" },
  );
  return { id: row.id, name: row.name };
}

export function parseEnvInputText(text: string): Record<string, string> {
  try {
    return parseEnvText(text);
  } catch (error) {
    if (error instanceof McpConfigError) {
      throw new McpServiceError("validation_error", error.message);
    }
    throw error;
  }
}

export function updateDataSource(
  db: Database,
  rawInput: unknown,
  options: { now?: Date } = {},
): McpDataSourcePublic {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  const id = typeof input.id === "string" ? input.id : "";
  const row = db.select().from(dataSources).where(eq(dataSources.id, id)).get();
  if (!row) throw new McpServiceError("not_found", "数据源不存在。");
  const current = toDataSource(row);
  const name = input.name === undefined ? row.name : validateName(input.name);
  if (name !== row.name) {
    const duplicate = db.select().from(dataSources).where(eq(dataSources.name, name)).get();
    if (duplicate && duplicate.id !== row.id) {
      throw new McpServiceError("conflict", `数据源名称「${name}」已存在。`);
    }
  }
  const configTouched =
    input.command !== undefined || input.args !== undefined || input.env !== undefined;
  let nextConfig = current.config;
  if (configTouched) {
    nextConfig = assertConfig({
      transport: "stdio",
      command: input.command === undefined ? current.config.command : input.command,
      args: input.args === undefined ? current.config.args : validateArgs(input.args),
      env: input.env === undefined ? current.config.env : validateEnvMap(input.env),
    });
  }
  const configChanged = JSON.stringify(nextConfig) !== JSON.stringify(current.config);
  const enabled = typeof input.enabled === "boolean" ? input.enabled : row.enabled;
  const description =
    input.description === undefined ? row.description : validateDescription(input.description);
  const now = options.now ?? new Date();
  db.transaction(
    (tx) => {
      tx.update(dataSources)
        .set({
          name,
          description,
          enabled,
          ...(configChanged
            ? {
                configJson: nextConfig,
                toolsJson: null,
                status: enabled ? "untested" : "disabled",
                lastError: null,
                lastTestedAt: null,
              }
            : {}),
          ...(!configChanged && enabled !== row.enabled
            ? {
                status: enabled
                  ? row.toolsJson && row.toolsJson.length > 0 && row.lastTestedAt
                    ? "connected"
                    : "untested"
                  : "disabled",
              }
            : {}),
          updatedAt: now,
        })
        .where(eq(dataSources.id, row.id))
        .run();
      if (configChanged) {
        // 服务器配置变化后旧授权全部失效，必须重新测试连接并由用户重新确认授权。
        tx.delete(mcpToolGrants).where(eq(mcpToolGrants.sourceId, row.id)).run();
      }
    },
    { behavior: "immediate" },
  );
  const updated = db.select().from(dataSources).where(eq(dataSources.id, row.id)).get();
  if (!updated) throw new McpServiceError("not_found", "数据源不存在。");
  const grants = db.select().from(mcpToolGrants).where(eq(mcpToolGrants.sourceId, row.id)).all();
  return toPublicSource(updated, grants);
}

export function setDataSourceEnabled(
  db: Database,
  input: { id: string; enabled: boolean },
  options: { now?: Date } = {},
): McpDataSourcePublic {
  const row = db.select().from(dataSources).where(eq(dataSources.id, input.id)).get();
  if (!row) throw new McpServiceError("not_found", "数据源不存在。");
  const now = options.now ?? new Date();
  const nextStatus = input.enabled
    ? row.toolsJson && row.toolsJson.length > 0 && row.lastTestedAt
      ? "connected"
      : "untested"
    : "disabled";
  db.update(dataSources)
    .set({ enabled: input.enabled, status: nextStatus, updatedAt: now })
    .where(eq(dataSources.id, row.id))
    .run();
  const updated = db.select().from(dataSources).where(eq(dataSources.id, row.id)).get();
  if (!updated) throw new McpServiceError("not_found", "数据源不存在。");
  const grants = db.select().from(mcpToolGrants).where(eq(mcpToolGrants.sourceId, row.id)).all();
  return toPublicSource(updated, grants);
}

export async function testDataSourceConnection(
  db: Database,
  input: { id: string },
  options: { env?: Record<string, string | undefined>; now?: Date } = {},
): Promise<{ ok: true; message: string; tools: McpDiscoveredTool[] } | { ok: false; message: string }> {
  const row = db.select().from(dataSources).where(eq(dataSources.id, input.id)).get();
  if (!row) throw new McpServiceError("not_found", "数据源不存在。");
  const config = parseStoredConfig(row.configJson);
  const now = options.now ?? new Date();
  try {
    const tools = await testMcpConnection(config, { env: options.env });
    db.update(dataSources)
      .set({
        status: row.enabled ? "connected" : "disabled",
        lastError: null,
        lastTestedAt: now,
        toolsJson: tools,
        updatedAt: now,
      })
      .where(eq(dataSources.id, row.id))
      .run();
    return { ok: true, message: `连接成功，发现 ${tools.length} 个工具。`, tools };
  } catch (error) {
    const message = redactMcpMessage(
      error instanceof Error ? error.message : "MCP 连接测试失败。",
      config,
    );
    db.update(dataSources)
      .set({
        status: "error",
        lastError: message,
        lastTestedAt: now,
        updatedAt: now,
      })
      .where(eq(dataSources.id, row.id))
      .run();
    return { ok: false, message };
  }
}

export function saveToolGrants(
  db: Database,
  rawInput: unknown,
  options: { now?: Date } = {},
): McpToolGrant[] {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  const sourceId = typeof input.sourceId === "string" ? input.sourceId : "";
  const row = db.select().from(dataSources).where(eq(dataSources.id, sourceId)).get();
  if (!row) throw new McpServiceError("not_found", "数据源不存在。");
  const cachedTools = row.toolsJson ?? [];
  const toolMap = new Map(cachedTools.map((tool) => [tool.name, tool]));
  const grantsRaw = Array.isArray(input.grants) ? input.grants : [];
  const normalized: Array<{ toolName: string; capability: McpCapability; enabled: boolean }> = [];
  const seen = new Set<string>();
  for (const raw of grantsRaw) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const toolName = typeof item.toolName === "string" ? item.toolName : "";
    if (!toolMap.has(toolName)) {
      throw new McpServiceError("validation_error", `工具「${toolName}」不在已发现工具列表中，请先测试连接。`);
    }
    if (seen.has(toolName)) {
      throw new McpServiceError("validation_error", `工具「${toolName}」重复提交。`);
    }
    seen.add(toolName);
    if (!isMcpCapability(item.capability)) {
      throw new McpServiceError("validation_error", `工具「${toolName}」的能力分级不合法。`);
    }
    normalized.push({
      toolName,
      capability: item.capability,
      enabled: item.enabled === true,
    });
  }
  const now = options.now ?? new Date();
  db.transaction(
    (tx) => {
      tx.delete(mcpToolGrants).where(eq(mcpToolGrants.sourceId, row.id)).run();
      for (const grant of normalized) {
        tx.insert(mcpToolGrants)
          .values({
            id: randomUUID(),
            sourceId: row.id,
            toolName: grant.toolName,
            capability: grant.capability,
            enabled: grant.enabled,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
    },
    { behavior: "immediate" },
  );
  return db
    .select()
    .from(mcpToolGrants)
    .where(eq(mcpToolGrants.sourceId, row.id))
    .all()
    .map(toGrant);
}

export function listActiveMcpTools(db: Database): ActiveMcpTool[] {
  const sources = db.select().from(dataSources).where(eq(dataSources.enabled, true)).all();
  const result: ActiveMcpTool[] = [];
  for (const source of sources) {
    const tools = source.toolsJson ?? [];
    if (tools.length === 0) continue;
    const grants = db
      .select()
      .from(mcpToolGrants)
      .where(and(eq(mcpToolGrants.sourceId, source.id), eq(mcpToolGrants.enabled, true)))
      .all();
    const grantByTool = new Map(grants.map((grant) => [grant.toolName, grant]));
    for (const tool of tools) {
      const grant = grantByTool.get(tool.name);
      if (!grant) continue;
      result.push({
        sourceId: source.id,
        sourceName: source.name,
        toolName: tool.name,
        capability: grant.capability,
        tool,
      });
    }
  }
  return result;
}

function auditCall(
  db: Database,
  input: {
    sourceId: string;
    toolName: string;
    capability: McpCapability;
    status: string;
    durationMs: number;
    errorMessage?: string | null;
    now: Date;
  },
): void {
  db.insert(mcpCallRecords)
    .values({
      id: randomUUID(),
      sourceId: input.sourceId,
      toolName: input.toolName,
      capability: input.capability,
      status: input.status,
      durationMs: Math.max(0, Math.round(input.durationMs)),
      errorMessage: input.errorMessage ?? null,
      createdAt: input.now,
    })
    .run();
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export async function callMcpReadTool(
  db: Database,
  input: {
    sourceId: string;
    toolName: string;
    args: unknown;
    now?: Date;
  },
  options: { env?: Record<string, string | undefined> } = {},
): Promise<McpCallOutcome> {
  const sourceRow = db.select().from(dataSources).where(eq(dataSources.id, input.sourceId)).get();
  if (!sourceRow) throw new McpServiceError("not_found", "数据源不存在。");
  if (!sourceRow.enabled) {
    throw new McpServiceError("disabled", "数据源已停用，不能调用其工具。");
  }
  const config = parseStoredConfig(sourceRow.configJson);
  const grant = db
    .select()
    .from(mcpToolGrants)
    .where(
      and(
        eq(mcpToolGrants.sourceId, input.sourceId),
        eq(mcpToolGrants.toolName, input.toolName),
      ),
    )
    .get();
  if (!grant || !grant.enabled || !isReadCapability(grant.capability)) {
    throw new McpServiceError("not_granted", "该工具未授权或已停用，不能直接调用。");
  }
  const tool = (sourceRow.toolsJson ?? []).find((item) => item.name === input.toolName);
  if (!tool) {
    throw new McpServiceError("tool_error", "工具不在已发现列表中，请先在数据源设置页测试连接。");
  }
  const parsed = parseToolArguments(tool.inputSchema, input.args);
  if (!parsed.ok) {
    throw new McpServiceError("validation_error", `工具参数校验失败：${parsed.message}`);
  }
  const args = toRecord(parsed.data);
  if (!args) {
    throw new McpServiceError("validation_error", "工具参数必须是 JSON 对象。");
  }
  const now = input.now ?? new Date();
  const runtime = loadMcpRuntimeConfig(options.env ?? process.env);
  try {
    checkPersistentRateLimit(db, {
      sourceId: sourceRow.id,
      toolName: input.toolName,
      capability: grant.capability,
      now,
      config: runtime,
    });
  } catch (error) {
    if (error instanceof McpRateLimitError) {
      auditCall(db, {
        sourceId: sourceRow.id,
        toolName: input.toolName,
        capability: grant.capability,
        status: "rate_limited",
        durationMs: 0,
        errorMessage: error.message,
        now,
      });
      throw new McpServiceError("rate_limited", error.message);
    }
    throw error;
  }
  const started = Date.now();
  try {
    const outcome = await callMcpTool(config, input.toolName, args, {
      env: options.env,
      config: runtime,
    });
    const safeText = redactMcpMessage(outcome.text, config, runtime.maxResultBytes + 400);
    const result: McpCallOutcome = { ...outcome, text: safeText };
    const errorMessage = result.isError ? safeText.slice(0, 500) : null;
    auditCall(db, {
      sourceId: sourceRow.id,
      toolName: input.toolName,
      capability: grant.capability,
      status: result.isError ? "error" : "ok",
      durationMs: Date.now() - started,
      errorMessage,
      now,
    });
    return result;
  } catch (error) {
    const message = redactMcpMessage(
      error instanceof Error ? error.message : "MCP 工具调用失败。",
      config,
    );
    const timeout = error instanceof McpTimeoutError;
    auditCall(db, {
      sourceId: sourceRow.id,
      toolName: input.toolName,
      capability: grant.capability,
      status: timeout ? "timeout" : "error",
      durationMs: Date.now() - started,
      errorMessage: message,
      now,
    });
    throw new McpServiceError(timeout ? "timeout" : "tool_error", message);
  }
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? String(value);
}

function hashArguments(args: Record<string, unknown>): string {
  return createHash("sha256").update(stableStringify(args)).digest("hex");
}

function toAction(row: ActionRow, sourceName: string): ExternalAction {
  return {
    id: row.id,
    sourceId: row.sourceId,
    sourceName,
    toolName: row.toolName,
    capability: row.capability,
    projectId: row.projectId,
    runId: row.runId,
    arguments: row.argumentsJson,
    argumentsHash: row.argumentsHash,
    idempotencyKey: row.idempotencyKey,
    status: row.status,
    result: row.resultJson ?? null,
    errorMessage: row.errorMessage,
    expiresAt: row.expiresAt,
    confirmedAt: row.confirmedAt,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function actionWithSource(db: Database, actionId: string): ExternalAction | null {
  const row = db.select().from(externalActions).where(eq(externalActions.id, actionId)).get();
  if (!row) return null;
  const source = db.select().from(dataSources).where(eq(dataSources.id, row.sourceId)).get();
  return toAction(row, source?.name ?? row.sourceId);
}

export function expireStaleActions(db: Database, now: Date): number {
  const expired = db
    .update(externalActions)
    .set({ status: "expired", completedAt: now, updatedAt: now })
    .where(
      and(
        or(eq(externalActions.status, "pending"), eq(externalActions.status, "confirmed")),
        lte(externalActions.expiresAt, now),
      ),
    )
    .run();
  return expired.changes;
}

export function proposeExternalAction(
  db: Database,
  input: {
    sourceId: string;
    toolName: string;
    projectId: string | null;
    runId: string;
    toolCallId: string;
    args: unknown;
    now?: Date;
  },
): { action: ExternalAction; replayed: boolean } {
  const sourceRow = db.select().from(dataSources).where(eq(dataSources.id, input.sourceId)).get();
  if (!sourceRow) throw new McpServiceError("not_found", "数据源不存在。");
  if (!sourceRow.enabled) {
    throw new McpServiceError("disabled", "数据源已停用，不能创建待执行任务。");
  }
  const grant = db
    .select()
    .from(mcpToolGrants)
    .where(
      and(
        eq(mcpToolGrants.sourceId, input.sourceId),
        eq(mcpToolGrants.toolName, input.toolName),
      ),
    )
    .get();
  if (!grant || !grant.enabled || !isWriteCapability(grant.capability)) {
    throw new McpServiceError("not_granted", "该工具未授权为写入/发布提议工具。");
  }
  const writeCapability = grant.capability as "write" | "publish";
  const tool = (sourceRow.toolsJson ?? []).find((item) => item.name === input.toolName);
  if (!tool) {
    throw new McpServiceError("tool_error", "工具不在已发现列表中，请先在数据源设置页测试连接。");
  }
  const parsed = parseToolArguments(tool.inputSchema, input.args);
  if (!parsed.ok) {
    throw new McpServiceError("validation_error", `工具参数校验失败：${parsed.message}`);
  }
  const args = toRecord(parsed.data);
  if (!args) {
    throw new McpServiceError("validation_error", "工具参数必须是 JSON 对象。");
  }
  const idempotencyKey = `${input.runId}:${input.toolCallId}`;
  const argumentsHash = hashArguments(args);
  const existing = db
    .select()
    .from(externalActions)
    .where(eq(externalActions.idempotencyKey, idempotencyKey))
    .get();
  if (existing) {
    if (
      existing.sourceId !== input.sourceId ||
      existing.toolName !== input.toolName ||
      existing.argumentsHash !== argumentsHash
    ) {
      throw new McpServiceError("conflict", "幂等键冲突：同一调用已存在不同参数的任务。");
    }
    return { action: toAction(existing, sourceRow.name), replayed: true };
  }
  const now = input.now ?? new Date();
  const id = randomUUID();
  const expiresAt = new Date(now.getTime() + EXTERNAL_ACTION_TTL_MS);
  try {
    db.insert(externalActions)
      .values({
        id,
        sourceId: input.sourceId,
        toolName: input.toolName,
        capability: writeCapability,
        projectId: input.projectId,
        runId: input.runId,
        argumentsJson: args,
        argumentsHash,
        idempotencyKey,
        status: "pending",
        resultJson: null,
        errorMessage: null,
        expiresAt,
        confirmedAt: null,
        startedAt: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  } catch (error) {
    if (isSqliteUniqueError(error)) {
      const raced = db
        .select()
        .from(externalActions)
        .where(eq(externalActions.idempotencyKey, idempotencyKey))
        .get();
      if (raced && raced.argumentsHash === argumentsHash) {
        return { action: toAction(raced, sourceRow.name), replayed: true };
      }
      throw new McpServiceError("conflict", "幂等键冲突：同一调用已存在不同参数的任务。");
    }
    throw error;
  }
  const row = db.select().from(externalActions).where(eq(externalActions.id, id)).get();
  if (!row) throw new McpServiceError("not_found", "待执行任务创建失败。");
  return { action: toAction(row, sourceRow.name), replayed: false };
}

export function listExternalActions(
  db: Database,
  options: { now?: Date; sourceId?: string; limit?: number } = {},
): ExternalAction[] {
  const now = options.now ?? new Date();
  expireStaleActions(db, now);
  const query = options.sourceId
    ? db
        .select()
        .from(externalActions)
        .where(eq(externalActions.sourceId, options.sourceId))
    : db.select().from(externalActions);
  const rows = query
    .orderBy(desc(externalActions.createdAt), desc(externalActions.id))
    .limit(options.limit ?? 100)
    .all();
  const sourceNames = new Map(
    db
      .select({ id: dataSources.id, name: dataSources.name })
      .from(dataSources)
      .all()
      .map((source) => [source.id, source.name]),
  );
  return rows.map((row) => toAction(row, sourceNames.get(row.sourceId) ?? row.sourceId));
}

const ACTION_STATUS_LABELS: Record<ExternalActionStatus, string> = {
  pending: "待确认",
  confirmed: "已确认",
  executing: "执行中",
  executed: "已执行",
  failed: "执行失败",
  rejected: "已拒绝",
  expired: "已过期",
  uncertain: "结果不确定",
};

export async function confirmExternalAction(
  db: Database,
  input: { actionId: string },
  options: { env?: Record<string, string | undefined>; now?: Date } = {},
): Promise<ExternalAction> {
  const now = options.now ?? new Date();
  const claim = db.transaction(
    (tx) => {
      const row = tx
        .select()
        .from(externalActions)
        .where(eq(externalActions.id, input.actionId))
        .get();
      if (!row) return { state: "not_found" as const };
      if (row.status !== "pending") {
        return { state: "invalid_state" as const, status: row.status };
      }
      if (row.expiresAt.getTime() <= now.getTime()) {
        tx.update(externalActions)
          .set({ status: "expired", completedAt: now, updatedAt: now })
          .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "pending")))
          .run();
        return { state: "expired" as const };
      }
      const updated = tx
        .update(externalActions)
        .set({
          status: "executing",
          confirmedAt: now,
          startedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(externalActions.id, row.id),
            eq(externalActions.status, "pending"),
            gt(externalActions.expiresAt, now),
          ),
        )
        .run();
      if (updated.changes !== 1) {
        return { state: "invalid_state" as const, status: row.status };
      }
      const claimedRow = tx
        .select()
        .from(externalActions)
        .where(eq(externalActions.id, row.id))
        .get();
      return claimedRow
        ? { state: "claimed" as const, row: claimedRow }
        : { state: "not_found" as const };
    },
    { behavior: "immediate" },
  );
  if (claim.state === "not_found") {
    throw new McpServiceError("not_found", "待执行任务不存在。");
  }
  if (claim.state === "expired") {
    throw new McpServiceError("expired", "待执行任务已过期，不能确认执行。");
  }
  if (claim.state === "invalid_state") {
    throw new McpServiceError(
      "invalid_state",
      `任务当前状态为「${ACTION_STATUS_LABELS[claim.status]}」，不能重复确认或执行。`,
    );
  }
  const row = claim.row;
  const sourceRow = db.select().from(dataSources).where(eq(dataSources.id, row.sourceId)).get();
  const failWithoutCall = (message: string): ExternalAction => {
    db.update(externalActions)
      .set({
        status: "failed",
        errorMessage: message,
        completedAt: now,
        updatedAt: now,
      })
      .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "executing")))
      .run();
    return actionWithSource(db, row.id)!;
  };
  if (!sourceRow) return failWithoutCall("数据源已被删除，任务未执行。");
  if (!sourceRow.enabled) return failWithoutCall("数据源已停用，任务未执行。");
  const config = parseStoredConfig(sourceRow.configJson);
  const grant = db
    .select()
    .from(mcpToolGrants)
    .where(
      and(
        eq(mcpToolGrants.sourceId, row.sourceId),
        eq(mcpToolGrants.toolName, row.toolName),
      ),
    )
    .get();
  if (!grant || !grant.enabled || !isWriteCapability(grant.capability)) {
    return failWithoutCall("工具授权已撤销或停用，任务未执行。");
  }
  if (grant.capability !== row.capability) {
    return failWithoutCall("工具能力分级已变更，请重新发起提议后再确认。");
  }
  if (hashArguments(row.argumentsJson) !== row.argumentsHash) {
    return failWithoutCall("任务参数快照校验失败，任务未执行。");
  }
  const tool = (sourceRow.toolsJson ?? []).find((item) => item.name === row.toolName);
  if (!tool) return failWithoutCall("工具已不在已发现列表中，请重新测试连接后再发起提议。");
  const parsed = parseToolArguments(tool.inputSchema, row.argumentsJson);
  if (!parsed.ok) {
    return failWithoutCall(`工具参数 schema 已变更，任务未执行：${parsed.message}`);
  }
  const args = toRecord(parsed.data);
  if (!args) return failWithoutCall("任务参数必须是 JSON 对象，任务未执行。");
  if (hashArguments(args) !== row.argumentsHash) {
    return failWithoutCall("任务参数不符合当前工具 schema，任务未执行。");
  }
  const runtime = loadMcpRuntimeConfig(options.env ?? process.env);
  const started = Date.now();
  try {
    const outcome = await callMcpTool(config, row.toolName, row.argumentsJson, {
      env: options.env,
      config: runtime,
    });
    const safeText = redactMcpMessage(outcome.text, config, runtime.maxResultBytes + 400);
    const result: McpCallOutcome = { ...outcome, text: safeText };
    const durationMs = Date.now() - started;
    if (result.isError) {
      const errorMessage = `MCP 工具返回错误：${safeText.slice(0, 500)}`;
      auditCall(db, {
        sourceId: row.sourceId,
        toolName: row.toolName,
        capability: row.capability,
        status: "error",
        durationMs,
        errorMessage,
        now,
      });
      db.update(externalActions)
        .set({
          status: "failed",
          resultJson: result,
          errorMessage,
          completedAt: now,
          updatedAt: now,
        })
        .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "executing")))
        .run();
    } else {
      auditCall(db, {
        sourceId: row.sourceId,
        toolName: row.toolName,
        capability: row.capability,
        status: "ok",
        durationMs,
        errorMessage: null,
        now,
      });
      db.update(externalActions)
        .set({
          status: "executed",
          resultJson: result,
          errorMessage: null,
          completedAt: now,
          updatedAt: now,
        })
        .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "executing")))
        .run();
    }
  } catch (error) {
    const sanitized = redactMcpMessage(
      error instanceof Error ? error.message : "MCP 调用异常。",
      config,
    );
    const timeout = error instanceof McpTimeoutError;
    const errorMessage = timeout
      ? "MCP 调用超时，结果不确定，请人工核对后再决定是否重新发起。"
      : `MCP 调用异常，结果不确定，请人工核对：${sanitized}`;
    auditCall(db, {
      sourceId: row.sourceId,
      toolName: row.toolName,
      capability: row.capability,
      status: timeout ? "timeout" : "error",
      durationMs: Date.now() - started,
      errorMessage,
      now,
    });
    db.update(externalActions)
      .set({
        status: "uncertain",
        resultJson: null,
        errorMessage,
        completedAt: now,
        updatedAt: now,
      })
      .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "executing")))
      .run();
  }
  const updated = actionWithSource(db, row.id);
  if (!updated) throw new McpServiceError("not_found", "待执行任务不存在。");
  return updated;
}

export function rejectExternalAction(
  db: Database,
  input: { actionId: string },
  options: { now?: Date } = {},
): ExternalAction {
  const now = options.now ?? new Date();
  const result = db.transaction(
    (tx) => {
      const row = tx
        .select()
        .from(externalActions)
        .where(eq(externalActions.id, input.actionId))
        .get();
      if (!row) return { state: "not_found" as const };
      if (row.status !== "pending") {
        return { state: "invalid_state" as const, status: row.status };
      }
      if (row.expiresAt.getTime() <= now.getTime()) {
        tx.update(externalActions)
          .set({ status: "expired", completedAt: now, updatedAt: now })
          .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "pending")))
          .run();
        return { state: "expired" as const };
      }
      tx.update(externalActions)
        .set({
          status: "rejected",
          completedAt: now,
          updatedAt: now,
        })
        .where(and(eq(externalActions.id, row.id), eq(externalActions.status, "pending")))
        .run();
      return { state: "rejected" as const };
    },
    { behavior: "immediate" },
  );
  if (result.state === "not_found") {
    throw new McpServiceError("not_found", "待执行任务不存在。");
  }
  if (result.state === "expired") {
    throw new McpServiceError("expired", "待执行任务已过期，不能拒绝。");
  }
  if (result.state === "invalid_state") {
    throw new McpServiceError(
      "invalid_state",
      `任务当前状态为「${ACTION_STATUS_LABELS[result.status]}」，不能拒绝。`,
    );
  }
  const updated = actionWithSource(db, input.actionId);
  if (!updated) throw new McpServiceError("not_found", "待执行任务不存在。");
  return updated;
}

export function actionStatusLabel(status: ExternalActionStatus): string {
  return ACTION_STATUS_LABELS[status];
}

export { McpConnectionError, McpTimeoutError };
