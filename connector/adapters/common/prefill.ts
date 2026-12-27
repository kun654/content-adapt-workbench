import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "playwright";
import { getProjectRoot } from "../../state.ts";
import { ConnectorError, toConnectorError } from "./errors.ts";
import { hasVisibleSelector, navigateReadOnly, verifyPublishStructure } from "./page.ts";
import {
  PUBLISH_FIELD_KEYS,
  type AdapterConfig,
  type PrefillFieldKey,
  type PrefillFieldStatus,
  type PrefillRequest,
  type PrefillResult,
  type PublishFieldConfig,
  type PublishFieldKey,
} from "./types.ts";

const FIELD_LABELS: Record<PrefillFieldKey, string> = {
  title: "标题",
  body: "正文",
  tags: "标签",
  intro: "简介",
  coverText: "封面文案",
  assets: "图片素材",
};

const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export function resolveConnectorUploadsRoot(override?: string): string {
  const configured = override?.trim() || process.env.CONNECTOR_UPLOAD_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.join(getProjectRoot(), "data", "uploads");
}

export function resolvePrefillAssetPath(
  storagePath: string,
  uploadsRoot: string,
): { ok: true; absolutePath: string } | { ok: false; reason: string } {
  if (typeof storagePath !== "string" || !storagePath.trim()) {
    return { ok: false, reason: "素材路径为空" };
  }
  if (
    path.isAbsolute(storagePath) ||
    storagePath.includes("\0") ||
    /^[a-zA-Z]:/.test(storagePath)
  ) {
    return { ok: false, reason: "素材路径必须是 data/uploads/ 内的相对路径" };
  }
  const segments = storagePath.split(/[\\/]/);
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    return { ok: false, reason: "素材路径不允许包含 .. 或空路径段" };
  }
  let root: string;
  try {
    root = fs.realpathSync(path.resolve(uploadsRoot));
  } catch {
    return { ok: false, reason: "素材上传目录不存在" };
  }
  const target = path.resolve(root, ...segments);
  if (!target.startsWith(root + path.sep)) {
    return { ok: false, reason: "素材路径超出 data/uploads/ 目录" };
  }
  let realTarget: string;
  try {
    realTarget = fs.realpathSync(target);
  } catch {
    return { ok: false, reason: `素材不存在：${path.basename(storagePath)}` };
  }
  if (!realTarget.startsWith(root + path.sep)) {
    return { ok: false, reason: "素材路径超出 data/uploads/ 目录" };
  }
  try {
    if (!fs.statSync(realTarget).isFile()) {
      return { ok: false, reason: `素材不是文件：${path.basename(storagePath)}` };
    }
  } catch {
    return { ok: false, reason: `素材不存在：${path.basename(storagePath)}` };
  }
  return { ok: true, absolutePath: realTarget };
}

export function validatePrefillRequest(
  request: PrefillRequest,
  platform: string,
): string | null {
  if (request.platform !== platform) {
    return "预填请求的平台与适配器不一致。";
  }
  if (typeof request.projectId !== "string" || !request.projectId.trim()) {
    return "预填请求缺少项目标识。";
  }
  const fields = request.fields;
  if (!fields || typeof fields !== "object") {
    return "预填请求缺少字段内容。";
  }
  for (const key of ["title", "body", "intro", "coverText"] as const) {
    if (typeof fields[key] !== "string") {
      return `预填字段格式不正确：${FIELD_LABELS[key]}`;
    }
  }
  if (
    !Array.isArray(fields.tags) ||
    fields.tags.some((tag) => typeof tag !== "string" || !tag.trim())
  ) {
    return "预填字段格式不正确：标签";
  }
  if (!Array.isArray(request.assets)) {
    return "预填请求缺少素材清单。";
  }
  for (const asset of request.assets) {
    if (
      !asset ||
      typeof asset.filename !== "string" ||
      typeof asset.mimeType !== "string" ||
      typeof asset.storagePath !== "string"
    ) {
      return "素材清单格式不正确。";
    }
    if (!ALLOWED_IMAGE_MIME.has(asset.mimeType)) {
      return `素材格式不受支持：${asset.filename || asset.mimeType}`;
    }
  }
  return null;
}

function fieldValue(fields: PrefillRequest["fields"], key: PublishFieldKey): string {
  if (key === "tags") {
    return fields.tags.join(" ");
  }
  return fields[key];
}

function charLength(value: string): number {
  return Array.from(value).length;
}

