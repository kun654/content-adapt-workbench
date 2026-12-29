import { z } from "zod";

/**
 * 将 MCP 工具自带的 JSON Schema 转成 Zod 校验器；失败时回退到对象校验，保证执行前仍有校验。
 */
export function convertToolInputSchema(inputSchema: unknown): z.ZodType {
  if (inputSchema === null || typeof inputSchema !== "object" || Array.isArray(inputSchema)) {
    return z.record(z.string(), z.unknown());
  }
  try {
    return z.fromJSONSchema(inputSchema as Parameters<typeof z.fromJSONSchema>[0]);
  } catch {
    return z.record(z.string(), z.unknown());
  }
}

export function parseToolArguments(
  inputSchema: unknown,
  args: unknown,
): { ok: true; data: unknown } | { ok: false; message: string } {
  const schema = convertToolInputSchema(inputSchema);
  const parsed = schema.safeParse(args);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  const message = parsed.error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}：` : "";
      return `${path}${issue.message}`;
    })
    .join("；");
  return { ok: false, message: message || "参数不符合工具 schema。" };
}

const MAX_TOOL_NAME_LENGTH = 64;

export function mcpSourceShortId(sourceId: string): string {
  return sourceId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) || "source";
}

export function mcpToolName(sourceId: string, toolName: string): string {
  const safeTool = toolName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const prefix = `mcp__${mcpSourceShortId(sourceId)}__`;
  const remaining = Math.max(1, MAX_TOOL_NAME_LENGTH - prefix.length);
  return `${prefix}${safeTool.slice(0, remaining)}`;
}
