import { createHash } from "node:crypto";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { z } from "zod";
import { stableStringify } from "../canonical";
import type { StoredToolResult, ToolRiskLevel } from "../types";

export const TOOL_ERROR_CODES = [
  "validation_error",
  "project_not_found",
  "project_out_of_scope",
  "revision_conflict",
  "idempotency_conflict",
  "memory_not_found",
  "memory_deleted",
  "budget_exceeded",
  "no_progress",
  "rate_limited",
  "not_granted",
  "tool_disabled",
  "timeout",
  "tool_error",
] as const;

export type ToolErrorCode = (typeof TOOL_ERROR_CODES)[number];

export class ToolExecutionError extends Error {
  readonly code: ToolErrorCode;
  readonly details?: unknown;

  constructor(code: ToolErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ToolExecutionError";
    this.code = code;
    this.details = details;
  }
}

export type ToolResultPayload =
  | { ok: true; data: unknown }
  | { ok: false; error: { code: string; message: string; details?: unknown } };

export type ToolContext = {
  runId: string;
  projectId: string;
  toolCallId: string;
};

export type ToolDefinition<TSchema extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  alwaysRequiresApproval?: boolean;
  proposalOnly?: boolean;
  schema: TSchema;
  execute: (input: z.output<TSchema>, context: ToolContext) => Promise<unknown> | unknown;
};

type StoredToolDefinition = {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  alwaysRequiresApproval?: boolean;
  proposalOnly?: boolean;
  schema: z.ZodType;
  fingerprint: string;
  execute: (input: unknown, context: ToolContext) => Promise<unknown> | unknown;
};

export type ToolSummary = {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  alwaysRequiresApproval: boolean;
  proposalOnly?: boolean;
};

export type ToolExecutionDecision =
  | { action: "execute" }
  | { action: "replay"; result: StoredToolResult }
  | { action: "deny"; code: string; message: string };

export type ToolExecutionHooks = {
  beforeExecute?: (info: {
    toolName: string;
    toolCallId: string;
    args: unknown;
    idempotencyKey: string;
  }) => ToolExecutionDecision;
};

export function toolSuccessResult(data: unknown): StoredToolResult {
  const payload: ToolResultPayload = { ok: true, data };
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    details: payload,
  };
}

export function toolErrorResult(
  code: string,
  message: string,
  details?: unknown,
): StoredToolResult {
  const payload: ToolResultPayload = {
    ok: false,
    error: { code, message, ...(details === undefined ? {} : { details }) },
  };
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    details: payload,
    isError: true,
  };
}

