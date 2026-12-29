import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { loadMcpRuntimeConfig, type McpRuntimeConfig } from "./config";
import type { McpCallOutcome, McpDiscoveredTool, McpServerConfig } from "./types";

export class McpTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`MCP 调用超时（${timeoutMs}ms）。`);
    this.name = "McpTimeoutError";
  }
}

export class McpConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpConnectionError";
  }
}

type RuntimeOptions = {
  env?: Record<string, string | undefined>;
  config?: McpRuntimeConfig;
};

function runtimeOf(options?: RuntimeOptions): McpRuntimeConfig {
  return options?.config ?? loadMcpRuntimeConfig(options?.env ?? process.env);
}

async function withClient<T>(
  config: McpServerConfig,
  timeoutMs: number,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  if (!config.command.trim()) {
    throw new McpConnectionError("MCP 启动命令不能为空。");
  }
  const transport = new StdioClientTransport({
    command: config.command,
    args: config.args,
    // StdioClientTransport 会合并 getDefaultEnvironment() 与这里传入的 env；
    // 只传入按白名单过滤的安全默认环境 + 用户配置的 env，不泄露工作台环境变量。
    env: { ...getDefaultEnvironment(), ...config.env },
    stderr: "ignore",
    cwd: process.cwd(),
  });
  const client = new Client({ name: "content-adapt-workbench", version: "0.1.0" });
  let timer: NodeJS.Timeout | undefined;
  let timedOut = false;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new McpTimeoutError(timeoutMs));
    }, timeoutMs);
    timer.unref?.();
  });
  try {
    const run = (async () => {
      await client.connect(transport);
      return operation(client);
    })();
    return await Promise.race([run, timeoutPromise]);
  } catch (error) {
    if (timedOut) {
      throw new McpTimeoutError(timeoutMs);
    }
    if (error instanceof McpTimeoutError) throw error;
    if (error instanceof McpConnectionError) throw error;
    throw new McpConnectionError(error instanceof Error ? error.message : "MCP 连接或调用失败。");
  } finally {
    if (timer) clearTimeout(timer);
    try {
      await client.close();
    } catch {
      // 忽略关闭错误
    }
    try {
      await transport.close();
    } catch {
      // 忽略关闭错误
    }
  }
}

export async function testMcpConnection(
  config: McpServerConfig,
  options?: RuntimeOptions,
): Promise<McpDiscoveredTool[]> {
  const runtime = runtimeOf(options);
  const result = await withClient(config, runtime.timeoutMs, (client) => client.listTools());
  const tools = Array.isArray(result.tools) ? result.tools : [];
  return tools
    .map((tool) => {
      const rawAnnotations = tool.annotations;
      const annotations =
        rawAnnotations && typeof rawAnnotations === "object"
          ? {
              ...(typeof rawAnnotations.readOnlyHint === "boolean"
                ? { readOnlyHint: rawAnnotations.readOnlyHint }
                : {}),
              ...(typeof rawAnnotations.destructiveHint === "boolean"
                ? { destructiveHint: rawAnnotations.destructiveHint }
                : {}),
              ...(typeof rawAnnotations.title === "string"
                ? { title: rawAnnotations.title }
                : {}),
            }
          : undefined;
      const inputSchema =
        tool.inputSchema && typeof tool.inputSchema === "object" && !Array.isArray(tool.inputSchema)
          ? (tool.inputSchema as Record<string, unknown>)
          : { type: "object", properties: {} };
      return {
        name: String(tool.name),
        description: typeof tool.description === "string" ? tool.description : "",
        inputSchema,
        ...(annotations && Object.keys(annotations).length > 0 ? { annotations } : {}),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function truncateUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {
  if (Buffer.byteLength(text, "utf8") <= maxBytes) {
    return { text, truncated: false };
  }
  let result = "";
  let bytes = 0;
  for (const char of text) {
    const charBytes = Buffer.byteLength(char, "utf8");
    if (bytes + charBytes > maxBytes) break;
    result += char;
    bytes += charBytes;
  }
  return { text: `${result}\n…（结果已截断）`, truncated: true };
}

export async function callMcpTool(
  config: McpServerConfig,
  toolName: string,
  args: Record<string, unknown>,
  options?: RuntimeOptions,
): Promise<McpCallOutcome> {
  const runtime = runtimeOf(options);
  const result = await withClient(config, runtime.timeoutMs, (client) =>
    client.callTool({ name: toolName, arguments: args }),
  );
  const isError = result.isError === true;
  let serialized = "";
  if (typeof result.content === "string") {
    serialized = result.content;
  } else if (Array.isArray(result.content)) {
    serialized = result.content
      .map((block) => {
        if (block && typeof block === "object" && "type" in block) {
          const typed = block as { type?: unknown; text?: unknown };
          if (typed.type === "text" && typeof typed.text === "string") return typed.text;
        }
        return JSON.stringify(block);
      })
      .join("\n");
  }
  if (!serialized && result.structuredContent !== undefined) {
    serialized = JSON.stringify(result.structuredContent);
  }
  if (!serialized) {
    serialized = JSON.stringify(result.content ?? result);
  }
  const { text, truncated } = truncateUtf8(serialized, runtime.maxResultBytes);
  return { text, truncated, isError };
}
