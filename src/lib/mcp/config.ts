import { z } from "zod";
import type { McpServerConfig } from "./types";

export class McpConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpConfigError";
  }
}

export type McpRuntimeConfig = {
  timeoutMs: number;
  maxResultBytes: number;
  publicReadRateLimit: number;
  accountReadRateLimit: number;
};

export const DEFAULT_MCP_TIMEOUT_MS = 10_000;
export const DEFAULT_MCP_RESULT_MAX_BYTES = 32 * 1024;
export const DEFAULT_MCP_PUBLIC_READ_RATE_LIMIT = 60;
export const DEFAULT_MCP_ACCOUNT_READ_RATE_LIMIT = 20;
export const EXTERNAL_ACTION_TTL_MS = 24 * 60 * 60 * 1000;
export const RATE_LIMIT_WINDOW_MS = 60_000;

const envKeySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, { error: "环境变量名不合法" })
  .max(128, { error: "环境变量名过长" });

const configSchema = z.object({
  transport: z.literal("stdio", { error: "仅支持 stdio 传输的 MCP 服务器" }),
  command: z
    .string({ error: "缺少启动命令" })
    .trim()
    .min(1, { error: "启动命令不能为空" })
    .max(500, { error: "启动命令不能超过 500 字" }),
  args: z
    .array(z.string().max(2000, { error: "参数过长" }).refine((v) => !v.includes("\0"), { error: "参数包含非法字符" }))
    .max(100, { error: "参数不能超过 100 个" })
    .default([]),
  env: z.record(envKeySchema, z.string().max(4000, { error: "环境变量值过长" })).default({}),
});

export function validateMcpConfig(raw: unknown): McpServerConfig {
  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) {
    throw new McpConfigError(parsed.error.issues[0]?.message ?? "MCP 服务器配置不合法。");
  }
  if (parsed.data.command.includes("\0")) {
    throw new McpConfigError("启动命令包含非法字符。");
  }
  if (parsed.data.env.NODE_OPTIONS !== undefined) {
    throw new McpConfigError("不允许配置 NODE_OPTIONS 环境变量。");
  }
  return {
    transport: "stdio",
    command: parsed.data.command,
    args: [...parsed.data.args],
    env: { ...parsed.data.env },
  };
}

export function parseStoredConfig(value: unknown): McpServerConfig {
  const parsed = configSchema.safeParse(value);
  if (!parsed.success) {
    throw new McpConfigError("数据源配置已损坏，请重新编辑保存。");
  }
  return parsed.data;
}

export function parseEnvText(text: string): Record<string, string> {
  const env: Record<string, string> = {};
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) {
      throw new McpConfigError(`环境变量行格式无效：${line.slice(0, 40)}`);
    }
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1);
    if (!envKeySchema.safeParse(key).success) {
      throw new McpConfigError(`环境变量名不合法：${key.slice(0, 40)}`);
    }
    if (value.includes("\0")) {
      throw new McpConfigError("环境变量值包含非法字符。");
    }
    env[key] = value;
  }
  return env;
}

export function loadMcpRuntimeConfig(env: Record<string, string | undefined> = process.env): McpRuntimeConfig {
  const readInt = (name: string, fallback: number): number => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) return fallback;
    return value;
  };
  return {
    timeoutMs: readInt("MCP_TIMEOUT_MS", DEFAULT_MCP_TIMEOUT_MS),
    maxResultBytes: readInt("MCP_RESULT_MAX_BYTES", DEFAULT_MCP_RESULT_MAX_BYTES),
    publicReadRateLimit: readInt("MCP_PUBLIC_READ_RATE_LIMIT", DEFAULT_MCP_PUBLIC_READ_RATE_LIMIT),
    accountReadRateLimit: readInt("MCP_ACCOUNT_READ_RATE_LIMIT", DEFAULT_MCP_ACCOUNT_READ_RATE_LIMIT),
  };
}

const REDACTED = "***";

/** 替换错误消息中出现的配置 env 值，并截断，避免泄露密钥。 */
export function redactMcpMessage(
  message: string,
  config: Pick<McpServerConfig, "env">,
  maxLength = 500,
): string {
  let result = message || "MCP 调用失败。";
  const values = Object.values(config.env)
    .filter((value) => value.length > 0)
    .sort((a, b) => b.length - a.length);
  for (const value of values) {
    result = result.split(value).join(REDACTED);
  }
  if (result.length > maxLength) {
    return `${result.slice(0, maxLength)}…（已截断）`;
  }
  return result;
}
