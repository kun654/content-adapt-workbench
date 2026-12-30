import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ConnectorRequestError,
  fetchConnectorStatus,
  requestConnectorOpenLogin,
  requestConnectorSync,
} from "./client";

type Handler = (
  req: http.IncomingMessage,
  body: string,
  res: http.ServerResponse,
) => void;

let server: http.Server;
let baseUrl: string;
let handler: Handler;
const originalConnectorUrl = process.env.CONNECTOR_URL;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      handler(req, Buffer.concat(chunks).toString("utf8"), res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
  process.env.CONNECTOR_URL = baseUrl;
});

afterAll(async () => {
  process.env.CONNECTOR_URL = originalConnectorUrl;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
});

beforeEach(() => {
  process.env.CONNECTOR_URL = baseUrl;
  handler = (_req, _body, res) => {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "未设置 handler" }));
  };
});

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

describe("工作台侧连接器 HTTP client", () => {
  it("读取连接器状态并保留适配器版本、验证日期与配置错误", async () => {
    handler = (req, _body, res) => {
      expect(req.method).toBe("GET");
      expect(req.url).toBe("/status");
      sendJson(res, 200, {
        running: true,
        riskAccepted: true,
        paired: true,
        tokenId: "token-1",
        browserOpen: false,
        disabledPlatforms: [],
        adapters: [
          {
            platform: "xiaohongshu",
            displayName: "小红书",
            adapterVersion: "1.0.0",
            verifiedAt: null,
          },
        ],
        configErrors: { douyin: "配置缺失" },
        scheduler: { enabled: true, stoppedForLogin: false },
      });
    };
    const result = await fetchConnectorStatus(1000);
    expect(result).toEqual({
      reachable: true,
      status: {
        running: true,
        riskAccepted: true,
        paired: true,
        tokenId: "token-1",
        browserOpen: false,
        disabledPlatforms: [],
        adapters: [
          {
            platform: "xiaohongshu",
            displayName: "小红书",
            adapterVersion: "1.0.0",
            verifiedAt: null,
          },
        ],
        configErrors: { douyin: "配置缺失" },
        scheduler: { enabled: true, stoppedForLogin: false },
      },
    });
  });

  it("连接器不可达或返回异常结构时返回未运行", async () => {
    handler = (_req, _body, res) => {
      sendJson(res, 500, { error: "内部错误" });
    };
    expect(await fetchConnectorStatus(500)).toEqual({ reachable: false });

    handler = (_req, _body, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ running: "yes" }));
    };
    expect(await fetchConnectorStatus(500)).toEqual({ reachable: false });

    process.env.CONNECTOR_URL = "http://127.0.0.1:1";
    expect(await fetchConnectorStatus(300)).toEqual({ reachable: false });
    await expect(requestConnectorOpenLogin("xiaohongshu")).rejects.toThrow(
      /连接器未运行/,
    );
    await expect(requestConnectorSync("xiaohongshu")).rejects.toThrow(/连接器未运行/);
  });

  it("打开登录转发平台并传递连接器中文错误", async () => {
    let receivedBody = "";
    handler = (req, body, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe("/open-login");
      receivedBody = body;
      sendJson(res, 200, {
        ok: true,
        message: "已在本机连接器浏览器打开对应官方创作后台，请手动扫码或登录。",
      });
    };
    const result = await requestConnectorOpenLogin("xiaohongshu");
    expect(JSON.parse(receivedBody)).toEqual({ platform: "xiaohongshu" });
    expect(result.message).toContain("打开对应官方创作后台");

    handler = (_req, _body, res) => {
      sendJson(res, 403, {
        code: "risk_not_accepted",
        error: "使用连接器前需要先在连接器终端确认风险告知。",
      });
    };
    await expect(requestConnectorOpenLogin("xiaohongshu")).rejects.toThrow(
      ConnectorRequestError,
    );
    await expect(requestConnectorOpenLogin("xiaohongshu")).rejects.toThrow(/风险告知/);
  });

  it("触发同步转发平台与触发方式，校验返回结构并传递错误", async () => {
    let receivedBody = "";
    handler = (req, body, res) => {
      expect(req.method).toBe("POST");
      expect(req.url).toBe("/sync");
      receivedBody = body;
      sendJson(res, 200, {
        ok: true,
        platform: "douyin",
        batchId: "batch-1",
        adapterVersion: "1.0.0",
        status: "succeeded",
        recordCount: 2,
        errorKind: null,
        errorMessage: null,
        message: "同步完成：写入 2 条流量记录。",
      });
    };
    const outcome = await requestConnectorSync("douyin");
    expect(JSON.parse(receivedBody)).toEqual({ platform: "douyin", trigger: "manual" });
    expect(outcome).toMatchObject({ ok: true, platform: "douyin", recordCount: 2 });

    handler = (_req, _body, res) => {
      sendJson(res, 400, { error: "平台适配器不可用：配置缺失" });
    };
    await expect(requestConnectorSync("douyin")).rejects.toThrow(/平台适配器不可用/);

    handler = (_req, _body, res) => {
      sendJson(res, 200, { ok: "yes" });
    };
    await expect(requestConnectorSync("douyin")).rejects.toThrow(/无法解析/);
  });
});
