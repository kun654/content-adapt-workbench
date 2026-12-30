import http from "node:http";
import { ConnectorError } from "./adapters/common/errors.ts";
import {
  CONNECTOR_PLATFORM_IDS,
  type ConnectorPlatformId,
} from "./adapters/common/types.ts";
import type {
  ConnectorBatchTrigger,
  ConnectorPrefillPayload,
  ConnectorReceiptRequest,
} from "./contract.ts";
import {
  AdapterUnavailableError,
  PlatformDisabledError,
  type ConnectorRuntime,
} from "./runtime.ts";

export const CONNECTOR_HOST = "127.0.0.1";
export const DEFAULT_CONNECTOR_PORT = 17890;
const MAX_BODY_BYTES = 1024 * 1024;

type JsonObject = Record<string, unknown>;

export type ConnectorServerOptions = {
  port?: number;
};

export type ConnectorServerHandle = {
  server: http.Server;
  port: number;
  url: string;
  close(): Promise<void>;
};

class HttpError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: JsonObject,
): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<JsonObject> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      throw new HttpError(413, "请求体过大，连接器只接受小型 JSON 请求。");
    }
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, "请求体不是合法的 JSON。");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new HttpError(400, "请求体必须是 JSON 对象。");
  }
  return parsed as JsonObject;
}

function isLoopbackHostname(value: string | null | undefined): boolean {
  const raw = (value ?? "").trim().toLowerCase();
  if (!raw) {
    return false;
  }
  let host: string;
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    host = end >= 0 ? raw.slice(1, end) : raw.slice(1);
  } else {
    host = raw.split(":")[0] ?? "";
  }
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

// 仅允许回环 Host 与本机 Origin，防止 DNS 重绑定页面驱动本地 API。
function requireLoopbackRequest(req: http.IncomingMessage): void {
  if (!isLoopbackHostname(req.headers.host)) {
    throw new HttpError(
      403,
      "连接器接口仅允许本机回环访问（127.0.0.1 / localhost）。",
    );
  }
  const origin = req.headers.origin;
  if (origin === undefined) {
    return;
  }
  let originHostname: string;
  try {
    originHostname = new URL(origin).hostname;
  } catch {
    throw new HttpError(403, "连接器接口不接受来自非本机页面的请求。");
  }
  if (!isLoopbackHostname(originHostname)) {
    throw new HttpError(403, "连接器接口不接受来自非本机页面的请求。");
  }
}

function requireRiskAccepted(runtime: ConnectorRuntime): void {
  if (!runtime.getStatus().riskAccepted) {
    throw new HttpError(
      403,
      "使用连接器前需要先在连接器终端确认风险告知。",
      "risk_not_accepted",
    );
  }
}

function parsePlatform(value: unknown): ConnectorPlatformId {
  if (
    typeof value === "string" &&
    (CONNECTOR_PLATFORM_IDS as readonly string[]).includes(value)
  ) {
    return value as ConnectorPlatformId;
  }
  throw new HttpError(400, "不支持的平台，仅支持 xiaohongshu/wechat/douyin/shipinhao。");
}

function parseTrigger(value: unknown): ConnectorBatchTrigger {
  if (value === undefined || value === null || value === "manual") {
    return "manual";
  }
  if (value === "scheduled") {
    return "scheduled";
  }
  throw new HttpError(400, "触发方式无效，仅支持 manual 或 scheduled。");
}