function normalizeComparable(value: string): string {
  return value.replace(/\r\n/g, "\n").trim();
}

function validateAgainstConfig(
  config: AdapterConfig,
  request: PrefillRequest,
  orderedFields: PublishFieldKey[],
): string[] {
  const errors: string[] = [];
  for (const key of orderedFields) {
    const rule = config.publish.fields[key];
    if (!rule) {
      continue;
    }
    const value = fieldValue(request.fields, key);
    if (!value.trim()) {
      if (rule.required) {
        errors.push(`${FIELD_LABELS[key]}为必填项，不能为空`);
      }
      continue;
    }
    if (rule.maxLength && charLength(value) > rule.maxLength) {
      errors.push(`${FIELD_LABELS[key]}超过适配器配置上限（${charLength(value)} / ${rule.maxLength} 字）`);
    }
    if (key === "tags" && rule.maxItems && request.fields.tags.length > rule.maxItems) {
      errors.push(`标签数量超过适配器配置上限（${request.fields.tags.length} / ${rule.maxItems} 个）`);
    }
  }
  return errors;
}

async function currentFieldValue(locator: Locator, rule: PublishFieldConfig): Promise<string> {
  if (rule.input === "contenteditable") {
    const text = await locator.innerText();
    return text;
  }
  return locator.inputValue();
}

async function fillField(locator: Locator, rule: PublishFieldConfig, value: string): Promise<void> {
  await locator.fill(value, { timeout: 5000 });
}

function resultFor(
  config: AdapterConfig,
  options: {
    ok: boolean;
    fields: PrefillFieldStatus[];
    errorKind: PrefillResult["errorKind"];
    errorMessage: string | null;
    message: string;
  },
): PrefillResult {
  return {
    ok: options.ok,
    platform: config.platform,
    adapterVersion: config.adapterVersion,
    verifiedAt: config.verifiedAt,
    fields: options.fields,
    manualFields: [...config.publish.manualFields],
    errorKind: options.errorKind,
    errorMessage: options.errorMessage,
    message: options.message,
    fallbackToAssistA: !options.ok,
  };
}

function failure(
  config: AdapterConfig,
  fields: PrefillFieldStatus[],
  errorKind: PrefillResult["errorKind"],
  errorMessage: string,
): PrefillResult {
  return resultFor(config, {
    ok: false,
    fields,
    errorKind,
    errorMessage,
    message: `${errorMessage} 已回退到发布辅助 A，请使用复制引导手动发布。`,
  });
}

async function ensureVisible(
  page: Page,
  selector: string,
  timeoutMs: number,
  label: string,
  state: "visible" | "attached" = "visible",
): Promise<Locator> {
  const locator = page.locator(selector).first();
  try {
    await locator.waitFor({ state, timeout: timeoutMs });
  } catch {
    throw new ConnectorError(
      "selector_missing",
      `缺少发布页${label}选择器（${selector}），页面可能已改版，已停止预填并回退发布辅助 A。`,
    );
  }
  return locator;
}

