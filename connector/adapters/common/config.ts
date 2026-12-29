import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { isValidDateParts } from "./normalize.ts";
import {
  CONNECTOR_PLATFORM_IDS,
  PUBLISH_FIELD_KEYS,
  type AdapterConfig,
  type ConnectorPlatformId,
  type PublishFieldConfig,
  type SelectorRule,
  type SelectorRuleType,
} from "./types.ts";

export class AdapterConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterConfigError";
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function extractHostname(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

const selectorTextSchema = z
  .string({ error: "必须是非空字符串" })
  .trim()
  .min(1, { error: "不能为空" });

const selectorRuleSchema = z.object({
  selector: selectorTextSchema,
  attribute: selectorTextSchema.optional(),
  type: z.enum(["text", "number", "url", "date", "datetime"], {
    error: "字段类型必须是 text/number/url/date/datetime 之一",
  }),
});

const dateStringSchema = z
  .string({ error: "必须为 YYYY-MM-DD 日期字符串或 null" })
  .trim()
  .refine(
    (value) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      return Boolean(
        match &&
          isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3])),
      );
    },
    { error: "必须为合法的 YYYY-MM-DD 日期" },
  );

const httpUrlSchema = z
  .string({ error: "必须是 http/https 官方地址" })
  .trim()
  .refine((value) => isHttpUrl(value), { error: "必须是 http/https 官方地址" });

const timeoutSchema = z
  .number({ error: "必须是正整数毫秒数" })
  .int()
  .min(100, { error: "不能小于 100 毫秒" })
  .max(120_000, { error: "不能大于 120000 毫秒" });

const expectedFieldTypes: Record<keyof AdapterConfig["fieldMap"], SelectorRuleType> = {
  externalId: "text",
  title: "text",
  link: "url",
  publishedAt: "datetime",
  views: "number",
  likes: "number",
  comments: "number",
  shares: "number",
  favorites: "number",
  followerDelta: "number",
};

const fieldMapSchema = z.object({
  externalId: selectorRuleSchema,
  title: selectorRuleSchema,
  link: selectorRuleSchema,
  publishedAt: selectorRuleSchema.optional(),
  views: selectorRuleSchema,
  likes: selectorRuleSchema,
  comments: selectorRuleSchema,
  shares: selectorRuleSchema,
  favorites: selectorRuleSchema.optional(),
  followerDelta: selectorRuleSchema.optional(),
});

const publishFieldSchema = z.object({
  selector: selectorTextSchema,
  input: z.enum(["input", "textarea", "contenteditable"], {
    error: "input 必须是 input/textarea/contenteditable 之一",
  }),
  maxLength: z
    .number({ error: "maxLength 必须是正整数" })
    .int()
    .min(1, { error: "maxLength 不能小于 1" })
    .optional(),
  maxItems: z
    .number({ error: "maxItems 必须是正整数" })
    .int()
    .min(1, { error: "maxItems 不能小于 1" })
    .optional(),
  dependsOnUpload: z.boolean({ error: "dependsOnUpload 必须是布尔值" }).optional(),
  required: z.boolean({ error: "required 必须是布尔值" }).optional(),
});

const publishSchema = z.object({
  url: httpUrlSchema,
  structureMarkers: z.object({
    urlPatterns: z.array(selectorTextSchema).min(1, { error: "至少需要一个发布页 URL 结构模式" }),
    titleKeywords: z.array(selectorTextSchema).min(1, { error: "至少需要一个发布页标题关键词" }),
    anchorSelectors: z
      .array(selectorTextSchema)
      .min(1, { error: "至少需要一个发布页结构锚点选择器" }),
  }),
  fields: z.object({
    title: publishFieldSchema.optional(),
    body: publishFieldSchema.optional(),
    tags: publishFieldSchema.optional(),
    intro: publishFieldSchema.optional(),
    coverText: publishFieldSchema.optional(),
  }),
  upload: z
    .object({
      inputSelector: selectorTextSchema,
      kind: z.enum(["image", "video", "any"], {
        error: "upload.kind 必须是 image/video/any 之一",
      }),
      accept: z.array(selectorTextSchema).min(1, { error: "upload.accept 至少需要一项" }),
      waitForSelector: selectorTextSchema.optional(),
      waitTimeoutMs: timeoutSchema,
    })
    .optional(),
  fieldOrder: z
    .array(z.enum(PUBLISH_FIELD_KEYS, { error: "fieldOrder 包含不支持的字段" }))
    .min(1, { error: "fieldOrder 至少需要一个字段" }),
  manualFields: z.array(selectorTextSchema),
});

const structureMarkersSchema = (label: string) =>
  z.object({
    urlPatterns: z
      .array(selectorTextSchema)
      .min(1, { error: `至少需要一个${label} URL 结构模式` }),
    titleKeywords: z
      .array(selectorTextSchema)
      .min(1, { error: `至少需要一个${label}标题关键词` }),
    anchorSelectors: z
      .array(selectorTextSchema)
      .min(1, { error: `至少需要一个${label}结构锚点选择器` }),
  });

