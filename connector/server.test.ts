import http from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectorRuntime } from "./runtime.ts";
import { startConnectorServer, type ConnectorServerHandle } from "./server.ts";

let handle: ConnectorServerHandle | null = null;

afterEach(async () => {
  if (handle) {
    await handle.close();
    handle = null;
  }
});

function makeRuntime(options?: { riskAccepted?: boolean }) {
  let riskAccepted = options?.riskAccepted ?? true;
  const pair = vi.fn(async (code: string) => {
    if (code === "BADCODE") {
      throw new Error("配对码无效或不存在");
    }
    return { tokenId: "token-1" };
  });
  const openLogin = vi.fn(async () => undefined);
  const sync = vi.fn(async (platform: "xiaohongshu" | "wechat" | "douyin" | "shipinhao", trigger: "manual" | "scheduled") => ({
    ok: true,
    platform,
    batchId: "00000000-0000-4000-8000-000000000001",
    adapterVersion: "1.0.0",
    status: "succeeded" as const,
    recordCount: 2,
    errorKind: null,
    errorMessage: null,
    message: `同步完成：${trigger} ${platform}`,
  }));
  const syncComments = vi.fn(async (platform: "xiaohongshu" | "wechat" | "douyin" | "shipinhao", trigger: "manual" | "scheduled") => ({
    ok: true,
    platform,
    batchId: "00000000-0000-4000-8000-000000000002",
    adapterVersion: "1.1.0",
    status: "succeeded" as const,
    commentCount: 2,
    errorKind: null,
    errorMessage: null,
    message: `评论同步完成：${trigger} ${platform}`,
  }));
  const prefill = vi.fn(async (payload: { platform: "xiaohongshu" | "wechat" | "douyin" | "shipinhao" }) => ({
    ok: true,
    platform: payload.platform,
    adapterVersion: "1.1.0",
    verifiedAt: null,
    fields: [{ key: "title" as const, label: "标题", status: "filled" as const }],
    manualFields: ["位置"],
    errorKind: null,
    errorMessage: null,
    message: "已预填，请检查并手动发布；连接器不会点击发布或提交。",
    fallbackToAssistA: false,
  }));
  const detectReceipt = vi.fn(async (payload: { platform: "xiaohongshu" | "wechat" | "douyin" | "shipinhao" }) => ({
    ok: false,
    platform: payload.platform,
    status: "not_found" as const,
    message: "未找到匹配作品",
    errorKind: null,
    errorMessage: null,
    adapterVersion: "1.1.0",
    verifiedAt: null,
    candidateCount: 0,
    receipt: null,
  }));
  const runtime: ConnectorRuntime = {
    getStatus: () => ({
      running: true,
      riskAccepted,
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
      scheduler: { enabled: true, stoppedForLogin: false },
    }),
    pair,
    openLogin,
    sync,
    syncComments,
    prefill,
    detectReceipt,
    setPlatformDisabled: vi.fn(),
  };
  return {
    runtime,
    spies: { pair, openLogin, sync, syncComments, prefill, detectReceipt },
    setRiskAccepted(value: boolean) {
      riskAccepted = value;
    },
  };
}