export async function prefillPublishPage(
  page: Page,
  config: AdapterConfig,
  request: PrefillRequest,
  options?: { uploadsRoot?: string },
): Promise<PrefillResult> {
  const fields: PrefillFieldStatus[] = [];
  const publish = config.publish;
  const selectorTimeoutMs = config.wait.selectorTimeoutMs;
  const orderedFields = publish.fieldOrder.filter(
    (key) => publish.fields[key] !== undefined,
  );

  const requestError = validatePrefillRequest(request, config.platform);
  if (requestError) {
    return failure(config, [], "parse_error", requestError);
  }

  const configErrors = validateAgainstConfig(config, request, orderedFields);
  if (configErrors.length > 0) {
    const message = `预填前置校验失败：${configErrors.join("；")}。`;
    return failure(
      config,
      orderedFields.map((key) => ({
        key,
        label: FIELD_LABELS[key],
        status: "failed" as const,
        reason: configErrors.join("；"),
      })),
      "parse_error",
      message,
    );
  }

  const uploadsRoot = resolveConnectorUploadsRoot(options?.uploadsRoot);
  const assetsToUpload = request.assets.filter((asset) =>
    publish.upload
      ? publish.upload.kind === "any" ||
        (publish.upload.kind === "image" && asset.mimeType.startsWith("image/"))
      : false,
  );
  const resolvedAssetPaths: string[] = [];
  for (const asset of assetsToUpload) {
    const resolved = resolvePrefillAssetPath(asset.storagePath, uploadsRoot);
    if (!resolved.ok) {
      return failure(config, [], "parse_error", `素材校验失败：${resolved.reason}，请重新上传素材后再预填。`);
    }
    if (publish.upload && !publish.upload.accept.includes(asset.mimeType)) {
      return failure(
        config,
        [],
        "parse_error",
        `素材格式不受平台支持：${asset.filename}（${asset.mimeType}）。`,
      );
    }
    resolvedAssetPaths.push(resolved.absolutePath);
  }

  try {
    const onPublishPage =
      page.url().replace(/\/+$/, "") === publish.url.replace(/\/+$/, "");
    if (!onPublishPage) {
      // 新的页面一定重新打开官方发布页；已在发布页则保留当前状态做保守检查。
      await navigateReadOnly(page, publish.url, config);
    }
    if (await hasVisibleSelector(page, config.selectors.captchaOrRisk)) {
      return failure(
        config,
        [],
        "captcha_or_risk",
        "检测到验证码或风控提示，请在本机连接器浏览器中手动处理；连接器不会绕过验证，已停止预填。",
      );
    }
    if (await hasVisibleSelector(page, config.selectors.loggedOut)) {
      return failure(
        config,
        [],
        "login_required",
        "平台登录已过期或尚未登录，请先在设置页点击「打开登录」手动登录后重试预填。",
      );
    }
    if (!(await hasVisibleSelector(page, config.selectors.loggedIn))) {
      return failure(
        config,
        [],
        "selector_missing",
        "未能识别平台登录状态（页面可能已改版或尚未登录），已停止预填。",
      );
    }
    const structure = await verifyPublishStructure(page, config);
    if (!structure.ok) {
      return failure(
        config,
        [],
        "selector_missing",
        `发布页结构校验失败：${structure.reason}。页面可能已改版，已停止预填。`,
      );
    }

    // 预检：先确认页面没有陌生内容、选择器齐全，再开始任何写入。
    const locators = new Map<PublishFieldKey, Locator>();
    const expectedValues = new Map<PublishFieldKey, string>();
    let allFieldsMatch = orderedFields.length > 0;
    for (const key of orderedFields) {
      const rule = publish.fields[key]!;
      const locator = await ensureVisible(page, rule.selector, selectorTimeoutMs, `${FIELD_LABELS[key]}`);
      const expected = fieldValue(request.fields, key);
      const current = await currentFieldValue(locator, rule);
      const currentText = normalizeComparable(current);
      const expectedText = normalizeComparable(expected);
      if (currentText && currentText !== expectedText) {
        return failure(
          config,
          [
            {
              key,
              label: FIELD_LABELS[key],
              status: "failed",
              reason: "页面已有非本次预填内容，未覆盖或追加，请手动检查页面。",
            },
          ],
          "parse_error",
          `页面${FIELD_LABELS[key]}已有非本次预填内容，已停止预填，未覆盖或追加任何内容，请手动检查页面。`,
        );
      }
      if (expectedText && currentText !== expectedText) {
        allFieldsMatch = false;
      }
      locators.set(key, locator);
      expectedValues.set(key, expected);
    }
    let uploadLocator: Locator | null = null;
    if (publish.upload && assetsToUpload.length > 0) {
      uploadLocator = await ensureVisible(
        page,
        publish.upload.inputSelector,
        selectorTimeoutMs,
        "素材上传",
        "attached",
      );
    }
    const uploadAlreadyDone =
      allFieldsMatch &&
      Boolean(publish.upload) &&
      (!publish.upload?.waitForSelector ||
        (await hasVisibleSelector(page, publish.upload.waitForSelector)));

    // 先处理不依赖上传的字段。
    const processField = async (key: PublishFieldKey, skipReason: string | null) => {
      const rule = publish.fields[key]!;
      const label = FIELD_LABELS[key];
      const expected = expectedValues.get(key)!;
      if (!expected.trim()) {
        fields.push({ key, label, status: "skipped", reason: "字段为空，未填写。" });
        return;
      }
      if (skipReason) {
        fields.push({ key, label, status: "skipped", reason: skipReason });
        return;
      }
      const locator = locators.get(key)!;
      const current = await currentFieldValue(locator, rule);
      if (normalizeComparable(current) === normalizeComparable(expected)) {
        fields.push({ key, label, status: "skipped", reason: "页面已有相同内容，未重复填写。" });
        return;
      }
      try {
        await fillField(locator, rule, expected);
        fields.push({ key, label, status: "filled" });
      } catch {
        fields.push({ key, label, status: "failed", reason: "写入字段失败，请手动填写。" });
        throw new ConnectorError(
          "selector_missing",
          `写入${label}失败，页面可能已改版或字段不可编辑，已停止预填并回退发布辅助 A。`,
        );
      }
    };

    const dependentKeys = orderedFields.filter((key) => publish.fields[key]?.dependsOnUpload);
    const baseKeys = orderedFields.filter((key) => !publish.fields[key]?.dependsOnUpload);

    for (const key of baseKeys) {
      await processField(key, null);
    }

    // 处理未配置在 publish.fields 中的字段，如实标记为跳过。
    for (const key of PUBLISH_FIELD_KEYS) {
      if (!publish.fields[key]) {
        fields.push({
          key,
          label: FIELD_LABELS[key],
          status: "skipped",
          reason: "平台不支持自动预填，请手动填写。",
        });
      }
    }

    // 素材上传与等待。
    if (!publish.upload || assetsToUpload.length === 0) {
      fields.push({
        key: "assets",
        label: FIELD_LABELS.assets,
        status: "skipped",
        reason: publish.upload ? "没有可上传的素材，请手动上传。" : "平台不支持自动上传素材，请手动上传。",
      });
    } else if (uploadAlreadyDone && uploadLocator) {
      fields.push({
        key: "assets",
        label: FIELD_LABELS.assets,
        status: "skipped",
        reason: "页面已完成本次预填，未重复上传同一素材。",
      });
    } else {
      try {
        await uploadLocator!.setInputFiles(resolvedAssetPaths);
        if (publish.upload.waitForSelector) {
          try {
            await page
              .locator(publish.upload.waitForSelector)
              .first()
              .waitFor({ state: "visible", timeout: publish.upload.waitTimeoutMs });
          } catch {
            fields.push({
              key: "assets",
              label: FIELD_LABELS.assets,
              status: "failed",
              reason: `等待平台上传完成超时（${publish.upload.waitTimeoutMs}ms），请手动上传或重试。`,
            });
            const partial = resultFor(config, {
              ok: false,
              fields,
              errorKind: "parse_error",
              errorMessage: "素材上传超时，尚未确认上传完成，依赖素材的字段未填写。",
              message: "素材上传超时，已停止预填并回退发布辅助 A；已填字段状态已保留，请手动检查页面。",
            });
            return partial;
          }
        }
        fields.push({
          key: "assets",
          label: FIELD_LABELS.assets,
          status: "filled",
          reason: `已通过文件输入上传 ${resolvedAssetPaths.length} 个素材。`,
        });
      } catch (error) {
        if (error instanceof ConnectorError) {
          throw error;
        }
        fields.push({
          key: "assets",
          label: FIELD_LABELS.assets,
          status: "failed",
          reason: "调用文件输入上传素材失败，请手动上传。",
        });
        return resultFor(config, {
          ok: false,
          fields,
          errorKind: "parse_error",
          errorMessage: "上传素材失败，请手动上传后重试。",
          message: "上传素材失败，已停止预填并回退发布辅助 A；已填字段状态已保留。",
        });
      }
    }

    // 上传完成后再处理依赖字段（封面等）。
    for (const key of dependentKeys) {
      await processField(key, null);
    }

    const hasFailed = fields.some((field) => field.status === "failed");
    const anyFilled = fields.some((field) => field.status === "filled");
    if (hasFailed) {
      return resultFor(config, {
        ok: false,
        fields,
        errorKind: "parse_error",
        errorMessage: "部分字段写入失败，请手动检查页面。",
        message: "预填未全部成功，请手动检查页面并回退发布辅助 A。",
      });
    }
    return resultFor(config, {
      ok: true,
      fields,
      errorKind: null,
      errorMessage: null,
      message: anyFilled
        ? "已预填，请检查并手动发布；连接器不会点击发布或提交。"
        : "页面已有相同内容，已跳过重复填写，请检查并手动发布。",
    });
  } catch (error) {
    const connectorError = toConnectorError(error);
    return resultFor(config, {
      ok: false,
      fields,
      errorKind: connectorError.kind,
      errorMessage: connectorError.message,
      message: `${connectorError.message} 已回退到发布辅助 A，请使用复制引导手动发布。`,
    });
  }
}
