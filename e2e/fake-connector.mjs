import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { randomUUID } from "node:crypto";

const port = Number(process.env.CONNECTOR_PORT || "17891");
const host = "127.0.0.1";
const workbenchUrl = (process.env.WORKBENCH_URL || "http://127.0.0.1:3100").replace(/\/+$/, "");
const platforms = ["xiaohongshu", "wechat", "douyin", "shipinhao"];
const configs = new Map(
  platforms.map((platform) => {
    const config = JSON.parse(
      fs.readFileSync(
        path.resolve(process.cwd(), "connector", "adapters", platform, "adapter.config.json"),
        "utf8",
      ),
    );
    return [platform, config];
  }),
);
const adapters = platforms.map((platform) => {
  const config = configs.get(platform);
  return {
    platform,
    displayName: config.displayName,
    adapterVersion: config.adapterVersion,
    verifiedAt: config.verifiedAt ?? null,
  };
});

let token = null;
let tokenId = null;
let modes = { xiaohongshu: "ok", wechat: "ok", douyin: "ok", shipinhao: "ok" };
let prefillModes = { xiaohongshu: "ok", wechat: "ok", douyin: "ok", shipinhao: "ok" };
let receiptModes = { xiaohongshu: "matched", wechat: "matched", douyin: "matched", shipinhao: "matched" };
let commentModes = { xiaohongshu: "ok", wechat: "ok", douyin: "ok", shipinhao: "ok" };
let prefillDelayMs = 0;
let lastPrefill = null;
let lastDetection = null;
const openedLogins = [];
let disabledPlatforms = [];

function shanghaiDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

async function callWorkbench(pathname, payload, withToken = false) {
  const headers = { "content-type": "application/json" };
  if (withToken) {
    if (!token) {
      return { status: 401, data: { error: "连接器尚未配对，请先在设置页生成配对码并完成配对。" } };
    }
    headers.authorization = `Bearer ${token}`;
  }
  try {
    const response = await fetch(`${workbenchUrl}${pathname}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return { status: response.status, data: data || {} };
  } catch (error) {
    return {
      status: 0,
      data: {
        error: `无法连接工作台（${workbenchUrl}）：${error instanceof Error ? error.message : String(error)}`,
      },
    };
  }
}

function statusPayload() {
  return {
    running: true,
    riskAccepted: true,
    paired: Boolean(token),
    tokenId,
    browserOpen: false,
    adapters,
    disabledPlatforms,
    scheduler: { enabled: true, stoppedForLogin: false },
  };
}

function sampleRecords(platform, statDate) {
  const config = adapters.find((item) => item.platform === platform);
  const displayName = config?.displayName ?? platform;
  const published = new Date();
  published.setUTCDate(published.getUTCDate() - 2);
  return [
    {
      statDate,
      externalId: `fake-${platform}-1`,
      title: `${displayName}同步样例作品一`,
      link: `https://example.invalid/${platform}/work/fake-1`,
      publishedAt: published.toISOString(),
      views: 1200,
      likes: 80,
      comments: 6,
      shares: 3,
      favorites: 20,
      followerDelta: 4,
      raw: { source: "fake-connector" },
    },
    {
      statDate,
      externalId: `fake-${platform}-2`,
      title: `${displayName}同步样例作品二`,
      link: `https://example.invalid/${platform}/work/fake-2`,
      publishedAt: published.toISOString(),
      views: 640,
      likes: 32,
      comments: 2,
      shares: 1,
      favorites: 9,
      followerDelta: -1,
      raw: { source: "fake-connector" },
    },
  ];
}

async function handlePair(req, res) {
  const body = await readJson(req);
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code) {
    sendJson(res, 400, { error: "配对码不能为空。" });
    return;
  }
  const result = await callWorkbench("/api/connector/pair", { code });
  if (result.status !== 200 || typeof result.data.token !== "string") {
    sendJson(res, 400, {
      error: typeof result.data.error === "string" ? result.data.error : "配对失败，请稍后重试。",
    });
    return;
  }
  token = result.data.token;
  tokenId = result.data.tokenId;
  sendJson(res, 200, {
    ok: true,
    paired: true,
    tokenId,
    message: "配对成功，访问令牌已保存在连接器本地状态文件。",
  });
}

