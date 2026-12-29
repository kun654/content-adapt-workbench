import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type {
  ConnectorBatchPayload,
  ConnectorCommentBatchPayload,
} from "./contract.ts";
import {
  ingestBatchToWorkbench,
  ingestCommentsToWorkbench,
  pairWithWorkbench,
  WorkbenchClientError,
} from "./workbench-client.ts";

type Handler = (req: http.IncomingMessage, body: string, res: http.ServerResponse) => void;

let server: http.Server;
let baseUrl: string;
let handler: Handler;
const originalWorkbenchUrl = process.env.WORKBENCH_URL;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => handler(req, Buffer.concat(chunks).toString("utf8"), res));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  process.env.WORKBENCH_URL = originalWorkbenchUrl;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
});

beforeEach(() => {
  process.env.WORKBENCH_URL = baseUrl;
  handler = (_req, _body, res) => {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "未设置 handler" }));
  };
});

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

describe("连接器访问工作台接口的 client", () => {
  it("配对请求向工作台 /api/connector/pair 提交配对码并解析令牌", async () => {
    let receivedBody = "";
    handler = (req, body, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe("/api/connector/pair");
      receivedBody = body;
      sendJson(res, 200, { token: "wbct_abc", tokenId: "token-1" });
    };
    const result = await pairWithWorkbench("ABCD1234");
    expect(JSON.parse(receivedBody)).toEqual({ code: "ABCD1234" });
    expect(result).toEqual({ token: "wbct_abc", tokenId: "token-1" });
  });

  it("配对失败与缺少令牌字段时抛出中文错误", async () => {
    handler = (_req, _body, res) => {
      sendJson(res, 401, { error: "配对码已过期，请重新生成" });
    };
    await expect(pairWithWorkbench("ABCD1234")).rejects.toThrow(WorkbenchClientError);
    await expect(pairWithWorkbench("ABCD1234")).rejects.toThrow(/已过期/);

    handler = (_req, _body, res) => {
      sendJson(res, 200, { tokenId: "token-1" });
    };
    await expect(pairWithWorkbench("ABCD1234")).rejects.toThrow(/缺少令牌信息/);
  });

  it("ingest 带 Bearer 令牌回传批次并解析幂等结果", async () => {
    let receivedAuth = "";
    let receivedBody = "";
    handler = (req, body, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe("/api/connector/ingest");
      receivedAuth = req.headers.authorization ?? "";
      receivedBody = body;
      sendJson(res, 200, {
        batchId: "batch-1",
        status: "failed",
        recordCount: 0,
        duplicate: true,
      });
    };
    const payload: ConnectorBatchPayload = {
      batchId: "batch-1",
      platform: "xiaohongshu",
      adapterVersion: "1.0.0",
      trigger: "manual",
      status: "failed",
      startedAt: "2026-12-27T01:00:00.000Z",
      finishedAt: "2026-12-27T01:00:05.000Z",
      errorKind: "network",
      errorMessage: "网络失败",
      records: [],
    };
    const result = await ingestBatchToWorkbench("wbct_abc", payload);
    expect(receivedAuth).toBe("Bearer wbct_abc");
    expect(JSON.parse(receivedBody)).toEqual(payload);
    expect(result).toEqual({
      batchId: "batch-1",
      status: "failed",
      recordCount: 0,
      duplicate: true,
    });
  });

  it("ingest 令牌失效或工作台不可达时给出明确错误", async () => {
    handler = (_req, _body, res) => {
      sendJson(res, 401, { error: "连接器访问令牌无效或已撤销" });
    };
    const payload = {
      batchId: "batch-2",
      platform: "douyin",
      adapterVersion: "1.0.0",
      trigger: "manual",
      status: "succeeded",
      startedAt: "2026-12-27T01:00:00.000Z",
      finishedAt: "2026-12-27T01:00:05.000Z",
      errorKind: null,
      errorMessage: null,
      records: [],
    } as ConnectorBatchPayload;
    await expect(ingestBatchToWorkbench("wbct_revoked", payload)).rejects.toThrow(
      /无效或已撤销/,
    );

    handler = (_req, _body, res) => {
      sendJson(res, 200, { batchId: "batch-2", status: "unknown" });
    };
    await expect(ingestBatchToWorkbench("wbct_abc", payload)).rejects.toThrow(
      /批次状态无效/,
    );

    process.env.WORKBENCH_URL = "http://127.0.0.1:1";
    await expect(pairWithWorkbench("ABCD1234")).rejects.toThrow(/无法连接工作台/);
  });

  it("评论 ingest 带 Bearer 令牌回传批次并解析幂等结果", async () => {
    let receivedAuth = "";
    let receivedBody = "";
    handler = (req, body, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe("/api/connector/comments");
      receivedAuth = req.headers.authorization ?? "";
      receivedBody = body;
      sendJson(res, 200, {
        batchId: "cbatch-1",
        status: "succeeded",
        commentCount: 2,
        duplicate: true,
      });
    };
    const payload: ConnectorCommentBatchPayload = {
      batchId: "cbatch-1",
      platform: "xiaohongshu",
      adapterVersion: "1.1.0",
      trigger: "manual",
      status: "succeeded",
      startedAt: "2026-12-27T01:00:00.000Z",
      finishedAt: "2026-12-27T01:00:05.000Z",
      errorKind: null,
      errorMessage: null,
      comments: [
        {
          commentId: "c-1",
          workExternalId: "work-1",
          workTitle: "示例作品",
          authorName: "用户A",
          content: "请问适合新手吗？",
          likeCount: 2,
          replyCount: 0,
          commentedAt: "2026-12-21T02:00:00.000Z",
          raw: null,
        },
      ],
    };
    const result = await ingestCommentsToWorkbench("wbct_abc", payload);
    expect(receivedAuth).toBe("Bearer wbct_abc");
    expect(JSON.parse(receivedBody)).toEqual(payload);
    expect(result).toEqual({
      batchId: "cbatch-1",
      status: "succeeded",
      commentCount: 2,
      duplicate: true,
    });
  });

  it("评论 ingest 令牌失效或响应状态非法时给出明确错误", async () => {
    handler = (_req, _body, res) => {
      sendJson(res, 401, { error: "连接器访问令牌无效或已撤销" });
    };
    const payload = {
      batchId: "cbatch-2",
      platform: "douyin",
      adapterVersion: "1.1.0",
      trigger: "manual",
      status: "failed",
      startedAt: "2026-12-27T01:00:00.000Z",
      finishedAt: "2026-12-27T01:00:05.000Z",
      errorKind: "network",
      errorMessage: "网络失败",
      comments: [],
    } as ConnectorCommentBatchPayload;
    await expect(ingestCommentsToWorkbench("wbct_revoked", payload)).rejects.toThrow(
      /无效或已撤销/,
    );

    handler = (_req, _body, res) => {
      sendJson(res, 200, { batchId: "cbatch-2", status: "unknown" });
    };
    await expect(ingestCommentsToWorkbench("wbct_abc", payload)).rejects.toThrow(
      /评论批次状态无效/,
    );
  });
});
