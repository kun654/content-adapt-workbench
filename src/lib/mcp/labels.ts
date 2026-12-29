import type { ExternalActionStatus, McpCapability, McpSourceStatus } from "./types";

export const MCP_CAPABILITY_LABELS: Record<McpCapability, string> = {
  public_read: "公开只读",
  account_read: "账号只读",
  write: "写入",
  publish: "发布",
};

export const MCP_CAPABILITY_HINTS: Record<McpCapability, string> = {
  public_read: "公开数据，启用数据源并保存授权后默认放行（受限流约束）",
  account_read: "账号数据，需显式启用并强制限流",
  write: "仅允许 Agent 创建待执行任务，需人工逐条确认后才执行一次",
  publish: "仅允许 Agent 创建待执行任务，需人工逐条确认后才执行一次",
};

export const MCP_SOURCE_STATUS_LABELS: Record<McpSourceStatus, string> = {
  untested: "未测试",
  connected: "已连接",
  error: "连接失败",
  disabled: "已停用",
};

export const EXTERNAL_ACTION_STATUS_LABELS: Record<ExternalActionStatus, string> = {
  pending: "待确认",
  confirmed: "已确认",
  executing: "执行中",
  executed: "已执行",
  failed: "执行失败",
  rejected: "已拒绝",
  expired: "已过期",
  uncertain: "结果不确定",
};