async function handleSync(req, res) {
  const body = await readJson(req);
  const platform = body.platform;
  const trigger = body.trigger === "scheduled" ? "scheduled" : "manual";
  if (!platforms.includes(platform)) {
    sendJson(res, 400, { error: "不支持的平台。" });
    return;
  }
  if (disabledPlatforms.includes(platform)) {
    sendJson(res, 409, { error: "平台已禁用，请先启用后再同步。" });
    return;
  }
  if (!token) {
    sendJson(res, 400, { error: "连接器尚未配对，请先在设置页生成配对码并完成配对。" });
    return;
  }
  const adapter = adapters.find((item) => item.platform === platform);
  const adapterVersion = adapter?.adapterVersion ?? "1.1.0";
  const batchId = randomUUID();
  const startedAt = new Date();
  const mode = modes[platform] || "ok";
  let payload;
  if (mode === "login_required") {
    payload = {
      batchId,
      platform,
      adapterVersion,
      trigger,
      status: "login_required",
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      errorKind: "login_required",
      errorMessage:
        "平台登录已过期或尚未登录，请点击「打开登录」在本机连接器浏览器中手动扫码/登录后重试。",
      records: [],
    };
  } else if (mode === "failed") {
    payload = {
      batchId,
      platform,
      adapterVersion,
      trigger,
      status: "failed",
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      errorKind: "network",
      errorMessage: "网络失败：无法打开平台页面，请检查网络连接后重试。",
      records: [],
    };
  } else {
    payload = {
      batchId,
      platform,
      adapterVersion,
      trigger,
      status: "succeeded",
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      errorKind: null,
      errorMessage: null,
      records: sampleRecords(platform, shanghaiDateKey()),
    };
  }

  const ingest = await callWorkbench("/api/connector/ingest", payload, true);
  if (ingest.status !== 200) {
    sendJson(res, 400, {
      error:
        typeof ingest.data.error === "string"
          ? ingest.data.error
          : "同步结果回传工作台失败，请检查连接器令牌是否有效。",
    });
    return;
  }
  const recordCount = Number(ingest.data.recordCount || 0);
  let message;
  if (payload.status === "succeeded") {
    message = `同步完成：写入 ${recordCount} 条流量记录。`;
  } else if (payload.status === "login_required") {
    message = `需重新登录（登录过期）：${payload.errorMessage}`;
  } else {
    message = `同步失败（网络失败）：${payload.errorMessage}`;
  }
  sendJson(res, 200, {
    ok: payload.status === "succeeded",
    platform,
    batchId,
    adapterVersion,
    status: ingest.data.status || payload.status,
    recordCount,
    errorKind: payload.errorKind,
    errorMessage: payload.errorMessage,
    message,
  });
}

function sampleComments(platform) {
  const displayName = adapters.find((item) => item.platform === platform)?.displayName ?? platform;
  const workTitle = `${displayName}同步样例作品一`;
  const workExternalId = `fake-${platform}-1`;
  const commentedAt = "2026-12-22T09:00:00.000Z";
  return [
    {
      commentId: `fake-${platform}-comment-1`,
      workExternalId,
      workTitle,
      authorName: "用户A",
      content: "请问这个教程适合新手吗？",
      likeCount: 12,
      replyCount: 1,
      commentedAt,
      raw: { source: "fake-connector" },
    },
    {
      commentId: `fake-${platform}-comment-2`,
      workExternalId,
      workTitle,
      authorName: "用户B",
      content: "不同意，这个价格太贵了，不值",
      likeCount: 3,
      replyCount: 0,
      commentedAt,
      raw: { source: "fake-connector" },
    },
    {
      commentId: `fake-${platform}-comment-3`,
      workExternalId,
      workTitle,
      authorName: "用户C",
      content: "希望出一期详细教程，求更新",
      likeCount: 30,
      replyCount: 2,
      commentedAt,
      raw: { source: "fake-connector" },
    },
    {
      commentId: `fake-${platform}-comment-4`,
      workExternalId,
      workTitle,
      authorName: "用户D",
      content: "怎么才能做好选题？",
      likeCount: 5,
      replyCount: 0,
      commentedAt,
      raw: { source: "fake-connector" },
    },
  ];
}