const commentsFieldMapSchema = z.object({
  commentId: selectorRuleSchema,
  workExternalId: selectorRuleSchema,
  workTitle: selectorRuleSchema,
  authorName: selectorRuleSchema,
  content: selectorRuleSchema,
  likeCount: selectorRuleSchema.optional(),
  replyCount: selectorRuleSchema.optional(),
  commentedAt: selectorRuleSchema.optional(),
});

const commentsSchema = z.object({
  url: httpUrlSchema,
  structureMarkers: structureMarkersSchema("评论页"),
  selectors: z.object({
    loggedIn: selectorTextSchema,
    loggedOut: selectorTextSchema,
    captchaOrRisk: selectorTextSchema,
    commentItem: selectorTextSchema,
    emptyState: selectorTextSchema,
    nextPage: selectorTextSchema.optional(),
  }),
  fieldMap: commentsFieldMapSchema,
  limits: z.object({
    maxPages: z
      .number({ error: "maxPages 必须是整数" })
      .int({ error: "maxPages 必须是整数" })
      .min(1, { error: "maxPages 不能小于 1" })
      .max(5, { error: "maxPages 不能大于 5" }),
    maxComments: z
      .number({ error: "maxComments 必须是整数" })
      .int({ error: "maxComments 必须是整数" })
      .min(1, { error: "maxComments 不能小于 1" })
      .max(500, { error: "maxComments 不能大于 500" }),
  }),
});

const commentFieldTypes: Record<keyof AdapterConfig["comments"]["fieldMap"], SelectorRuleType> = {
  commentId: "text",
  workExternalId: "text",
  workTitle: "text",
  authorName: "text",
  content: "text",
  likeCount: "number",
  replyCount: "number",
  commentedAt: "datetime",
};

export const adapterConfigSchema = z
  .object({
    platform: z.enum(CONNECTOR_PLATFORM_IDS, {
      error: "platform 必须是 xiaohongshu/wechat/douyin/shipinhao 之一",
    }),
    displayName: selectorTextSchema,
    adapterVersion: z
      .string({ error: "adapterVersion 必须是非空字符串" })
      .trim()
      .regex(/^\d+\.\d+\.\d+$/, { error: "adapterVersion 必须为 x.y.z 语义化版本" }),
    // verifiedAt 必填，但允许为 null 表示尚未在本机真实页面核对；
    // 只有真实页面核对通过后才手工写入 YYYY-MM-DD，夹具测试或改配置不刷新它。
    verifiedAt: dateStringSchema.nullable(),
    officialUrls: z.object({
      login: httpUrlSchema,
      works: httpUrlSchema,
    }),
    allowedHosts: z
      .array(
        z
          .string({ error: "允许域名必须是主机名字符串" })
          .trim()
          .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i, {
            error: "允许域名格式不正确",
          }),
      )
      .min(1, { error: "allowedHosts 至少需要一个域名" }),
    structureMarkers: z.object({
      urlPatterns: z.array(selectorTextSchema).min(1, { error: "至少需要一个 URL 结构模式" }),
      titleKeywords: z.array(selectorTextSchema).min(1, { error: "至少需要一个标题关键词" }),
      anchorSelectors: z
        .array(selectorTextSchema)
        .min(1, { error: "至少需要一个页面结构锚点选择器" }),
    }),
    wait: z.object({
      pageTimeoutMs: timeoutSchema,
      selectorTimeoutMs: timeoutSchema,
    }),
    selectors: z.object({
      loggedIn: selectorTextSchema,
      loggedOut: selectorTextSchema,
      captchaOrRisk: selectorTextSchema,
      workItem: selectorTextSchema,
      emptyState: selectorTextSchema,
    }),
    fieldMap: fieldMapSchema,
    publish: publishSchema,
    comments: commentsSchema,
  })
  .superRefine((config, ctx) => {
    const allowed = new Set(config.allowedHosts.map((host) => host.toLowerCase()));
    for (const key of ["login", "works"] as const) {
      const host = extractHostname(config.officialUrls[key]);
      if (!host || !allowed.has(host)) {
        ctx.addIssue({
          code: "custom",
          path: ["officialUrls", key],
          message: `officialUrls.${key} 的域名必须在 allowedHosts 中`,
        });
      }
    }
    for (const pattern of config.structureMarkers.urlPatterns) {
      try {
        new RegExp(pattern);
      } catch {
        ctx.addIssue({
          code: "custom",
          path: ["structureMarkers", "urlPatterns"],
          message: `URL 结构模式不是合法的正则表达式：${pattern}`,
        });
      }
    }
    for (const [field, expectedType] of Object.entries(expectedFieldTypes) as Array<
      [keyof AdapterConfig["fieldMap"], SelectorRuleType]
    >) {
      const rule: SelectorRule | undefined = config.fieldMap[field];
      if (rule && rule.type !== expectedType) {
        ctx.addIssue({
          code: "custom",
          path: ["fieldMap", field, "type"],
          message: `${field} 的字段类型必须是 ${expectedType}`,
        });
      }
    }
    const publishHost = extractHostname(config.publish.url);
    if (!publishHost || !allowed.has(publishHost)) {
      ctx.addIssue({
        code: "custom",
        path: ["publish", "url"],
        message: "publish.url 的域名必须在 allowedHosts 中",
      });
    }
    for (const pattern of config.publish.structureMarkers.urlPatterns) {
      try {
        new RegExp(pattern);
      } catch {
        ctx.addIssue({
          code: "custom",
          path: ["publish", "structureMarkers", "urlPatterns"],
          message: `发布页 URL 结构模式不是合法的正则表达式：${pattern}`,
        });
      }
    }
    const commentsHost = extractHostname(config.comments.url);
    if (!commentsHost || !allowed.has(commentsHost)) {
      ctx.addIssue({
        code: "custom",
        path: ["comments", "url"],
        message: "comments.url 的域名必须在 allowedHosts 中",
      });
    }
    for (const pattern of config.comments.structureMarkers.urlPatterns) {
      try {
        new RegExp(pattern);
      } catch {
        ctx.addIssue({
          code: "custom",
          path: ["comments", "structureMarkers", "urlPatterns"],
          message: `评论页 URL 结构模式不是合法的正则表达式：${pattern}`,
        });
      }
    }
    for (const [field, expectedType] of Object.entries(commentFieldTypes) as Array<
      [keyof AdapterConfig["comments"]["fieldMap"], SelectorRuleType]
    >) {
      const rule: SelectorRule | undefined = config.comments.fieldMap[field];
      if (rule && rule.type !== expectedType) {
        ctx.addIssue({
          code: "custom",
          path: ["comments", "fieldMap", field, "type"],
          message: `comments.fieldMap.${field} 的字段类型必须是 ${expectedType}`,
        });
      }
    }
    const configuredFields = PUBLISH_FIELD_KEYS.filter(
      (key): key is keyof typeof config.publish.fields =>
        Boolean((config.publish.fields as Partial<Record<string, PublishFieldConfig>>)[key]),
    );
    if (configuredFields.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["publish", "fields"],
        message: "publish.fields 至少需要配置一个可预填字段",
      });
    }
    const orderSet = new Set(config.publish.fieldOrder);
    if (orderSet.size !== config.publish.fieldOrder.length) {
      ctx.addIssue({
        code: "custom",
        path: ["publish", "fieldOrder"],
        message: "fieldOrder 不能包含重复字段",
      });
    }
    for (const field of configuredFields) {
      if (!orderSet.has(field)) {
        ctx.addIssue({
          code: "custom",
          path: ["publish", "fieldOrder"],
          message: `fieldOrder 缺少已配置字段：${field}`,
        });
      }
    }
    for (const field of PUBLISH_FIELD_KEYS) {
      const rule = config.publish.fields[field];
      if (rule?.dependsOnUpload && !config.publish.upload) {
        ctx.addIssue({
          code: "custom",
          path: ["publish", "fields", field, "dependsOnUpload"],
          message: `${field} 依赖上传完成，但未配置 publish.upload`,
        });
      }
    }
  });