function parsePrefillPayload(body: JsonObject): ConnectorPrefillPayload {
  const platform = parsePlatform(body.platform);
  if (typeof body.projectId !== "string" || !body.projectId.trim()) {
    throw new HttpError(400, "预填请求缺少项目标识。");
  }
  const rawFields = body.fields;
  if (typeof rawFields !== "object" || rawFields === null || Array.isArray(rawFields)) {
    throw new HttpError(400, "预填请求缺少字段内容。");
  }
  const fieldsRecord = rawFields as JsonObject;
  const readText = (key: string): string => {
    const value = fieldsRecord[key];
    if (typeof value !== "string") {
      throw new HttpError(400, `预填字段格式不正确：${key}`);
    }
    return value;
  };
  const rawTags = fieldsRecord.tags;
  if (
    !Array.isArray(rawTags) ||
    rawTags.some((tag) => typeof tag !== "string" || !tag.trim())
  ) {
    throw new HttpError(400, "预填字段格式不正确：tags");
  }
  if (!Array.isArray(body.assets)) {
    throw new HttpError(400, "预填请求缺少素材清单。");
  }
  const assets = body.assets.map((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new HttpError(400, "素材清单格式不正确。");
    }
    const record = item as JsonObject;
    if (
      typeof record.filename !== "string" ||
      typeof record.mimeType !== "string" ||
      typeof record.storagePath !== "string"
    ) {
      throw new HttpError(400, "素材清单格式不正确。");
    }
    return {
      filename: record.filename,
      mimeType: record.mimeType,
      storagePath: record.storagePath,
    };
  });
  return {
    platform,
    projectId: body.projectId.trim(),
    fields: {
      title: readText("title"),
      body: readText("body"),
      tags: rawTags as string[],
      intro: readText("intro"),
      coverText: readText("coverText"),
    },
    assets,
  };
}

function parseReceiptRequest(body: JsonObject): ConnectorReceiptRequest {
  const platform = parsePlatform(body.platform);
  if (typeof body.projectId !== "string" || !body.projectId.trim()) {
    throw new HttpError(400, "回执检测请求缺少项目标识。");
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    throw new HttpError(400, "回执检测请求缺少作品标题。");
  }
  const link = typeof body.link === "string" && body.link.trim() ? body.link.trim() : null;
  const windowStart = typeof body.windowStart === "string" ? body.windowStart.trim() : "";
  const windowEnd = typeof body.windowEnd === "string" ? body.windowEnd.trim() : "";
  if (!windowStart || !windowEnd || Number.isNaN(Date.parse(windowStart)) || Number.isNaN(Date.parse(windowEnd))) {
    throw new HttpError(400, "回执检测请求的时间窗口无效。");
  }
  return {
    projectId: body.projectId.trim(),
    platform,
    title,
    link,
    windowStart,
    windowEnd,
  };
}

function mapRuntimeError(error: unknown): HttpError {
  if (error instanceof HttpError) {
    return error;
  }
  if (error instanceof AdapterUnavailableError) {
    return new HttpError(400, error.message);
  }
  if (error instanceof PlatformDisabledError) {
    return new HttpError(409, error.message);
  }
  if (error instanceof ConnectorError) {
    return new HttpError(error.kind === "selector_missing" ? 400 : 502, error.message);
  }
  const message = error instanceof Error ? error.message : String(error);
  return new HttpError(500, `连接器处理请求失败：${message}`);
}

