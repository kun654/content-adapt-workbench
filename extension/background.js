/* global chrome, importScripts */
importScripts("shared.js", "adapters.js");

const P = self.WBPublishShared;
const A = self.WBPublishAdapters;
const VERSION = chrome.runtime.getManifest().version;
const PENDING_RESULTS_KEY = "wbPendingResults";
const POLL_ALARM = "wb-extension-poll";

let polling = false;
let connecting = null;
let activeJob = null;
const finalizedJobs = new Set();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getConfig() {
  const data = await chrome.storage.local.get(["wbBaseUrl", "wbToken", "wbDeviceId"]);
  return {
    baseUrl: P.normalizeBaseUrl(data.wbBaseUrl),
    token: data.wbToken || null,
    deviceId: data.wbDeviceId || null,
  };
}

async function setLastError(message) {
  await chrome.storage.local.set({ wbLastError: message || null });
}

async function handleAuthLost() {
  polling = false;
  await chrome.storage.local.remove(["wbToken", "wbDeviceId"]);
  await chrome.storage.local.set({
    wbRevoked: true,
    wbLastError: "扩展连接已断开，请在扩展弹窗点击「重新连接」",
    wbLastJob: null,
  });
}

function isLoginUrl(url, adapter) {
  return P.regexMatches(url, adapter.loginPatterns);
}

function isPublishHost(url, adapter) {
  try {
    return new URL(url).host === new URL(adapter.publishUrl).host;
  } catch {
    return false;
  }
}

async function postEvent(jobId, payload) {
  const cfg = await getConfig();
  if (!cfg.token) return { ok: false, error: "not_paired" };
  try {
    const res = await fetch(`${cfg.baseUrl}/api/extension/jobs/${jobId}/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      await handleAuthLost();
      return { ok: false, unauthorized: true };
    }
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, networkError: true };
  }
}

async function postResult(jobId, result) {
  const cfg = await getConfig();
  if (!cfg.token) return { ok: false, error: "not_paired" };
  try {
    const res = await fetch(`${cfg.baseUrl}/api/extension/jobs/${jobId}/result`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.token}`,
      },
      body: JSON.stringify(result),
    });
    if (res.status === 401) {
      await handleAuthLost();
      return { ok: false, unauthorized: true };
    }
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, networkError: true };
  }
}

async function queuePendingResult(jobId, result) {
  const data = await chrome.storage.local.get([PENDING_RESULTS_KEY]);
  const list = Array.isArray(data[PENDING_RESULTS_KEY]) ? data[PENDING_RESULTS_KEY] : [];
  if (!list.some((item) => item.jobId === jobId)) {
    list.push({ jobId, result, queuedAt: new Date().toISOString() });
  }
  await chrome.storage.local.set({ [PENDING_RESULTS_KEY]: list });
}

async function flushPendingResults() {
  const cfg = await getConfig();
  if (!cfg.token) return;
  const data = await chrome.storage.local.get([PENDING_RESULTS_KEY]);
  const list = Array.isArray(data[PENDING_RESULTS_KEY]) ? data[PENDING_RESULTS_KEY] : [];
  if (!list.length) return;
  const remaining = [];
  for (const item of list) {
    const posted = await postResult(item.jobId, item.result);
    if (!posted.ok && !posted.unauthorized) remaining.push(item);
  }
  await chrome.storage.local.set({ [PENDING_RESULTS_KEY]: remaining });
}


function scheduleWatchdog(active) {
  if (active.watchdog) return;
  active.watchdog = setTimeout(() => {
    if (!activeJob || activeJob !== active || active.finalized) return;
    finalizeJob(
      active.job.jobId,
      {
        status: "submission_unknown",
        errorKind: "submit_unconfirmed",
        errorMessage: "点击发布后未在时限内确认结果，请到平台核对，不会自动重试",
      },
      active.tabId,
    );
  }, 45000);
}