async function postJson(pathname: string, body: unknown) {
  return fetch(`${handle!.url}${pathname}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("连接器本地 HTTP API", () => {
  it("只监听 127.0.0.1 并提供状态接口", async () => {
    const { runtime } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });
    expect(handle.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(handle.url).not.toContain("0.0.0.0");
    expect(handle.url).not.toContain("localhost");
    const response = await fetch(`${handle.url}/status`);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      running: true,
      riskAccepted: true,
      paired: true,
      tokenId: "token-1",
      adapters: [{ platform: "xiaohongshu", adapterVersion: "1.0.0", verifiedAt: null }],
      scheduler: { enabled: true, stoppedForLogin: false },
    });
  });

  it("拒绝非回环 Host 或 Origin 的请求，防止 DNS 重绑定驱动本地 API", async () => {
    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const send = (headers: Record<string, string>, method = "GET", body?: string) =>
      new Promise<{ status: number; body: string }>((resolve, reject) => {
        const req = http.request(
          {
            host: "127.0.0.1",
            port: handle!.port,
            path: method === "GET" ? "/status" : "/sync",
            method,
            headers,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk: Buffer) => chunks.push(chunk));
            res.on("end", () =>
              resolve({
                status: res.statusCode ?? 0,
                body: Buffer.concat(chunks).toString("utf8"),
              }),
            );
          },
        );
        req.on("error", reject);
        if (body) {
          req.write(body);
        }
        req.end();
      });

    const badHost = await send({ Host: "evil.example" });
    expect(badHost.status).toBe(403);
    expect(badHost.body).toContain("本机回环");

    const badOrigin = await send(
      {
        Host: `127.0.0.1:${handle.port}`,
        Origin: "https://evil.example",
        "content-type": "application/json",
      },
      "POST",
      JSON.stringify({ platform: "xiaohongshu" }),
    );
    expect(badOrigin.status).toBe(403);
    expect(spies.sync).not.toHaveBeenCalled();

    const nullOrigin = await send(
      {
        Host: `127.0.0.1:${handle.port}`,
        Origin: "null",
        "content-type": "application/json",
      },
      "POST",
      JSON.stringify({ platform: "xiaohongshu" }),
    );
    expect(nullOrigin.status).toBe(403);
    expect(spies.sync).not.toHaveBeenCalled();

    const allowedOrigin = await send(
      {
        Host: `127.0.0.1:${handle.port}`,
        Origin: "http://127.0.0.1:3000",
        "content-type": "application/json",
      },
      "POST",
      JSON.stringify({ platform: "xiaohongshu" }),
    );
    expect(allowedOrigin.status).toBe(200);
    expect(spies.sync).toHaveBeenCalledTimes(1);
  });

  it("未确认风险告知时拒绝配对、打开登录、同步与预填，且不触发运行时动作", async () => {
    const { runtime, spies } = makeRuntime({ riskAccepted: false });
    handle = await startConnectorServer(runtime, { port: 0 });

    for (const [pathname, body] of [
      ["/pair", { code: "ABCD1234" }],
      ["/open-login", { platform: "xiaohongshu" }],
      ["/sync", { platform: "xiaohongshu" }],
      ["/prefill", { platform: "xiaohongshu" }],
      ["/detect-receipt", { platform: "xiaohongshu" }],
    ] as const) {
      const response = await postJson(pathname, body);
      expect(response.status, pathname).toBe(403);
      const data = await response.json();
      expect(data).toMatchObject({ code: "risk_not_accepted" });
      expect(data.error).toContain("风险告知");
    }
    expect(spies.pair).not.toHaveBeenCalled();
    expect(spies.openLogin).not.toHaveBeenCalled();
    expect(spies.sync).not.toHaveBeenCalled();
    expect(spies.prefill).not.toHaveBeenCalled();
    expect(spies.detectReceipt).not.toHaveBeenCalled();

    const status = await fetch(`${handle.url}/status`);
    expect((await status.json()).riskAccepted).toBe(false);
  });

  it("配对接口校验请求并返回 tokenId；配对失败返回中文错误", async () => {
    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const empty = await postJson("/pair", { code: "  " });
    expect(empty.status).toBe(400);
    expect((await empty.json()).error).toContain("配对码不能为空");

    const bad = await postJson("/pair", { code: "BADCODE" });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("配对码无效或不存在");

    const ok = await postJson("/pair", { code: "ABCD1234" });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, paired: true, tokenId: "token-1" });
    expect(spies.pair).toHaveBeenCalledWith("ABCD1234");
  });

  it("平台禁用接口校验平台与布尔值并转交运行时", async () => {
    const { runtime } = makeRuntime();
    const setPlatformDisabled = runtime.setPlatformDisabled as ReturnType<typeof vi.fn>;
    handle = await startConnectorServer(runtime, { port: 0 });

    const invalidPlatform = await postJson("/platform-state", {
      platform: "tiktok",
      disabled: true,
    });
    expect(invalidPlatform.status).toBe(400);
    const invalidValue = await postJson("/platform-state", {
      platform: "douyin",
      disabled: "yes",
    });
    expect(invalidValue.status).toBe(400);
    expect(setPlatformDisabled).not.toHaveBeenCalled();

    const disabled = await postJson("/platform-state", {
      platform: "douyin",
      disabled: true,
    });
    expect(disabled.status).toBe(200);
    expect(setPlatformDisabled).toHaveBeenCalledWith("douyin", true);
    const body = (await disabled.json()) as { message: string };
    expect(body.message).toContain("已禁用");

    const enabled = await postJson("/platform-state", {
      platform: "douyin",
      disabled: false,
    });
    expect(enabled.status).toBe(200);
    expect(setPlatformDisabled).toHaveBeenCalledWith("douyin", false);
  });

  it("打开登录只转交白名单平台，非法平台被拒绝", async () => {
    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const invalid = await postJson("/open-login", { platform: "kuaishou" });
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error).toContain("不支持的平台");
    expect(spies.openLogin).not.toHaveBeenCalled();

    const ok = await postJson("/open-login", { platform: "douyin" });
    expect(ok.status).toBe(200);
    expect((await ok.json()).message).toContain("打开");
    expect(spies.openLogin).toHaveBeenCalledWith("douyin");
  });

  it("同步接口校验平台与触发方式并返回同步结果", async () => {
    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const badPlatform = await postJson("/sync", { platform: "kuaishou" });
    expect(badPlatform.status).toBe(400);
    const badTrigger = await postJson("/sync", {
      platform: "xiaohongshu",
      trigger: "auto",
    });
    expect(badTrigger.status).toBe(400);

    const ok = await postJson("/sync", { platform: "wechat", trigger: "scheduled" });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({
      ok: true,
      platform: "wechat",
      status: "succeeded",
      recordCount: 2,
    });
    expect(spies.sync).toHaveBeenCalledWith("wechat", "scheduled");

    const manual = await postJson("/sync", { platform: "xiaohongshu" });
    expect(manual.status).toBe(200);
    expect(spies.sync).toHaveBeenLastCalledWith("xiaohongshu", "manual");
  });

  it("评论同步接口校验风险告知、平台与触发方式并返回结果", async () => {
    const denied = makeRuntime({ riskAccepted: false });
    handle = await startConnectorServer(denied.runtime, { port: 0 });
    const blocked = await postJson("/sync-comments", { platform: "xiaohongshu" });
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).code).toBe("risk_not_accepted");
    expect(denied.spies.syncComments).not.toHaveBeenCalled();
    await handle.close();
    handle = null;

    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const badPlatform = await postJson("/sync-comments", { platform: "kuaishou" });
    expect(badPlatform.status).toBe(400);
    const badTrigger = await postJson("/sync-comments", {
      platform: "xiaohongshu",
      trigger: "auto",
    });
    expect(badTrigger.status).toBe(400);
    expect(spies.syncComments).not.toHaveBeenCalled();

    const ok = await postJson("/sync-comments", {
      platform: "wechat",
      trigger: "scheduled",
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({
      ok: true,
      platform: "wechat",
      status: "succeeded",
      commentCount: 2,
    });
    expect(spies.syncComments).toHaveBeenCalledWith("wechat", "scheduled");

    const manual = await postJson("/sync-comments", { platform: "xiaohongshu" });
    expect(manual.status).toBe(200);
    expect(spies.syncComments).toHaveBeenLastCalledWith("xiaohongshu", "manual");
  });

  it("预填接口校验平台、字段与素材清单后转交运行时，并拒绝非白名单平台", async () => {
    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const invalidPlatform = await postJson("/prefill", { platform: "kuaishou" });
    expect(invalidPlatform.status).toBe(400);
    expect(spies.prefill).not.toHaveBeenCalled();

    const missingFields = await postJson("/prefill", { platform: "xiaohongshu" });
    expect(missingFields.status).toBe(400);
    expect(spies.prefill).not.toHaveBeenCalled();

    const ok = await postJson("/prefill", {
      platform: "xiaohongshu",
      projectId: "00000000-0000-4000-8000-000000000001",
      fields: { title: "标题", body: "正文", tags: ["标签"], intro: "", coverText: "" },
      assets: [],
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({
      ok: true,
      platform: "xiaohongshu",
      adapterVersion: "1.1.0",
      fields: [{ key: "title", status: "filled" }],
    });
    expect(spies.prefill).toHaveBeenCalledWith({
      platform: "xiaohongshu",
      projectId: "00000000-0000-4000-8000-000000000001",
      fields: { title: "标题", body: "正文", tags: ["标签"], intro: "", coverText: "" },
      assets: [],
    });
  });

  it("回执检测接口校验平台与时间窗口后转交运行时", async () => {
    const { runtime, spies } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const invalid = await postJson("/detect-receipt", {
      projectId: "00000000-0000-4000-8000-000000000001",
      platform: "kuaishou",
      title: "作品",
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2026-12-02T00:00:00.000Z",
    });
    expect(invalid.status).toBe(400);

    const badWindow = await postJson("/detect-receipt", {
      projectId: "00000000-0000-4000-8000-000000000001",
      platform: "xiaohongshu",
      title: "作品",
      windowStart: "bad",
      windowEnd: "2026-12-02T00:00:00.000Z",
    });
    expect(badWindow.status).toBe(400);
    expect(spies.detectReceipt).not.toHaveBeenCalled();

    const ok = await postJson("/detect-receipt", {
      projectId: "00000000-0000-4000-8000-000000000001",
      platform: "xiaohongshu",
      title: "作品",
      link: null,
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2026-12-02T00:00:00.000Z",
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ status: "not_found" });
    expect(spies.detectReceipt).toHaveBeenCalledWith({
      projectId: "00000000-0000-4000-8000-000000000001",
      platform: "xiaohongshu",
      title: "作品",
      link: null,
      windowStart: "2026-12-01T00:00:00.000Z",
      windowEnd: "2026-12-02T00:00:00.000Z",
    });
  });

  it("处理非法 JSON、未知路由与方法错误", async () => {
    const { runtime } = makeRuntime();
    handle = await startConnectorServer(runtime, { port: 0 });

    const badJson = await postJson("/sync", "{bad");
    expect(badJson.status).toBe(400);
    const arrayJson = await postJson("/sync", "[]");
    expect(arrayJson.status).toBe(400);

    const notFound = await postJson("/unknown", {});
    expect(notFound.status).toBe(404);
    const wrongMethod = await fetch(`${handle.url}/sync`);
    expect(wrongMethod.status).toBe(405);
    const statusPost = await postJson("/status", {});
    expect(statusPost.status).toBe(405);
  });
});
