/* global module */
(function (root) {
  function normalizeBaseUrl(input) {
    const raw = String(input || "").trim().replace(/\/+$/, "");
    if (!raw) return "http://127.0.0.1:3000";
    try {
      const url = new URL(raw);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return "http://127.0.0.1:3000";
      }
      return `${url.protocol}//${url.host}`;
    } catch {
      return "http://127.0.0.1:3000";
    }
  }

  const DEFAULT_BASE_URLS = [
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    "http://127.0.0.1:3100",
    "http://localhost:3100",
    "http://127.0.0.1:3001",
    "http://localhost:3001",
    "http://127.0.0.1:8080",
    "http://localhost:8080",
  ];

  function buildBaseUrlCandidates(saved) {
    const list = [];
    const add = (value) => {
      const normalized = normalizeBaseUrl(value);
      if (!list.includes(normalized)) list.push(normalized);
    };
    if (saved) add(saved);
    for (const url of DEFAULT_BASE_URLS) add(url);
    return list;
  }

  function matchesAnyText(text, patterns) {
    const clean = String(text || "").toLowerCase();
    if (!clean) return false;
    return (patterns || []).some((pattern) => {
      const needle = String(pattern || "").toLowerCase().trim();
      return needle.length > 0 && clean.includes(needle);
    });
  }

  function regexMatches(value, patterns) {
    const text = String(value || "");
    for (const pattern of patterns || []) {
      try {
        if (new RegExp(pattern, "i").test(text)) return true;
      } catch {
        // 无效的配置正则忽略，避免适配器配置错误拖垮任务
      }
    }
    return false;
  }

  function detectBlocker(input) {
    const { url, hasPasswordInput, bodyText, adapter } = input || {};
    if (regexMatches(url, adapter && adapter.loginPatterns)) {
      return {
        kind: "login_required",
        message: "平台未登录，请在已打开的标签页登录后重试",
      };
    }
    if (matchesAnyText(bodyText, adapter && adapter.riskTexts)) {
      return {
        kind: "risk_control",
        message: "平台出现验证或风控提示，请在浏览器中手动完成后再重试",
      };
    }
    if (hasPasswordInput) {
      return {
        kind: "login_required",
        message: "平台登录态已失效，请在已打开的标签页重新登录",
      };
    }
    return null;
  }

  function buildBodyText(fields, adapter) {
    let body = String((fields && fields.body) || "");
    const tags = ((fields && fields.tags) || [])
      .map((tag) => String(tag || "").trim())
      .filter(Boolean);
    if (adapter && adapter.tagsAppend && tags.length > 0) {
      const missing = tags.filter((tag) => !body.includes(`#${tag}`));
      if (missing.length > 0) {
        const suffix = missing.map((tag) => `#${tag}`).join(" ");
        body = body.trim() ? `${body.trimEnd()}\n\n${suffix}` : suffix;
      }
    }
    return body;
  }

  function isUploadBusyText(text, patterns) {
    return matchesAnyText(text, patterns || ["正在上传", "上传中", "处理中", "转码中"]);
  }

  function isPublishSuccess(input, adapter) {
    const { url, bodyText } = input || {};
    const publish = (adapter && adapter.publish) || {};
    if (regexMatches(url, publish.successUrlPatterns)) return true;
    return matchesAnyText(bodyText, publish.successTexts);
  }

  function validateAdapter(adapter) {
    const errors = [];
    if (!adapter || typeof adapter !== "object") {
      return ["适配器配置不是对象"];
    }
    if (!adapter.platform || typeof adapter.platform !== "string") {
      errors.push("缺少 platform");
    }
    if (!adapter.publishUrl || typeof adapter.publishUrl !== "string") {
      errors.push("缺少 publishUrl");
    }
    if (!adapter.fields || typeof adapter.fields !== "object") {
      errors.push("缺少 fields");
    } else {
      if (!adapter.fields.title) errors.push("缺少 title 字段配置");
      if (!adapter.fields.body) errors.push("缺少 body 字段配置");
    }
    if (!adapter.publish || typeof adapter.publish !== "object") {
      errors.push("缺少 publish 配置");
    }
    if (adapter.verifiedAt !== null && typeof adapter.verifiedAt !== "string") {
      errors.push("verifiedAt 必须为 null 或日期字符串");
    }
    return errors;
  }

  const api = {
    normalizeBaseUrl,
    buildBaseUrlCandidates,
    matchesAnyText,
    regexMatches,
    detectBlocker,
    buildBodyText,
    isUploadBusyText,
    isPublishSuccess,
    validateAdapter,
  };

  root.WBPublishShared = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : self);