async function finalizeJob(jobId, result, tabId) {
  const active = activeJob && activeJob.job.jobId === jobId ? activeJob : null;
  if (active) {
    if (active.finalized) return;
    active.finalized = true;
    if (active.watchdog) {
      clearTimeout(active.watchdog);
      active.watchdog = null;
    }
    if (active.heartbeatTimer) {
      clearInterval(active.heartbeatTimer);
      active.heartbeatTimer = null;
    }
  }
  if (finalizedJobs.has(jobId)) return;
  finalizedJobs.add(jobId);
  if (finalizedJobs.size > 100) {
    const first = finalizedJobs.values().next().value;
    if (first) finalizedJobs.delete(first);
  }

  const posted = await postResult(jobId, result);
  if (!posted.ok && !posted.unauthorized) {
    await queuePendingResult(jobId, result);
  }
  await chrome.storage.local.set({
    wbLastJob: {
      jobId,
      platform: active ? active.job.platform : "",
      mode: active ? active.job.mode : "",
      status: result.status,
      errorMessage: result.errorMessage || null,
      resultUrl: result.resultUrl || null,
      updatedAt: new Date().toISOString(),
    },
    wbLastError: posted.ok
      ? null
      : result.status === "published"
        ? "发布结果已在本机确认，但暂时无法写回工作台"
        : "任务结果暂时无法写回工作台，将自动重试",
  });

  const targetTabId = active ? active.tabId : tabId;
  if (targetTabId) {
    if (result.status === "published") {
      await chrome.tabs.remove(targetTabId).catch(() => undefined);
    } else {
      await chrome.tabs.update(targetTabId, { active: true }).catch(() => undefined);
    }
  }
  if (active) {
    if (active.resolve) active.resolve(result);
    if (activeJob === active) activeJob = null;
  }
}

async function waitForTabReady(tabId, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return null;
    if (tab.status === "complete" && tab.url) return tab;
    await sleep(500);
  }
  return null;
}

async function runJob(job) {
  if (activeJob) return;
  const adapter = A.getAdapter(job.platform);
  if (!adapter) {
    await finalizeJob(
      job.jobId,
      { status: "failed", errorKind: "extension_error", errorMessage: "扩展未配置该平台适配器" },
      null,
    );
    return;
  }
  let tab;
  try {
    tab = await chrome.tabs.create({ url: adapter.publishUrl, active: true });
  } catch (error) {
    await finalizeJob(
      job.jobId,
      {
        status: "failed",
        errorKind: "extension_error",
        errorMessage: `无法打开发布页：${error instanceof Error ? error.message : "未知错误"}`,
      },
      null,
    );
    return;
  }
  const tabId = tab.id;
  if (!tabId) {
    await finalizeJob(
      job.jobId,
      { status: "failed", errorKind: "extension_error", errorMessage: "无法获取发布页标签页" },
      null,
    );
    return;
  }
  let resolveCompletion;
  const completion = new Promise((resolve) => {
    resolveCompletion = resolve;
  });
  const active = {
    job,
    tabId,
    adapter,
    submitted: false,
    injected: false,
    finalized: false,
    watchdog: null,
    heartbeatTimer: null,
    resolve: resolveCompletion,
  };
  activeJob = active;
  active.heartbeatTimer = setInterval(() => {
    postEvent(job.jobId, { heartbeat: true }).catch(() => undefined);
  }, 20000);
  await chrome.storage.local.set({
    wbLastJob: {
      jobId: job.jobId,
      platform: job.platform,
      mode: job.mode,
      status: "running",
      errorMessage: null,
      resultUrl: null,
      updatedAt: new Date().toISOString(),
    },
  });

  try {
    const readyTab = await waitForTabReady(tabId, 30000);
    if (!readyTab) throw new Error("打开发布页超时");
    await sleep(1200);
    const latest = await chrome.tabs.get(tabId).catch(() => null);
    if (!latest) throw new Error("发布页标签页被关闭");
    const url = latest.url || "";
    if (isLoginUrl(url, adapter) || !isPublishHost(url, adapter)) {
      await finalizeJob(
        job.jobId,
        {
          status: "needs_user",
          errorKind: "login_required",
          errorMessage: "平台未登录或打开发布页被重定向，请先在已打开的标签页登录后重试",
        },
        tabId,
      );
      await completion;
      return;
    }
    let injected = false;
    let injectError = null;
    for (let attempt = 0; attempt < 3 && !injected; attempt += 1) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["shared.js", "adapters.js", "content.js"],
        });
        injected = true;
      } catch (error) {
        injectError = error;
        await sleep(800);
      }
    }
    if (!injected) {
      throw injectError instanceof Error ? injectError : new Error("注入页面脚本失败");
    }
    active.injected = true;
    let started = false;
    let startError = null;
    for (let attempt = 0; attempt < 3 && !started; attempt += 1) {
      try {
        const response = await chrome.tabs.sendMessage(tabId, { type: "START_JOB", job });
        if (!response || response.ok !== true) {
          throw new Error((response && response.error) || "页面未确认开始任务");
        }
        started = true;
      } catch (error) {
        startError = error;
        await sleep(600);
      }
    }
    if (!started) {
      throw startError instanceof Error ? startError : new Error("无法启动页面任务");
    }
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error("任务执行超时")), 10 * 60 * 1000);
    });
    try {
      await Promise.race([completion, timeoutPromise]);
    } catch (error) {
      if (!active.finalized) {
        await finalizeJob(
          job.jobId,
          active.submitted
            ? {
                status: "submission_unknown",
                errorKind: "submit_unconfirmed",
                errorMessage: "任务执行超时且已尝试提交，请到平台核对",
              }
            : {
                status: "failed",
                errorKind: "timeout",
                errorMessage: "任务执行超时",
              },
          tabId,
        );
        await completion;
      }
      void error;
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    if (!active.finalized) {
      await finalizeJob(
        job.jobId,
        {
          status: "failed",
          errorKind: "extension_error",
          errorMessage: error instanceof Error ? error.message : "扩展执行失败",
        },
        tabId,
      );
      await completion;
    }
  } finally {
    if (active.heartbeatTimer) {
      clearInterval(active.heartbeatTimer);
      active.heartbeatTimer = null;
    }
    if (active.watchdog) {
      clearTimeout(active.watchdog);
      active.watchdog = null;
    }
    if (activeJob === active) activeJob = null;
  }
}

