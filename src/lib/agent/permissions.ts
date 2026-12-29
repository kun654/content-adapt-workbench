import type { AgentPermissionMode, ToolRiskLevel } from "./types";

export type ToolPermissionDecision =
  | { action: "allow" }
  | { action: "require_approval"; reason: string }
  | { action: "deny"; reason: string };

export function decideToolPermission(input: {
  mode: AgentPermissionMode;
  riskLevel: ToolRiskLevel;
  alwaysRequiresApproval?: boolean;
  proposalOnly?: boolean;
}): ToolPermissionDecision {
  const {
    mode,
    riskLevel,
    alwaysRequiresApproval = false,
    proposalOnly = false,
  } = input;

  if (mode === "explore") {
    if (riskLevel === "read" || riskLevel === "external_read") {
      return { action: "allow" };
    }
    return {
      action: "deny",
      reason: proposalOnly
        ? "Explore 只读模式不允许创建外部写入/发布待执行任务，请切换到 Ask 或 Auto 模式。"
        : `Explore 只读模式不允许执行 ${riskLevel} 风险级别的工具，请切换到 Ask 或 Auto 模式。`,
    };
  }

  if (alwaysRequiresApproval) {
    return {
      action: "require_approval",
      reason: "该工具始终需要用户审批。",
    };
  }

  // 写入/发布提议工具只在本地创建待执行任务，不产生外部副作用；Ask/Auto 允许直接创建。
  if (proposalOnly) {
    return { action: "allow" };
  }

  if (mode === "ask") {
    if (riskLevel !== "read" && riskLevel !== "draft" && riskLevel !== "external_read") {
      return {
        action: "require_approval",
        reason: `Ask 模式执行 ${riskLevel} 风险工具需要用户审批。`,
      };
    }
  } else if (mode === "auto") {
    if (riskLevel === "external" || riskLevel === "irreversible") {
      return {
        action: "require_approval",
        reason: `Auto 模式执行 ${riskLevel} 风险工具仍需用户审批。`,
      };
    }
  }

  return { action: "allow" };
}