function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}：` : "";
      return `${path}${issue.message}`;
    })
    .join("；");
}

function validationErrorText(toolName: string, error: z.ZodError): string {
  const payload: ToolResultPayload = {
    ok: false,
    error: {
      code: "validation_error",
      message: `工具 ${toolName} 参数校验失败：${formatZodIssues(error)}`,
    },
  };
  return JSON.stringify(payload);
}

function toolDefinitionFingerprint(
  definition: Pick<ToolDefinition, "name" | "riskLevel" | "schema" | "proposalOnly">,
): string {
  const payload = stableStringify({
    name: definition.name,
    riskLevel: definition.riskLevel,
    ...(definition.proposalOnly ? { proposalOnly: true } : {}),
    parameters: z.toJSONSchema(definition.schema),
  });
  return createHash("sha256").update(payload).digest("hex");
}

export class ToolRegistry {
  private readonly tools = new Map<string, StoredToolDefinition>();

  register<TSchema extends z.ZodType>(definition: ToolDefinition<TSchema>): void {
    if (!definition.name.trim()) {
      throw new Error("工具名称不能为空。");
    }
    if (!definition.riskLevel) {
      throw new Error(`工具 ${definition.name} 必须显式声明风险级别。`);
    }
    if (this.tools.has(definition.name)) {
      throw new Error(`工具 ${definition.name} 已注册。`);
    }
    this.tools.set(definition.name, {
      name: definition.name,
      description: definition.description,
      riskLevel: definition.riskLevel,
      ...(definition.alwaysRequiresApproval === undefined
        ? {}
        : { alwaysRequiresApproval: definition.alwaysRequiresApproval }),
      ...(definition.proposalOnly ? { proposalOnly: true } : {}),
      schema: definition.schema,
      fingerprint: toolDefinitionFingerprint(definition),
      execute: definition.execute as (input: unknown, context: ToolContext) => Promise<unknown> | unknown,
    });
  }

  getFingerprint(name: string): string | undefined {
    return this.tools.get(name)?.fingerprint;
  }

  async executeRegistered(
    name: string,
    rawArgs: unknown,
    context: ToolContext,
  ): Promise<StoredToolResult> {
    const definition = this.tools.get(name);
    if (!definition) {
      return toolErrorResult("tool_error", `工具 ${name} 不存在。`);
    }
    const parsed = definition.schema.safeParse(rawArgs);
    if (!parsed.success) {
      return toolErrorResult(
        "validation_error",
        `工具 ${name} 参数校验失败：${formatZodIssues(parsed.error)}`,
      );
    }
    try {
      return toolSuccessResult(await definition.execute(parsed.data, context));
    } catch (error) {
      if (error instanceof ToolExecutionError) {
        return toolErrorResult(error.code, error.message, error.details);
      }
      if (error instanceof Error && error.name === "LeaseLostError") {
        throw error;
      }
      return toolErrorResult(
        "tool_error",
        error instanceof Error ? `工具执行失败：${error.message}` : "工具执行失败。",
      );
    }
  }

  get(name: string): ToolSummary | undefined {
    const tool = this.tools.get(name);
    if (!tool) return undefined;
    return {
      name: tool.name,
      description: tool.description,
      riskLevel: tool.riskLevel,
      alwaysRequiresApproval: tool.alwaysRequiresApproval ?? false,
      ...(tool.proposalOnly ? { proposalOnly: true } : {}),
    };
  }

  list(): ToolSummary[] {
    return [...this.tools.values()].map((tool) => ({
      name: tool.name,
      description: tool.description,
      riskLevel: tool.riskLevel,
      alwaysRequiresApproval: tool.alwaysRequiresApproval ?? false,
      ...(tool.proposalOnly ? { proposalOnly: true } : {}),
    }));
  }

  toAgentTools(context: Omit<ToolContext, "toolCallId">, hooks?: ToolExecutionHooks): AgentTool<object>[] {
    return [...this.tools.values()].map((tool) => {
      const definition = tool;
      const agentTool = {
        name: definition.name,
        label: definition.name,
        description: definition.description,
        parameters: z.toJSONSchema(definition.schema) as object,
        prepareArguments: (args: unknown) => {
          const parsed = definition.schema.safeParse(args);
          if (!parsed.success) {
            throw new Error(validationErrorText(definition.name, parsed.error));
          }
          return parsed.data;
        },
        execute: async (toolCallId: string, rawParams: unknown, signal?: AbortSignal) => {
          if (signal?.aborted) {
            return toolErrorResult("tool_error", "工具调用已取消。");
          }
          const parsed = definition.schema.safeParse(rawParams);
          if (!parsed.success) {
            return toolErrorResult("validation_error", validationErrorText(definition.name, parsed.error));
          }
          const idempotencyKey = `${context.runId}:${toolCallId}`;
          const decision = hooks?.beforeExecute?.({
            toolName: definition.name,
            toolCallId,
            args: parsed.data,
            idempotencyKey,
          }) ?? { action: "execute" as const };
          if (decision.action === "replay") {
            return decision.result;
          }
          if (decision.action === "deny") {
            return toolErrorResult(decision.code, decision.message);
          }
          try {
            const data = await definition.execute(parsed.data, {
              ...context,
              toolCallId,
            });
            return toolSuccessResult(data);
          } catch (error) {
            if (error instanceof ToolExecutionError) {
              return toolErrorResult(error.code, error.message, error.details);
            }
            if (error instanceof Error && error.name === "LeaseLostError") {
              throw error;
            }
            return toolErrorResult(
              "tool_error",
              error instanceof Error ? `工具执行失败：${error.message}` : "工具执行失败。",
            );
          }
        },
      };
      return agentTool as unknown as AgentTool<object>;
    });
  }
}
