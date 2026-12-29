// 本地 MCP stdio 测试夹具服务器：不访问网络，仅用于单测与 E2E。
// 提供 2 个只读工具（公开 / 账号）与写入 / 发布工具；写入可落测试日志。
import fs from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "workbench-mcp-fixture", version: "0.1.0" });

function textContent(value) {
  return {
    content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }],
  };
}

function appendLog(entry) {
  const logPath = process.env.FIXTURE_LOG_PATH;
  if (!logPath) return;
  fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, "utf8");
}

server.registerTool(
  "search_public_notes",
  {
    description: "搜索公开笔记（测试夹具只读工具）",
    inputSchema: {
      query: z.string().min(1, "query 不能为空"),
      mode: z.enum(["normal", "slow", "large", "error"]).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ query, mode }) => {
    if (query === "__leak_check__") {
      return textContent({
        hasWorkbenchLeakEnv: Boolean(process.env.WORKBENCH_LEAK_TEST),
        hasModelApiKeyEnv: Boolean(process.env.OPENAI_API_KEY),
      });
    }
    if (query === "__throw__") {
      throw new Error(`fixture failure ${process.env.FIXTURE_ACCOUNT_NOTE ?? "none"}`);
    }
    if (mode === "slow") {
      const delay = Number(process.env.FIXTURE_SLOW_MS ?? "1500");
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    if (mode === "large") {
      return textContent({ query, notes: "x".repeat(40_000) });
    }
    if (mode === "error") {
      return {
        isError: true,
        content: [{ type: "text", text: `fixture tool error for ${query}` }],
      };
    }
    return textContent({
      query,
      notes: [
        { id: "note-1", title: `${query} 的公开笔记一` },
        { id: "note-2", title: `${query} 的公开笔记二` },
      ],
    });
  },
);

server.registerTool(
  "read_account_stats",
  {
    description: "读取账号统计数据（测试夹具只读工具）",
    inputSchema: {
      platform: z.string().optional(),
    },
    annotations: { readOnlyHint: true },
  },
  async ({ platform }) =>
    textContent({
      platform: platform ?? "all",
      views: 1200,
      likes: 88,
      envConfigured: Boolean(process.env.FIXTURE_ACCOUNT_NOTE),
    }),
);

server.registerTool(
  "write_note",
  {
    description: "写入一条笔记（测试夹具写工具）",
    inputSchema: {
      title: z.string().min(1),
      body: z.string().min(1),
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
  async ({ title, body }) => {
    if (title.includes("__fail__")) {
      return {
        isError: true,
        content: [{ type: "text", text: "fixture write failed" }],
      };
    }
    if (title.includes("__throw__")) {
      throw new Error(`fixture write crashed ${process.env.FIXTURE_ACCOUNT_NOTE ?? "none"}`);
    }
    if (title.includes("__crash__")) {
      process.exit(1);
    }
    if (title.includes("__slow__")) {
      const delay = Number(process.env.FIXTURE_SLOW_MS ?? "1500");
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    appendLog({ tool: "write_note", title, body });
    return textContent({ ok: true, id: "note-1", title });
  },
);

server.registerTool(
  "publish_post",
  {
    description: "发布一篇文章（测试夹具发布工具）",
    inputSchema: {
      title: z.string().min(1),
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
  async ({ title }) => {
    if (title.includes("__fail__")) {
      return {
        isError: true,
        content: [{ type: "text", text: "fixture publish failed" }],
      };
    }
    appendLog({ tool: "publish_post", title });
    return textContent({ ok: true, id: "post-1", title });
  },
);

await server.connect(new StdioServerTransport());
