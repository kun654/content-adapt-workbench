/* global chrome */
const $ = (id) => document.getElementById(id);
const STATUS_LABELS = {
  queued: "排队中",
  running: "执行中",
  filled: "已填好，待确认",
  needs_user: "需人工处理",
  published: "已发布",
  submission_unknown: "结果不确定",
  failed: "失败",
  cancelled: "已取消",
};
let currentStatus = null;

function send(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(response || {});
    });
  });
}

function platformName(name) {
  return { xiaohongshu: "小红书", douyin: "抖音", shipinhao: "视频号", wechat: "公众号" }[name] || name;
}

function setError(id, message) {
  const el = $(id);
  if (!message) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = message;
}

function render() {
  const status = currentStatus || {};
  const connected = Boolean(status.paired);
  const revoked = Boolean(status.revoked);
  const pill = $("status-pill");
  pill.textContent = connected ? "已连接" : "未连接";
  pill.className = `pill ${connected ? "pill-on" : "pill-off"}`;
  $("connect-section").hidden = connected;
  $("connected-section").hidden = !connected;
  if (!connected) {
    $("connect-hint").textContent = revoked
      ? "已在工作台断开连接。点击下方按钮重新连接。"
      : "启动本机工作台后扩展会自动连接，无需配对码。";
    $("connect-button").textContent = revoked ? "重新连接" : "连接工作台";
    setError("connect-error", status.lastError || "");
    return;
  }
  $("connected-url").textContent = status.baseUrl || "";
  $("version").textContent = status.version ? `扩展 v${status.version}` : "";
  const active = status.activeJob;
  const last = status.lastJob;
  const jobBox = $("job-box");
  if (active) {
    jobBox.hidden = false;
    $("job-text").textContent = `正在执行：${platformName(active.platform)} · ${
      active.mode === "fill" ? "填好待确认" : "自动发布"
    }${active.submitted ? "（已提交）" : ""}`;
    $("job-detail").hidden = true;
  } else if (last) {
    jobBox.hidden = false;
    $("job-text").textContent = `最近任务：${last.platform ? `${platformName(last.platform)} · ` : ""}${
      STATUS_LABELS[last.status] || last.status
    }`;
    if (last.errorMessage) {
      $("job-detail").hidden = false;
      $("job-detail").textContent = last.errorMessage;
    } else {
      $("job-detail").hidden = true;
    }
  } else {
    jobBox.hidden = true;
  }
  setError("last-error", status.lastError || "");
  const links = $("platform-links");
  links.textContent = "";
  for (const adapter of status.adapters || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ghost link-chip";
    button.textContent = platformName(adapter.platform);
    button.title = adapter.loginUrl;
    button.addEventListener("click", () => {
      chrome.tabs.create({ url: adapter.loginUrl });
    });
    links.appendChild(button);
  }
}

async function refresh() {
  const status = await send({ type: "GET_STATUS" });
  if (status && status.ok !== false) {
    currentStatus = status;
    render();
  }
  return status;
}

$("connect-button").addEventListener("click", async () => {
  const button = $("connect-button");
  button.disabled = true;
  setError("connect-error", "");
  const result = await send({ type: "CONNECT" });
  button.disabled = false;
  if (!result.ok) {
    setError("connect-error", result.error || "未检测到正在运行的本机工作台");
    return;
  }
  await refresh();
});

$("disconnect-button").addEventListener("click", async () => {
  const button = $("disconnect-button");
  button.disabled = true;
  const result = await send({ type: "DISCONNECT" });
  button.disabled = false;
  if (!result.ok) {
    setError("last-error", result.error || "断开失败");
    return;
  }
  await refresh();
});

$("open-workbench").addEventListener("click", () => {
  const url = (currentStatus && currentStatus.baseUrl) || "http://127.0.0.1:3000";
  chrome.tabs.create({ url });
});

refresh();
setInterval(() => {
  if (currentStatus && (currentStatus.paired || !currentStatus.revoked)) refresh();
}, 5000);
