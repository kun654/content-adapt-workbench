/* global chrome */
(function () {
  if (globalThis.__wbPublishContentLoaded) {
    return;
  }
  globalThis.__wbPublishContentLoaded = true;

  const P = globalThis.WBPublishShared;
  const A = globalThis.WBPublishAdapters;
  let currentJob = null;
  let busy = false;
  let assetPort = null;
  const pendingAssets = new Map();

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function sendRuntimeMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response);
        });
      } catch {
        resolve(null);
      }
    });
  }

  async function report(step, message, jobId) {
    const id = jobId || (currentJob && currentJob.jobId);
    if (!id) return;
    const response = await sendRuntimeMessage({
      type: "JOB_EVENT",
      jobId: id,
      step,
      message: message || "",
    });
    if (!response || response.ok !== true) {
      throw new AppError("extension_error", "无法向工作台回报进度");
    }
  }

  async function finish(result, jobId) {
    const id = jobId || (currentJob && currentJob.jobId);
    if (!id) return;
    await sendRuntimeMessage({ type: "JOB_RESULT", jobId: id, result });
  }

  class AppError extends Error {
    constructor(kind, message, status) {
      super(message);
      this.kind = kind;
      this.status = status || "failed";
    }
  }

  function roots() {
    const docs = [document];
    const visit = (doc, depth) => {
      if (depth > 2) return;
      let frames = [];
      try {
        frames = Array.from(doc.querySelectorAll("iframe"));
      } catch {
        return;
      }
      for (const frame of frames) {
        try {
          const child = frame.contentDocument;
          if (child && child.documentElement && !docs.includes(child)) {
            docs.push(child);
            visit(child, depth + 1);
          }
        } catch {
          // 跨域 iframe 无法访问
        }
      }
    };
    visit(document, 0);
    return docs;
  }

  function allElements(selector) {
    const result = [];
    for (const doc of roots()) {
      try {
        result.push(...Array.from(doc.querySelectorAll(selector)));
      } catch {
        // 忽略非法选择器
      }
    }
    return result;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    try {
      const style = el.ownerDocument.defaultView.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
        return false;
      }
      return el.getClientRects().length > 0;
    } catch {
      return false;
    }
  }

  function visibleText() {
    let text = "";
    for (const doc of roots()) {
      try {
        text += `\n${(doc.body && doc.body.innerText) || ""}`;
      } catch {
        // ignore
      }
    }
    return text;
  }

  function hasVisiblePasswordInput() {
    return allElements("input[type='password']").some(isVisible);
  }

  function currentBlocker(adapter) {
    return P.detectBlocker({
      url: location.href,
      hasPasswordInput: hasVisiblePasswordInput(),
      bodyText: visibleText(),
      adapter,
    });
  }

  function throwIfBlocked(adapter) {
    const blocker = currentBlocker(adapter);
    if (blocker) {
      throw new AppError(blocker.kind, blocker.message, "needs_user");
    }
  }

  function fieldHintText(el) {
    const win = el.ownerDocument.defaultView;
    const parts = [
      el.getAttribute("placeholder"),
      el.getAttribute("aria-label"),
      el.getAttribute("data-placeholder"),
      el.getAttribute("name"),
      el.getAttribute("id"),
      el.getAttribute("title"),
    ];
    if (el.labels && el.labels.length) {
      for (const label of el.labels) parts.push(label.innerText);
    }
    try {
      const label = el.closest("label");
      if (label) parts.push(label.innerText);
      const parent = el.parentElement;
      if (parent) parts.push(parent.getAttribute("placeholder"));
    } catch {
      // ignore
    }
    void win;
    return parts.filter(Boolean).join(" ").toLowerCase();
  }

  function findField(config, kind) {
    if (!config) return null;
    for (const selector of config.selectors || []) {
      for (const el of allElements(selector)) {
        if (!isVisible(el)) continue;
        if (kind === "title" && el.isContentEditable) continue;
        if (kind === "body" && el.tagName === "INPUT") continue;
        return el;
      }
    }
    const selector =
      kind === "title"
        ? "input:not([type='hidden']):not([type='file']):not([type='checkbox']):not([type='radio']), textarea"
        : "textarea, [contenteditable='true']";
    const candidates = allElements(selector).filter(isVisible);
    const hints = (config.hints || []).map((hint) => String(hint).toLowerCase());
    for (const hint of hints) {
      for (const el of candidates) {
        if (fieldHintText(el).includes(hint)) return el;
      }
    }
    return null;
  }

  function setNativeValue(el, value) {
    const win = el.ownerDocument.defaultView;
    const proto =
      el.tagName === "TEXTAREA"
        ? win.HTMLTextAreaElement.prototype
        : win.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    el.focus();
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new win.Event("input", { bubbles: true }));
    el.dispatchEvent(new win.Event("change", { bubbles: true }));
  }

  function setEditableValue(el, value) {
    const doc = el.ownerDocument;
    const win = doc.defaultView;
    el.focus();
    try {
      const selection = win.getSelection();
      if (selection) {
        const range = doc.createRange();
        range.selectNodeContents(el);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    } catch {
      // ignore
    }
    let inserted = false;
    try {
      inserted = doc.execCommand("insertText", false, value);
    } catch {
      inserted = false;
    }
    if (!inserted || !(el.innerText || "").trim()) {
      el.textContent = value;
    }
    try {
      el.dispatchEvent(
        new win.InputEvent("input", { bubbles: true, inputType: "insertText", data: value }),
      );
    } catch {
      el.dispatchEvent(new win.Event("input", { bubbles: true }));
    }
    el.dispatchEvent(new win.Event("change", { bubbles: true }));
  }

  function writeField(el, value) {
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
      setNativeValue(el, value);
    } else if (el.isContentEditable) {
      setEditableValue(el, value);
    } else {
      el.textContent = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function readField(el) {
    if (!el) return "";
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return el.value || "";
    return el.innerText || el.textContent || "";
  }

  function normalizeText(value) {
    return String(value || "")
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  async function clickMediaTab(adapter, kind) {
    const tabConfig = adapter.mediaTabs && adapter.mediaTabs[kind];
    if (!tabConfig) return;
    const texts = (tabConfig.texts || []).map((item) => item.toLowerCase());
    if (!texts.length) return;
    const candidates = allElements("button, [role='tab'], [role='button'], a, label, div, span")
      .filter(isVisible)
      .map((el) => ({ el, text: normalizeText(el.innerText || el.textContent) }))
      .filter((item) => item.text.length > 0 && item.text.length <= 24)
      .filter((item) => texts.some((needle) => item.text.toLowerCase().includes(needle)));
    if (!candidates.length) return;
    candidates.sort((a, b) => {
      const aExact = texts.includes(a.text.toLowerCase()) ? 0 : 1;
      const bExact = texts.includes(b.text.toLowerCase()) ? 0 : 1;
      return aExact - bExact;
    });
    candidates[0].el.click();
    await sleep(900);
  }

  async function waitForFileInput(adapter, kind, timeoutMs) {
    const uploadConfig = (adapter.upload && adapter.upload[kind]) || {};
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      for (const selector of uploadConfig.inputSelectors || []) {
        const found = allElements(selector).find((el) => el.tagName === "INPUT" && el.type === "file");
        if (found) return found;
      }
      const inputs = allElements("input[type='file']");
      const accepts = inputs.filter((el) => {
        const accept = String(el.getAttribute("accept") || "").toLowerCase();
        if (kind === "video") return accept.includes("video") || accept.includes("mp4");
        return accept.includes("image") || accept.includes("png") || accept.includes("jpg") || accept.includes("jpeg");
      });
      if (accepts.length > 0) return accepts[0];
      if (inputs.length === 1) return inputs[0];
      throwIfBlocked(adapter);
      await sleep(350);
    }
    return null;
  }

  function setFileInput(input, files) {
    const win = input.ownerDocument.defaultView;
    const DataTransferCtor = win.DataTransfer || DataTransfer;
    const dt = new DataTransferCtor();
    for (const file of files) dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new win.Event("input", { bubbles: true }));
    input.dispatchEvent(new win.Event("change", { bubbles: true }));
  }

  function uploadBusy(adapter, kind) {
    const uploadConfig = (adapter.upload && adapter.upload[kind]) || {};
    if (P.isUploadBusyText(visibleText(), uploadConfig.uploadingTexts)) return true;
    const indicators = allElements(
      "[class*='uploading'], [class*='upload-progress'], [class*='uploading-progress']",
    ).filter(isVisible);
    return indicators.length > 0;
  }

  async function waitForUploadDone(adapter, kind, jobId) {
    const uploadConfig = (adapter.upload && adapter.upload[kind]) || {};
    const timeoutMs = uploadConfig.waitTimeoutMs || 120000;
    const minSettleMs = uploadConfig.minSettleMs || 1500;
    const start = Date.now();
    let lastBusy = Date.now();
    let announced = false;
    for (;;) {
      if (Date.now() - start > timeoutMs) {
        throw new AppError("upload_failed", "素材上传等待超时，请检查平台页面");
      }
      throwIfBlocked(adapter);
      const busyNow = uploadBusy(adapter, kind);
      if (busyNow) {
        lastBusy = Date.now();
        if (!announced) {
          announced = true;
          await report("uploading", "素材上传中", jobId);
        }
      }
      const elapsed = Date.now() - start;
      if (elapsed >= minSettleMs && !busyNow && Date.now() - lastBusy >= 3000) {
        return;
      }
      await sleep(1000);
    }
  }

  async function fetchAssetFile(asset, jobId) {
    if (!assetPort) {
      assetPort = chrome.runtime.connect({ name: "asset-transfer" });
      assetPort.onDisconnect.addListener(() => {
        const error = new Error("素材传输连接已断开");
        for (const pending of pendingAssets.values()) pending.reject(error);
        pendingAssets.clear();
        assetPort = null;
      });
      assetPort.onMessage.addListener((msg) => {
        const pending = pendingAssets.get(msg.assetId);
        if (!pending) return;
        if (msg.type === "asset-start") {
          pending.filename = msg.filename;
          pending.mimeType = msg.mimeType;
          pending.chunks = [];
        } else if (msg.type === "asset-chunk") {
          try {
            const binary = atob(msg.data);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
            pending.chunks.push(bytes);
            assetPort.postMessage({ type: "asset-ack", assetId: msg.assetId, seq: msg.seq });
          } catch {
            pending.reject(new Error("素材数据解码失败"));
            pendingAssets.delete(msg.assetId);
          }
        } else if (msg.type === "asset-done") {
          try {
            const type = pending.mimeType || "application/octet-stream";
            const blob = new Blob(pending.chunks, { type });
            const file = new File([blob], pending.filename || `asset-${msg.assetId}`, { type });
            pending.resolve(file);
          } catch (error) {
            pending.reject(error instanceof Error ? error : new Error("素材组装失败"));
          }
          pendingAssets.delete(msg.assetId);
        } else if (msg.type === "asset-error") {
          pending.reject(new Error(msg.message || "素材下载失败"));
          pendingAssets.delete(msg.assetId);
        }
      });
    }
    return new Promise((resolve, reject) => {
      pendingAssets.set(asset.id, { resolve, reject, chunks: [] });
      assetPort.postMessage({ type: "asset-request", jobId, assetId: asset.id });
    });
  }

  function findPublishButton(adapter, initialButton) {
    const config = adapter.publish || {};
    const isUsable = (el) => {
      if (!el || !isVisible(el)) return false;
      if (el === initialButton) return false;
      if (el.disabled) return false;
      if (String(el.getAttribute("aria-disabled") || "").toLowerCase() === "true") return false;
      const text = normalizeText(el.innerText || el.textContent);
      if (!text || text.length > 24) return false;
      if (P.matchesAnyText(text, config.excludeTexts)) return false;
      return P.matchesAnyText(text, config.texts);
    };
    for (const selector of config.selectors || []) {
      for (const el of allElements(selector)) {
        if (isUsable(el)) return el;
      }
    }
    const candidates = allElements("button, [role='button'], [role='tab'], a")
      .filter(isUsable)
      .sort((a, b) => {
        const aText = normalizeText(a.innerText || a.textContent).toLowerCase();
        const bText = normalizeText(b.innerText || b.textContent).toLowerCase();
        const aExact = (config.texts || []).some((text) => aText === String(text).toLowerCase()) ? 0 : 1;
        const bExact = (config.texts || []).some((text) => bText === String(text).toLowerCase()) ? 0 : 1;
        return aExact - bExact;
      });
    return candidates[0] || null;
  }

  async function clickConfirmIfAny(adapter, initialButton) {
    const texts = (adapter.publish && adapter.publish.confirmTexts) || [];
    if (!texts.length) return false;
    await sleep(600);
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      const candidates = allElements("button, [role='button']")
        .filter(isVisible)
        .filter((el) => !el.disabled && el !== initialButton)
        .filter((el) => {
          const text = normalizeText(el.innerText || el.textContent);
          if (!text || text.length > 20) return false;
          if (P.matchesAnyText(text, adapter.publish.excludeTexts)) return false;
          return P.matchesAnyText(text, texts);
        });
      if (candidates.length > 0) {
        candidates[0].click();
        return true;
      }
      await sleep(300);
    }
    return false;
  }

  async function waitForPublishOutcome(adapter) {
    const deadline = Date.now() + 28000;
    while (Date.now() < deadline) {
      if (P.isPublishSuccess({ url: location.href, bodyText: visibleText() }, adapter)) {
        return { type: "published" };
      }
      const blocker = currentBlocker(adapter);
      if (blocker) return { type: "blocker", blocker };
      await sleep(500);
    }
    return { type: "unknown" };
  }

  async function fillFields(job, adapter) {
    const titleConfig = adapter.fields.title;
    const bodyConfig = adapter.fields.body;
    const titleEl = findField(titleConfig, "title");
    if (!titleEl && titleConfig.required) {
      throw new AppError("selector_missing", "找不到标题输入框，平台页面结构可能已变化");
    }
    const bodyEl = findField(bodyConfig, "body");
    if (!bodyEl && bodyConfig.required) {
      throw new AppError("selector_missing", "找不到正文/描述输入框，平台页面结构可能已变化");
    }
    if (titleEl && titleEl === bodyEl) {
      throw new AppError("selector_missing", "标题与正文命中同一输入框，适配器配置需要调整");
    }
    if (titleEl) writeField(titleEl, job.fields.title || "");
    const bodyText = P.buildBodyText(job.fields, adapter);
    if (bodyEl) writeField(bodyEl, bodyText);
    await sleep(250);
    if (titleEl) {
      const actual = normalizeText(readField(titleEl));
      const expected = normalizeText(job.fields.title || "");
      if (expected && actual !== expected) {
        throw new AppError("selector_missing", "标题写入后校验不一致，可能被页面截断或结构变化");
      }
    }
    if (bodyEl) {
      const actual = normalizeText(readField(bodyEl));
      const expected = normalizeText(bodyText);
      if (expected) {
        const sample = expected.slice(0, Math.min(30, expected.length));
        if (!actual || !(actual === expected || actual.includes(sample))) {
          throw new AppError("selector_missing", "正文写入后校验不一致，可能被页面截断或结构变化");
        }
      }
    }
  }

  async function runJob(job) {
    currentJob = job;
    const jobId = job.jobId;
    let submitted = false;
    const adapter = A.getAdapter(job.platform);
    if (!adapter) {
      await finish({ status: "failed", errorKind: "extension_error", errorMessage: "扩展未配置该平台适配器" }, jobId);
      currentJob = null;
      return;
    }
    try {
      await report("inspecting", "检查平台登录状态与发布页", jobId);
      await sleep(500);
      throwIfBlocked(adapter);
      if (job.mediaKind === "video") {
        await clickMediaTab(adapter, "video");
      } else if (job.mediaKind === "image") {
        await clickMediaTab(adapter, "image");
      }
      const uploadsMedia = adapter.uploadsMedia !== false;
      if (uploadsMedia) {
        if (!job.assets || job.assets.length === 0) {
          throw new AppError("upload_failed", "任务没有可上传的素材");
        }
        await report("preparing-media", `准备素材 ${job.assets.length} 个`, jobId);
        const files = [];
        for (const asset of job.assets) {
          files.push(await fetchAssetFile(asset, jobId));
        }
        const fileInput = await waitForFileInput(adapter, job.mediaKind, 15000);
        if (!fileInput) {
          throw new AppError("selector_missing", "找不到素材上传入口，平台页面结构可能已变化");
        }
        await report("uploading", "开始上传素材", jobId);
        setFileInput(fileInput, files);
        await waitForUploadDone(adapter, job.mediaKind, jobId);
      }
      await sleep(400);
      throwIfBlocked(adapter);
      await report("filling", "填写标题与正文", jobId);
      await fillFields(job, adapter);
      await sleep(300);
      if (job.mode === "fill") {
        await report("filled", "内容已填好，停在发布前等待确认", jobId);
        await finish({ status: "filled" }, jobId);
        return;
      }
      if (!adapter.autoPublish) {
        await finish(
          {
            status: "needs_user",
            errorKind: "unsupported_media",
            errorMessage: "该平台不支持自动提交，请在页面中手动完成发布",
          },
          jobId,
        );
        return;
      }
      throwIfBlocked(adapter);
      const publishButton = findPublishButton(adapter);
      if (!publishButton) {
        throw new AppError("publish_button_missing", "找不到可点击的发布按钮，请手动完成发布");
      }
      await report("click_publish", "点击平台发布按钮", jobId);
      submitted = true;
      publishButton.click();
      await clickConfirmIfAny(adapter, publishButton);
      await report("verifying", "已点击发布，等待平台结果", jobId);
      const outcome = await waitForPublishOutcome(adapter);
      if (outcome.type === "published") {
        const url = /^https?:\/\//i.test(location.href) ? location.href : "";
        await finish({ status: "published", resultUrl: url }, jobId);
        return;
      }
      if (outcome.type === "blocker") {
        await finish(
          {
            status: "submission_unknown",
            errorKind: "submit_unconfirmed",
            errorMessage: `${outcome.blocker.message}，提交结果待核对`,
          },
          jobId,
        );
        return;
      }
      await finish(
        {
          status: "submission_unknown",
          errorKind: "submit_unconfirmed",
          errorMessage: "已点击发布但页面未确认成功，请到平台核对，不会自动重试",
        },
        jobId,
      );
    } catch (error) {
      if (submitted) {
        await finish(
          {
            status: "submission_unknown",
            errorKind: "submit_unconfirmed",
            errorMessage: `提交后发生异常：${error instanceof Error ? error.message : "未知错误"}，请到平台核对`,
          },
          jobId,
        );
      } else {
        const kind = error instanceof AppError ? error.kind : "extension_error";
        const status = error instanceof AppError ? error.status : "failed";
        await finish(
          {
            status,
            errorKind: kind,
            errorMessage: error instanceof Error ? error.message : "扩展执行失败",
          },
          jobId,
        );
      }
    } finally {
      currentJob = null;
      busy = false;
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== "START_JOB") return undefined;
    if (busy) {
      sendResponse({ ok: false, error: "已有任务在执行" });
      return undefined;
    }
    busy = true;
    const job = message.job;
    runJob(job).catch(async (error) => {
      busy = false;
      await finish(
        {
          status: "failed",
          errorKind: "extension_error",
          errorMessage: error instanceof Error ? error.message : "扩展执行失败",
        },
        job && job.jobId,
      );
    });
    sendResponse({ ok: true });
    return undefined;
  });
})();