async function handleSyncComments(req, res) {
  const body = await readJson(req);
  const platform = body.platform;
  const trigger = body.trigger === "scheduled" ? "scheduled" : "manual";
  if (!platforms.includes(platform)) {
    sendJson(res, 400, { error: "不支持的平台。" });
    return;
  }
  if (!token) {
    sendJson(res, 400, { error: "连接器尚未配对，请先在设置页生成配对码并完成配对。" });
    return;
  }
  const adapter = adapters.find((item) => item.platform === platform);
  const adapterVersion = adapter?.adapterVersion ?? "1.1.0";
  const batchId = randomUUID();
  const startedAt = new Date();
  const mode = commentModes[platform] || "ok";
  let payload;
  if (mode === "login_required") {
    payload = {
      batchId,
      platform,
      adapterVersion,
      trigger,
      status: "login_required",
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      errorKind: "login_required",
      errorMessage: "平台登录已过期或尚未登录，请手动登录后重试评论同步。",
      comments: [],
    };
  } else if (mode === "failed") {
    payload = {
      batchId,
      platform,
      adapterVersion,
      trigger,
      status: "failed",
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      errorKind: "selector_missing",
      errorMessage: "评论页结构校验失败：平台页面可能已改版。",
      comments: [],
    };
  } else {
    payload = {
      batchId,
      platform,
      adapterVersion,
      trigger,
      status: "succeeded",
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      errorKind: null,
      errorMessage: null,
      comments: sampleComments(platform),
    };
  }
  const ingest = await callWorkbench("/api/connector/comments", payload, true);
  if (ingest.status !== 200) {
    sendJson(res, 400, {
      error:
        typeof ingest.data.error === "string"
          ? ingest.data.error
          : "评论同步结果回传工作台失败，请检查连接器令牌是否有效。",
    });
    return;
  }
  const commentCount = Number(ingest.data.commentCount || 0);
  let message;
  if (payload.status === "succeeded") {
    message = `评论同步完成：写入 ${commentCount} 条评论。`;
  } else if (payload.status === "login_required") {
    message = `需重新登录（登录过期）：${payload.errorMessage}`;
  } else {
    message = `评论同步失败（页面改版/选择器缺失）：${payload.errorMessage}`;
  }
  sendJson(res, 200, {
    ok: payload.status === "succeeded",
    platform,
    batchId,
    adapterVersion,
    status: ingest.data.status || payload.status,
    commentCount,
    errorKind: payload.errorKind,
    errorMessage: payload.errorMessage,
    message,
  });
}

async function handlePrefill(req, res) {
  const body = await readJson(req);
  const platform = body.platform;
  if (!platforms.includes(platform)) {
    sendJson(res, 400, { error: "不支持的平台。" });
    return;
  }
  if (!token) {
    sendJson(res, 400, { error: "连接器尚未配对，请先在设置页生成配对码并完成配对。" });
    return;
  }
  if (prefillDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, prefillDelayMs));
  }
  const config = configs.get(platform);
  const adapter = adapters.find((item) => item.platform === platform);
  lastPrefill = body;
  const mode = prefillModes[platform] || "ok";
  if (mode === "login_required") {
    sendJson(res, 200, {
      ok: false,
      platform,
      adapterVersion: adapter.adapterVersion,
      verifiedAt: adapter.verifiedAt,
      fields: [],
      manualFields: config.publish?.manualFields ?? [],
      errorKind: "login_required",
      errorMessage: "平台登录已过期或尚未登录，请手动登录后重试预填。",
      message: "平台登录已过期或尚未登录，请手动登录后重试预填。已回退发布辅助 A。",
      fallbackToAssistA: true,
    });
    return;
  }
  if (mode === "failed") {
    sendJson(res, 200, {
      ok: false,
      platform,
      adapterVersion: adapter.adapterVersion,
      verifiedAt: adapter.verifiedAt,
      fields: [],
      manualFields: config.publish?.manualFields ?? [],
      errorKind: "selector_missing",
      errorMessage: "发布页结构校验失败：缺少页面结构锚点。页面可能已改版。",
      message: "发布页结构校验失败：页面可能已改版，已停止预填并回退发布辅助 A。",
      fallbackToAssistA: true,
    });
    return;
  }
  const fieldsCfg = config.publish?.fields ?? {};
  const manualFields = config.publish?.manualFields ?? [];
  const fields = [];
  const labels = {
    title: "标题",
    body: "正文",
    tags: "标签",
    intro: "简介",
    coverText: "封面文案",
  };
  const inputFields = body.fields ?? {};
  for (const key of Object.keys(labels)) {
    if (!fieldsCfg[key]) {
      fields.push({
        key,
        label: labels[key],
        status: "skipped",
        reason: "平台不支持自动预填，请手动填写。",
      });
      continue;
    }
    const value =
      key === "tags" ? (Array.isArray(inputFields.tags) ? inputFields.tags.join(" ") : "") : inputFields[key] ?? "";
    if (!String(value).trim()) {
      fields.push({ key, label: labels[key], status: "skipped", reason: "字段为空，未填写。" });
    } else {
      fields.push({ key, label: labels[key], status: "filled" });
    }
  }
  const assets = Array.isArray(body.assets) ? body.assets : [];
  if (!config.publish?.upload) {
    fields.push({ key: "assets", label: "图片素材", status: "skipped", reason: "平台不支持自动上传素材，请手动上传。" });
  } else if (assets.length === 0) {
    fields.push({ key: "assets", label: "图片素材", status: "skipped", reason: "没有可上传的素材，请手动上传。" });
  } else {
    fields.push({
      key: "assets",
      label: "图片素材",
      status: "filled",
      reason: `已通过文件输入上传 ${assets.length} 个素材。`,
    });
  }
  sendJson(res, 200, {
    ok: true,
    platform,
    adapterVersion: adapter.adapterVersion,
    verifiedAt: adapter.verifiedAt,
    fields,
    manualFields,
    errorKind: null,
    errorMessage: null,
    message: "已预填，请检查并手动发布；连接器不会点击发布或提交。",
    fallbackToAssistA: false,
  });
}