async function pollOnce(waitSeconds) {
  if (activeJob) return false;
  const cfg = await getConfig();
  if (!cfg.token) return false;
  await flushPendingResults();
  let res;
  try {
    res = await fetch(`${cfg.baseUrl}/api/extension/poll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.token}`,
      },
      body: JSON.stringify({ waitSeconds, extensionVersion: VERSION }),
    });
  } catch {
    await setLastError("无法连接本机工作台，请确认工作台正在运行");
    await sleep(2000);
    return false;
  }
  if (res.status === 401) {
    await handleAuthLost();
    return false;
  }
  if (!res.ok) {
    await setLastError(`扩展轮询失败（${res.status}）`);
    await sleep(1500);
    return false;
  }
  let data;
  try {
    data = await res.json();
  } catch {
    return false;
  }
  await setLastError(null);
  if (data && data.job) {
    await runJob(data.job);
    return true;
  }
  return false;
}

async function pollLoop() {
  if (polling) return;
  polling = true;
  try {
    for (;;) {
      if (!polling) break;
      const cfg = await getConfig();
      if (!cfg.token) {
        polling = false;
        break;
      }
      if (activeJob) {
        await sleep(800);
        continue;
      }
      await pollOnce(20);
    }
  } finally {
    polling = false;
  }
}

function startPolling() {
  if (polling) return;
  const run = async () => {
    const cfg = await getConfig();
    if (!cfg.token) return;
    await pollLoop();
  };
  run().catch(() => {
    polling = false;
  });
}

function ensureAlarm() {
  chrome.alarms.create(POLL_ALARM, { periodInMinutes: 1 });
}

