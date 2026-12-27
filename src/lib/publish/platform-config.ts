import type { PlatformId } from "@/lib/content/platforms";

export const PUBLISH_ASSIST_FIELD_ORDER = [
  "title",
  "body",
  "tags",
  "intro",
  "coverText",
  "assets",
] as const;

export type PublishAssistFieldKey = (typeof PUBLISH_ASSIST_FIELD_ORDER)[number];

export type PublishChecklistItem = {
  key: string;
  label: string;
};

export type PlatformPublishConfig = {
  platform: PlatformId;
  displayName: string;
  dashboardUrl: string;
  publishUrl: string;
  fallbackUrl: string;
  fieldOrder: PublishAssistFieldKey[];
  copyGuides: Record<PublishAssistFieldKey, string>;
  checklist: PublishChecklistItem[];
  prefillableFields: string[];
  manualFields: string[];
  requiredFields: ("title" | "body")[];
};

// 客户端组件也会使用这些视图类型与键名，保持本文件不依赖数据库/Node 模块。
export function copyChecklistKey(key: PublishAssistFieldKey): string {
  return `copy:${key}`;
}

export type PublishAssistCopyItem = {
  key: PublishAssistFieldKey;
  label: string;
  value: string;
  guide: string;
  checked: boolean;
};

export type PublishAssistChecklistItem = {
  key: string;
  label: string;
  checked: boolean;
};

export type PublishAssistView = {
  config: PlatformPublishConfig;
  entryUrl: string | null;
  entryFallbackUsed: boolean;
  copyItems: PublishAssistCopyItem[];
  checklist: PublishAssistChecklistItem[];
};

// 发布页 URL 与选择器尚未在本机真实页面上线核对（连接器 verifiedAt 仍为 null）；
// 平台改版时优先更新此处与 connector/adapters/<platform>/adapter.config.json。
const COMMON_COPY_GUIDES: Record<PublishAssistFieldKey, string> = {
  title: "复制选定标题，粘贴到平台标题输入框。",
  body: "复制正文/口播稿，粘贴到平台正文或描述区域。",
  tags: "依次复制标签，按平台方式添加到话题/标签区域。",
  intro: "复制简介，粘贴到平台简介或摘要输入框。",
  coverText: "复制封面文案，粘贴到平台封面文字或按需制作封面。",
  assets: "按发布顺序在平台上传图片素材，并核对顺序与数量。",
};

function checklistFor(manualFields: string[]): PublishChecklistItem[] {
  return [
    { key: "fields-complete", label: "已核对标题、正文、标签、简介与封面文案完整" },
    { key: "assets-uploaded", label: "已按顺序上传全部图片素材" },
    { key: "manual-fields", label: `已手动完成平台专属项：${manualFields.join("、")}` },
    { key: "reviewed", label: "已人工核对页面内容，确认由本人亲手发布" },
  ];
}

export const PLATFORM_PUBLISH_CONFIGS: Record<PlatformId, PlatformPublishConfig> = {
  xiaohongshu: {
    platform: "xiaohongshu",
    displayName: "小红书",
    dashboardUrl: "https://creator.xiaohongshu.com/",
    publishUrl: "https://creator.xiaohongshu.com/publish/publish",
    fallbackUrl: "https://creator.xiaohongshu.com/",
    fieldOrder: [...PUBLISH_ASSIST_FIELD_ORDER],
    copyGuides: COMMON_COPY_GUIDES,
    checklist: checklistFor(["位置", "合集", "原创声明", "发布时间"]),
    prefillableFields: ["title", "body", "tags", "intro", "coverText", "assets"],
    manualFields: ["位置", "合集", "原创声明", "发布时间"],
    requiredFields: ["title", "body"],
  },
  wechat: {
    platform: "wechat",
    displayName: "公众号",
    dashboardUrl: "https://mp.weixin.qq.com/",
    publishUrl:
      "https://mp.weixin.qq.com/cgi-bin/appmsg?t=media/appmsg_edit&action=edit&type=77&isNew=1",
    fallbackUrl: "https://mp.weixin.qq.com/",
    fieldOrder: [...PUBLISH_ASSIST_FIELD_ORDER],
    copyGuides: COMMON_COPY_GUIDES,
    checklist: checklistFor(["封面", "原创声明", "原文链接"]),
    prefillableFields: ["title", "body", "tags", "intro", "assets"],
    manualFields: ["封面", "原创声明", "原文链接"],
    requiredFields: ["title", "body"],
  },
  douyin: {
    platform: "douyin",
    displayName: "抖音",
    dashboardUrl: "https://creator.douyin.com/",
    publishUrl: "https://creator.douyin.com/creator-micro/content/publish",
    fallbackUrl: "https://creator.douyin.com/",
    fieldOrder: [...PUBLISH_ASSIST_FIELD_ORDER],
    copyGuides: COMMON_COPY_GUIDES,
    checklist: checklistFor(["位置", "合集", "发布时间"]),
    prefillableFields: ["title", "body", "tags", "intro", "coverText", "assets"],
    manualFields: ["位置", "合集", "发布时间"],
    requiredFields: ["title", "body"],
  },
  shipinhao: {
    platform: "shipinhao",
    displayName: "视频号",
    dashboardUrl: "https://channels.weixin.qq.com/",
    publishUrl: "https://channels.weixin.qq.com/platform/post/create",
    fallbackUrl: "https://channels.weixin.qq.com/",
    fieldOrder: [...PUBLISH_ASSIST_FIELD_ORDER],
    copyGuides: COMMON_COPY_GUIDES,
    checklist: checklistFor(["位置", "合集", "原创声明", "定时发布"]),
    prefillableFields: ["title", "body", "tags", "intro", "coverText", "assets"],
    manualFields: ["位置", "合集", "原创声明", "定时发布"],
    requiredFields: ["title", "body"],
  },
};

export function getPublishPlatformConfig(
  platform: string,
): PlatformPublishConfig | undefined {
  return PLATFORM_PUBLISH_CONFIGS[platform as PlatformId];
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export type PublishEntryResolution = {
  url: string | null;
  fallbackUsed: boolean;
};

// 发布页入口失效或配置缺失时依次回退到配置的回退主页与创作后台主页。
export function resolvePublishEntryUrl(
  config: Partial<Pick<PlatformPublishConfig, "publishUrl" | "fallbackUrl" | "dashboardUrl">> | undefined,
): PublishEntryResolution {
  if (!config) {
    return { url: null, fallbackUsed: true };
  }
  if (isValidHttpUrl(config.publishUrl)) {
    return { url: config.publishUrl, fallbackUsed: false };
  }
  if (isValidHttpUrl(config.fallbackUrl)) {
    return { url: config.fallbackUrl, fallbackUsed: true };
  }
  if (isValidHttpUrl(config.dashboardUrl)) {
    return { url: config.dashboardUrl, fallbackUsed: true };
  }
  return { url: null, fallbackUsed: true };
}
