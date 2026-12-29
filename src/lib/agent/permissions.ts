import type { AgentPermissionMode, ToolRiskLevel } from "./types";

export type ToolPermissionDecision =
  | { action: "allow" }
  | { action: "require_approval"; reason: string }
  | { action: "deny"; reason: string };

export function decideToolPermission(input: {
  mode: AgentPermissionMode;
  riskLevel: ToolRiskLevel;
  alwaysRequiresApproval?: boolean;
}): ToolPermissionDecision {
  const { mode, riskLevel, alwaysRequiresApproval = false } = input;

  if (mode === "explore") {
    if (riskLevel === "read") {
      return { action: "allow" };
    }
    return {
      action: "deny",
      reason: `Explore 只读模式不允许执行 ${riskLevel} 风险级别的工具，请切换到 Ask 或 Auto 模式。`,
    };
  }

  if (mode === "ask") {
    if (riskLevel !== "read" && riskLevel !== "draft") {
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

  if (alwaysRequiresApproval) {
    return {
      action: "require_approval",
      reason: "该工具始终需要用户审批。",
    };
  }

  return { action: "allow" };
}