function extensionDisplayName() {
  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  if (/Edg\//.test(ua)) return "Edge 扩展";
  if (/Chrome\//.test(ua)) return "Chrome 扩展";
  return "浏览器扩展";
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function doAutoConnect(options) {
  if (activeJob) {
    return { ok: false, error: "有正在执行的发布任务，请稍后再重新连接" };
  }
  const existing = await getConfig();
  if (existing.token && !options.force) return { ok: true, baseUrl: existing.baseUrl };
  if (options.force) {
    await chrome.storage.local.set({ wbRevoked: false });
  } else {
    const stored = await chrome.storage.local.get(["wbRevoked"]);
    if (stored.wbRevoked) {
      return { ok: false, revoked: true, error: "扩展已断开，请在弹窗点击「重新连接」" };
    }
  }
  const data = await chrome.storage.local.get(["wbBaseUrl"]);
  const candidates = P.buildBaseUrlCandidates(data.wbBaseUrl);
  // 依次探测本机常见端口，找到工作台后自动注册设备并换取令牌；不弹配对码、不需要用户配置。
  for (const baseUrl of candidates) {
    let res;
    try {
      res = await fetchWithTimeout(
        `${baseUrl}/api/extension/connect`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Workbench-Extension-Client": "1",
          },
          body: JSON.stringify({
            name: extensionDisplayName(),
            extensionVersion: VERSION,
          }),
        },
        2500,
      );
    } catch {
      continue;
    }
    if (!res.ok) continue;
    let payload = {};
    try {
      payload = await res.json();
    } catch {
      payload = {};
    }
    if (!payload.token) continue;
    await chrome.storage.local.set({
      wbBaseUrl: baseUrl,
      wbToken: payload.token,
      wbDeviceId: payload.deviceId || null,
      wbRevoked: false,
      wbLastError: null,
      wbLastJob: null,
      [PENDING_RESULTS_KEY]: [],
    });
    ensureAlarm();
    startPolling();
    return { ok: true, baseUrl };
  }
  const message = "未检测到正在运行的本机工作台，请先启动工作台";
  await setLastError(message);
  return { ok: false, error: message };
}

async function autoConnect(options = {}) {
  if (connecting) return connecting;
  connecting = doAutoConnect(options).finally(() => {
    connecting = null;
  });
  return connecting;
}

async function ensureConnectedAndPoll() {
  const cfg = await getConfig();
  if (cfg.token) {
    startPolling();
    return { ok: true };
  }
  return autoConnect();
}

async function handleDisconnect() {
  if (activeJob) {
    return { ok: false, error: "有正在执行的发布任务，请先在浏览器标签页中处理后再断开连接" };
  }
  polling = false;
  finalizedJobs.clear();
  const cfg = await getConfig();
  if (cfg.token) {
    try {
      await fetchWithTimeout(
        `${cfg.baseUrl}/api/extension/disconnect`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.token}` },
        },
        3000,
      );
    } catch {
      // 工作台离线时仅清除本地连接状态，设备可在设置页手动撤销
    }
  }
  await chrome.storage.local.remove(["wbToken", "wbDeviceId", PENDING_RESULTS_KEY]);
  await chrome.storage.local.set({ wbRevoked: true, wbLastError: null, wbLastJob: null });
  return { ok: true };
}

async function handleStatus() {
  let cfg = await getConfig();
  const stored = await chrome.storage.local.get(["wbRevoked"]);
  if (!cfg.token && !stored.wbRevoked && !activeJob && !polling) {
    await autoConnect();
    cfg = await getConfig();
  }
  const data = await chrome.storage.local.get(["wbLastJob", "wbLastError"]);
  return {
    ok: true,
    paired: Boolean(cfg.token),
    revoked: Boolean(data.wbRevoked),
    baseUrl: cfg.baseUrl,
    version: VERSION,
    activeJob: activeJob
      ? {
          jobId: activeJob.job.jobId,
          platform: activeJob.job.platform,
          mode: activeJob.job.mode,
          submitted: activeJob.submitted,
        }
      : null,
    lastJob: data.wbLastJob || null,
    lastError: data.wbLastError || null,
    adapters: Object.values(A.adapters).map((adapter) => ({
      platform: adapter.platform,
      publishUrl: adapter.publishUrl,
      loginUrl: adapter.loginUrl || adapter.publishUrl,
      autoPublish: adapter.autoPublish !== false,
    })),
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return undefined;
  if (message.type === "CONNECT") {
    autoConnect({ force: true }).then(sendResponse);
    return true;
  }
  if (message.type === "DISCONNECT") {
    handleDisconnect().then(sendResponse);
    return true;
  }
  if (message.type === "GET_STATUS") {
    handleStatus().then(sendResponse);
    return true;
  }
  if (message.type === "JOB_EVENT") {
    (async () => {
      const active = activeJob && activeJob.job.jobId === message.jobId ? activeJob : null;
      if (active && /click_publish|submitting/i.test(message.step || "")) {
        active.submitted = true;
        scheduleWatchdog(active);
      }
      const result = await postEvent(message.jobId, {
        step: message.step,
        message: message.message,
        heartbeat: message.heartbeat === true,
      });
      sendResponse({ ok: result.ok === true });
    })();
    return true;
  }
  if (message.type === "JOB_RESULT") {
    (async () => {
      const active = activeJob && activeJob.job.jobId === message.jobId ? activeJob : null;
      const tabId = active ? active.tabId : sender && sender.tab ? sender.tab.id : null;
      await finalizeJob(message.jobId, message.result || {}, tabId);
      sendResponse({ ok: true });
    })();
    return true;
  }
  return undefined;
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "asset-transfer") return;
  const acks = new Map();
  let disconnected = false;
  port.onDisconnect.addListener(() => {
    disconnected = true;
    for (const entry of acks.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("素材传输端口已断开"));
    }
    acks.clear();
  });
  port.onMessage.addListener((message) => {
    if (!message || typeof message !== "object") return;
    if (message.type === "asset-ack") {
      const key = `${message.assetId}:${message.seq}`;
      const entry = acks.get(key);
      if (entry) {
        clearTimeout(entry.timer);
        acks.delete(key);
        entry.resolve();
      }
      return;
    }
    if (message.type === "asset-request") {
      streamAsset(port, acks, message.jobId, message.assetId, () => disconnected).catch((error) => {
        try {
          port.postMessage({
            type: "asset-error",
            assetId: message.assetId,
            message: error instanceof Error ? error.message : "素材传输失败",
          });
        } catch {
          // port 已断开
        }
      });
    }
  });
});

function bytesToBase64(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function streamAsset(port, acks, jobId, assetId, isDisconnected) {
  const cfg = await getConfig();
  if (!cfg.token || !jobId || !assetId) {
    port.postMessage({ type: "asset-error", assetId, message: "扩展未连接或任务参数无效" });
    return;
  }
  let res;
  try {
    res = await fetch(
      `${cfg.baseUrl}/api/extension/jobs/${encodeURIComponent(jobId)}/assets/${encodeURIComponent(assetId)}`,
      { headers: { Authorization: `Bearer ${cfg.token}` } },
    );
  } catch {
    port.postMessage({ type: "asset-error", assetId, message: "获取素材失败：无法连接工作台" });
    return;
  }
  if (!res.ok) {
    if (res.status === 401) await handleAuthLost();
    port.postMessage({
      type: "asset-error",
      assetId,
      message: `获取素材失败（${res.status}）`,
    });
    return;
  }
  const buffer = new Uint8Array(await res.arrayBuffer());
  const mimeType = res.headers.get("content-type") || "application/octet-stream";
  let filename = `asset-${assetId}`;
  const disposition = res.headers.get("content-disposition") || "";
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plainMatch = /filename="([^"]+)"/i.exec(disposition);
  if (utf8Match) {
    try {
      filename = decodeURIComponent(utf8Match[1]);
    } catch {
      filename = `asset-${assetId}`;
    }
  } else if (plainMatch) {
    filename = plainMatch[1];
  }
  port.postMessage({
    type: "asset-start",
    assetId,
    filename,
    mimeType,
    size: buffer.byteLength,
  });
  const CHUNK_SIZE = 128 * 1024;
  let seq = 0;
  for (let offset = 0; offset < buffer.byteLength; offset += CHUNK_SIZE, seq += 1) {
    if (isDisconnected()) throw new Error("素材传输端口已断开");
    const slice = buffer.subarray(offset, Math.min(offset + CHUNK_SIZE, buffer.byteLength));
    const data = bytesToBase64(slice);
    const key = `${assetId}:${seq}`;
    const ack = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        acks.delete(key);
        reject(new Error("素材传输确认超时"));
      }, 30000);
      acks.set(key, { resolve, reject, timer });
    });
    port.postMessage({ type: "asset-chunk", assetId, seq, data });
    await ack;
  }
  port.postMessage({ type: "asset-done", assetId });
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const active = activeJob;
  if (!active || active.tabId !== tabId || !active.injected || active.finalized) return;
  const url = changeInfo.url || tab.url;
  if (!url) return;
  if (active.submitted && P.regexMatches(url, active.adapter.publish && active.adapter.publish.successUrlPatterns)) {
    finalizeJob(
      active.job.jobId,
      { status: "published", resultUrl: url },
      tabId,
    ).catch(() => undefined);
    return;
  }
  if (active.submitted && isLoginUrl(url, active.adapter)) {
    finalizeJob(
      active.job.jobId,
      {
        status: "submission_unknown",
        errorKind: "submit_unconfirmed",
        errorMessage: "提交后跳转到登录页，请到平台核对是否已发布",
      },
      tabId,
    ).catch(() => undefined);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  const active = activeJob;
  if (!active || active.tabId !== tabId || active.finalized) return;
  if (active.submitted) {
    finalizeJob(
      active.job.jobId,
      {
        status: "submission_unknown",
        errorKind: "submit_unconfirmed",
        errorMessage: "提交后标签页被关闭，请到平台核对是否已发布",
      },
      null,
    ).catch(() => undefined);
  } else {
    finalizeJob(
      active.job.jobId,
      { status: "failed", errorKind: "extension_error", errorMessage: "发布页标签页被关闭" },
      null,
    ).catch(() => undefined);
  }
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== POLL_ALARM) return;
  if (activeJob) return;
  ensureConnectedAndPoll();
});

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
  ensureConnectedAndPoll();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
  ensureConnectedAndPoll();
});

ensureAlarm();
ensureConnectedAndPoll();
