import { and, count, eq, gt, ne } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { mcpCallRecords } from "@/lib/db/schema";
import { loadMcpRuntimeConfig, RATE_LIMIT_WINDOW_MS, type McpRuntimeConfig } from "./config";
import {
  MCP_CAPABILITIES,
  type McpCapability,
  type McpDiscoveredTool,
  type McpToolAnnotations,
} from "./types";

const WRITE_NAME_PATTERN =
  /(write|create|update|delete|remove|post|publish|send|upload|comment|follow|like|message|reply|转发|发布|发送|写入|删除|修改|评论|点赞|关注|私信)/i;
const ACCOUNT_NAME_PATTERN =
  /(account|profile|stats|analytics|inbox|message|notification|my_|mine|private|会员|账号|账户|数据|私信|通知)/i;
const PUBLISH_NAME_PATTERN = /(publish|post|send|publish_post|发布|推送)/i;

export function isMcpCapability(value: unknown): value is McpCapability {
  return typeof value === "string" && (MCP_CAPABILITIES as readonly string[]).includes(value);
}

export function isReadCapability(capability: McpCapability): boolean {
  return capability === "public_read" || capability === "account_read";
}

export function isWriteCapability(capability: McpCapability): boolean {
  return capability === "write" || capability === "publish";
}

/**
 * 仅根据工具名与 annotations 生成分类建议；MCP 服务器自报的 readOnlyHint 只是不可信建议，
 * 最终分类与启用必须由用户保存确认。
 */
export function suggestCapability(tool: {
  name: string;
  annotations?: McpToolAnnotations;
}): McpCapability {
  const name = tool.name;
  const annotations = tool.annotations;
  const looksWrite =
    WRITE_NAME_PATTERN.test(name) ||
    annotations?.readOnlyHint === false ||
    annotations?.destructiveHint === true;
  if (looksWrite) {
    return PUBLISH_NAME_PATTERN.test(name) ? "publish" : "write";
  }
  if (ACCOUNT_NAME_PATTERN.test(name)) {
    return "account_read";
  }
  return "public_read";
}

export function defaultEnabledForSuggestion(capability: McpCapability): boolean {
  return capability === "public_read";
}

export class McpRateLimitError extends Error {
  readonly code = "rate_limited" as const;

  constructor(message: string) {
    super(message);
    this.name = "McpRateLimitError";
  }
}

export function checkPersistentRateLimit(
  db: Database,
  input: {
    sourceId: string;
    toolName: string;
    capability: McpCapability;
    now?: Date;
    config?: McpRuntimeConfig;
    env?: Record<string, string | undefined>;
  },
): void {
  if (!isReadCapability(input.capability)) return;
  const runtime = input.config ?? loadMcpRuntimeConfig(input.env ?? process.env);
  const limit =
    input.capability === "public_read"
      ? runtime.publicReadRateLimit
      : runtime.accountReadRateLimit;
  const now = input.now ?? new Date();
  const since = new Date(now.getTime() - RATE_LIMIT_WINDOW_MS);
  const used =
    db
      .select({ value: count() })
      .from(mcpCallRecords)
      .where(
        and(
          eq(mcpCallRecords.sourceId, input.sourceId),
          eq(mcpCallRecords.toolName, input.toolName),
          gt(mcpCallRecords.createdAt, since),
          ne(mcpCallRecords.status, "rate_limited"),
        ),
      )
      .get()?.value ?? 0;
  if (used >= limit) {
    throw new McpRateLimitError(
      `该数据源工具调用过于频繁，请稍后再试（每 60 秒最多 ${limit} 次）。`,
    );
  }
}

export type ActiveMcpTool = {
  sourceId: string;
  sourceName: string;
  toolName: string;
  capability: McpCapability;
  tool: McpDiscoveredTool;
};