async function handleDetectReceipt(req, res) {
  const body = await readJson(req);
  const platform = body.platform;
  if (!platforms.includes(platform)) {
    sendJson(res, 400, { error: "不支持的平台。" });
    return;
  }
  if (!token) {
    sendJson(res, 400, { error: "连接器尚未配对，请先在设置页生成配对码并完成配对。" });
    return;
  }
  const adapter = adapters.find((item) => item.platform === platform);
  const mode = receiptModes[platform] || "matched";
  lastDetection = body;
  const base = {
    platform,
    adapterVersion: adapter.adapterVersion,
    verifiedAt: adapter.verifiedAt,
    candidateCount: 0,
    receipt: null,
  };
  if (mode === "not_found") {
    sendJson(res, 200, {
      ...base,
      ok: false,
      status: "not_found",
      message: "未在作品列表中找到标题与发布时间窗口匹配的作品，未自动写入回执，请手动填写。",
      errorKind: null,
      errorMessage: null,
    });
    return;
  }
  if (mode === "ambiguous") {
    sendJson(res, 200, {
      ...base,
      ok: false,
      status: "ambiguous",
      candidateCount: 2,
      message: "按标题和发布时间窗口找到 2 个候选作品，无法唯一确认，请手动填写发布回执。",
      errorKind: null,
      errorMessage: null,
    });
    return;
  }
  if (mode === "failed") {
    sendJson(res, 200, {
      ...base,
      ok: false,
      status: "failed",
      message: "平台登录已过期或尚未登录，已停止检测发布结果。",
      errorKind: "login_required",
      errorMessage: "平台登录已过期或尚未登录，已停止检测发布结果。",
    });
    return;
  }
  const link =
    typeof body.link === "string" && body.link.trim()
      ? body.link.trim()
      : `https://example.invalid/${platform}/work/fake-published`;
  const result = await callWorkbench(
    "/api/connector/receipt",
    {
      projectId: body.projectId,
      platform,
      status: "published",
      source: "connector",
      publishedAt: new Date().toISOString(),
      link,
    },
    true,
  );
  if (result.status !== 200 || !result.data.receipt) {
    sendJson(res, 200, {
      ...base,
      ok: false,
      status: "failed",
      message:
        "回执回写工作台失败：" +
        (typeof result.data.error === "string" ? result.data.error : "请检查连接器令牌是否有效。"),
      errorKind: "network",
      errorMessage: typeof result.data.error === "string" ? result.data.error : "回执回写失败",
    });
    return;
  }
  sendJson(res, 200, {
    ...base,
    ok: true,
    status: "matched",
    candidateCount: 1,
    message: `已在作品列表中唯一匹配到「${body.title}」，将写回发布回执。`,
    errorKind: null,
    errorMessage: null,
    receipt: result.data.receipt,
  });
}