async function handleRequest(
  runtime: ConnectorRuntime,
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  requireLoopbackRequest(req);
  const method = req.method ?? "GET";
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const pathname = url.pathname;

  if (pathname === "/status") {
    if (method !== "GET") {
      throw new HttpError(405, "请求方法不支持。");
    }
    sendJson(res, 200, { ...runtime.getStatus() });
    return;
  }

  if (method !== "POST") {
    if (
      pathname === "/pair" ||
      pathname === "/platform-state" ||
      pathname === "/open-login" ||
      pathname === "/sync" ||
      pathname === "/sync-comments" ||
      pathname === "/prefill" ||
      pathname === "/detect-receipt"
    ) {
      throw new HttpError(405, "请求方法不支持。");
    }
    throw new HttpError(404, "接口不存在。");
  }

  const body = await readJsonBody(req);

  switch (pathname) {
    case "/pair": {
      requireRiskAccepted(runtime);
      const code = typeof body.code === "string" ? body.code.trim() : "";
      if (!code) {
        throw new HttpError(400, "配对码不能为空。");
      }
      try {
        const result = await runtime.pair(code);
        sendJson(res, 200, {
          ok: true,
          paired: true,
          tokenId: result.tokenId,
          message: "配对成功，访问令牌已保存在连接器本地状态文件。",
        });
        return;
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }
        const message = error instanceof Error ? error.message : "配对失败，请稍后重试。";
        throw new HttpError(400, message);
      }
    }
    case "/platform-state": {
      requireRiskAccepted(runtime);
      const platform = parsePlatform(body.platform);
      if (typeof body.disabled !== "boolean") {
        throw new HttpError(400, "缺少平台禁用状态。");
      }
      runtime.setPlatformDisabled(platform, body.disabled);
      sendJson(res, 200, {
        ok: true,
        platform,
        disabled: body.disabled,
        message: body.disabled
          ? "平台已禁用：打开登录与手动/定时同步都会跳过该平台。"
          : "平台已启用：可以继续打开登录与同步。",
      });
      return;
    }
    case "/open-login": {
      requireRiskAccepted(runtime);
      const platform = parsePlatform(body.platform);
      await runtime.openLogin(platform);
      sendJson(res, 200, {
        ok: true,
        message: "已在本机连接器浏览器打开对应官方创作后台，请手动扫码或登录。",
      });
      return;
    }
    case "/sync": {
      requireRiskAccepted(runtime);
      const platform = parsePlatform(body.platform);
      const trigger = parseTrigger(body.trigger);
      const outcome = await runtime.sync(platform, trigger);
      sendJson(res, 200, { ...outcome });
      return;
    }
    case "/sync-comments": {
      requireRiskAccepted(runtime);
      const platform = parsePlatform(body.platform);
      const trigger = parseTrigger(body.trigger);
      const outcome = await runtime.syncComments(platform, trigger);
      sendJson(res, 200, { ...outcome });
      return;
    }
    case "/prefill": {
      requireRiskAccepted(runtime);
      const payload = parsePrefillPayload(body);
      const outcome = await runtime.prefill(payload);
      sendJson(res, 200, { ...outcome });
      return;
    }
    case "/detect-receipt": {
      requireRiskAccepted(runtime);
      const input = parseReceiptRequest(body);
      const outcome = await runtime.detectReceipt(input);
      sendJson(res, 200, { ...outcome });
      return;
    }
    default:
      throw new HttpError(404, "接口不存在。");
  }
}

function resolvePort(options: ConnectorServerOptions): number {
  if (options.port !== undefined) {
    return options.port;
  }
  const raw = process.env.CONNECTOR_PORT?.trim();
  if (!raw) {
    return DEFAULT_CONNECTOR_PORT;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`CONNECTOR_PORT 必须是 1-65535 的整数，当前值为：${raw}`);
  }
  return parsed;
}

export async function startConnectorServer(
  runtime: ConnectorRuntime,
  options: ConnectorServerOptions = {},
): Promise<ConnectorServerHandle> {
  const requestedPort = resolvePort(options);
  const server = http.createServer((req, res) => {
    handleRequest(runtime, req, res).catch((error: unknown) => {
      const mapped = mapRuntimeError(error);
      if (!res.headersSent) {
        sendJson(res, mapped.status, {
          ok: false,
          error: mapped.message,
          ...(mapped.code ? { code: mapped.code } : {}),
        });
      } else {
        res.end();
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      server.off("listening", onListening);
      if (error.code === "EADDRINUSE") {
        reject(
          new Error(
            `连接器端口 ${requestedPort} 已被占用，请关闭占用该端口的程序或通过 CONNECTOR_PORT 指定其他端口。`,
          ),
        );
        return;
      }
      reject(new Error(`连接器无法监听 ${CONNECTOR_HOST}:${requestedPort}：${error.message}`));
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(requestedPort, CONNECTOR_HOST);
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : requestedPort;
  return {
    server,
    port,
    url: `http://${CONNECTOR_HOST}:${port}`,
    async close() {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    },
  };
}