export function formatConfigError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const pathText = issue.path.length > 0 ? issue.path.join(".") : "配置";
      return `${pathText}：${issue.message}`;
    })
    .join("；");
}

export function validateAdapterConfig(input: unknown): AdapterConfig {
  const parsed = adapterConfigSchema.safeParse(input);
  if (!parsed.success) {
    throw new AdapterConfigError(formatConfigError(parsed.error));
  }
  return parsed.data as AdapterConfig;
}

export function parseAdapterConfigJson(jsonText: string): AdapterConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new AdapterConfigError("adapter.config.json 不是合法的 JSON");
  }
  return validateAdapterConfig(raw);
}

export function getAdaptersRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, "..");
}

export function getAdapterConfigPath(
  platform: ConnectorPlatformId,
  adaptersRoot: string = getAdaptersRoot(),
): string {
  return path.join(adaptersRoot, platform, "adapter.config.json");
}

export function loadAdapterConfig(
  platform: ConnectorPlatformId,
  adaptersRoot: string = getAdaptersRoot(),
): AdapterConfig {
  if (!CONNECTOR_PLATFORM_IDS.includes(platform)) {
    throw new AdapterConfigError(`未知平台：${platform}`);
  }
  const filePath = getAdapterConfigPath(platform, adaptersRoot);
  let text: string;
  try {
    text = fs.readFileSync(filePath, "utf8");
  } catch {
    throw new AdapterConfigError(`缺少平台配置文件：${filePath}`);
  }
  let config: AdapterConfig;
  try {
    config = parseAdapterConfigJson(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AdapterConfigError(`${platform} 配置校验失败：${message}`);
  }
  if (config.platform !== platform) {
    throw new AdapterConfigError(
      `${platform} 配置校验失败：platform 字段为 ${config.platform}，与目录不一致`,
    );
  }
  return config;
}