async function handleRequest(req, res) {
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  if (url.pathname === "/status" && req.method === "GET") {
    sendJson(res, 200, statusPayload());
    return;
  }
  if (url.pathname === "/__control" && req.method === "GET") {
    sendJson(res, 200, {
      ok: true,
      paired: Boolean(token),
      tokenId,
      modes,
      prefillModes,
      receiptModes,
      commentModes,
      lastPrefill,
      lastDetection,
      openedLogins,
    });
    return;
  }
  if (url.pathname === "/__control" && req.method === "POST") {
    const body = await readJson(req);
    if (body.reset === true) {
      token = null;
      tokenId = null;
      modes = { xiaohongshu: "ok", wechat: "ok", douyin: "ok", shipinhao: "ok" };
      prefillModes = { xiaohongshu: "ok", wechat: "ok", douyin: "ok", shipinhao: "ok" };
      receiptModes = { xiaohongshu: "matched", wechat: "matched", douyin: "matched", shipinhao: "matched" };
      commentModes = { xiaohongshu: "ok", wechat: "ok", douyin: "ok", shipinhao: "ok" };
      prefillDelayMs = 0;
      lastPrefill = null;
      lastDetection = null;
      openedLogins.length = 0;
      disabledPlatforms = [];
    }
    if (typeof body.prefillDelayMs === "number") {
      prefillDelayMs = Math.max(0, body.prefillDelayMs);
    }
    if (typeof body.platform === "string" && platforms.includes(body.platform)) {
      if (typeof body.mode === "string") {
        modes[body.platform] = body.mode;
      }
      if (typeof body.prefillMode === "string") {
        prefillModes[body.platform] = body.prefillMode;
      }
      if (typeof body.receiptMode === "string") {
        receiptModes[body.platform] = body.receiptMode;
      }
      if (typeof body.commentMode === "string") {
        commentModes[body.platform] = body.commentMode;
      }
    }
    sendJson(res, 200, {
      ok: true,
      paired: Boolean(token),
      modes,
      prefillModes,
      receiptModes,
      openedLogins,
    });
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 404, { error: "接口不存在。" });
    return;
  }
  try {
    if (url.pathname === "/pair") {
      await handlePair(req, res);
      return;
    }
    if (url.pathname === "/platform-state") {
      const body = await readJson(req);
      if (!platforms.includes(body.platform) || typeof body.disabled !== "boolean") {
        sendJson(res, 400, { error: "平台禁用参数不合法。" });
        return;
      }
      disabledPlatforms = body.disabled
        ? [...new Set([...disabledPlatforms, body.platform])]
        : disabledPlatforms.filter((item) => item !== body.platform);
      sendJson(res, 200, {
        ok: true,
        platform: body.platform,
        disabled: body.disabled,
        message: body.disabled ? "平台已禁用。" : "平台已启用。",
      });
      return;
    }
    if (url.pathname === "/open-login") {
      const body = await readJson(req);
      if (!platforms.includes(body.platform)) {
        sendJson(res, 400, { error: "不支持的平台。" });
        return;
      }
      if (disabledPlatforms.includes(body.platform)) {
        sendJson(res, 409, { error: "平台已禁用，请先启用后再操作。" });
        return;
      }
      openedLogins.push(body.platform);
      sendJson(res, 200, {
        ok: true,
        message: "已在本机连接器浏览器打开对应官方创作后台，请手动扫码或登录。",
      });
      return;
    }
    if (url.pathname === "/sync") {
      await handleSync(req, res);
      return;
    }
    if (url.pathname === "/sync-comments") {
      await handleSyncComments(req, res);
      return;
    }
    if (url.pathname === "/prefill") {
      await handlePrefill(req, res);
      return;
    }
    if (url.pathname === "/detect-receipt") {
      await handleDetectReceipt(req, res);
      return;
    }
    sendJson(res, 404, { error: "接口不存在。" });
  } catch (error) {
    sendJson(res, 500, {
      error: `假连接器内部错误：${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

const server = http.createServer((req, res) => {
  void handleRequest(req, res);
});

server.listen(port, host, () => {
  console.log(`fake connector listening on http://${host}:${port}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  server.closeAllConnections?.();
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
