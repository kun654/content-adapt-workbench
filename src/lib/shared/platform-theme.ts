/**
 * 全站统一的平台视觉 token：颜色、图标标识与简称。
 * 所有平台色点、徽标、图表、表格与日历排期均从这里取值，禁止各组件自行维护颜色表。
 */
export type PlatformThemeKey =
  | "xiaohongshu"
  | "douyin"
  | "bilibili"
  | "shipinhao"
  | "wechat"
  | "youtube"
  | "x"
  | "course";

export type PlatformThemeIcon =
  | "notebook"
  | "music"
  | "tv"
  | "video"
  | "message"
  | "play"
  | "at"
  | "graduation";

export type PlatformTheme = {
  key: PlatformThemeKey;
  name: string;
  shortName: string;
  color: string;
  icon: PlatformThemeIcon;
};

export const PLATFORM_THEME: Record<PlatformThemeKey, PlatformTheme> = {
  xiaohongshu: {
    key: "xiaohongshu",
    name: "小红书",
    shortName: "小红书",
    color: "var(--platform-xiaohongshu)",
    icon: "notebook",
  },
  douyin: {
    key: "douyin",
    name: "抖音",
    shortName: "抖音",
    color: "var(--platform-douyin)",
    icon: "music",
  },
  bilibili: {
    key: "bilibili",
    name: "哔哩哔哩",
    shortName: "B站",
    color: "var(--platform-bilibili)",
    icon: "tv",
  },
  shipinhao: {
    key: "shipinhao",
    name: "视频号",
    shortName: "视频号",
    color: "var(--platform-shipinhao)",
    icon: "video",
  },
  wechat: {
    key: "wechat",
    name: "公众号",
    shortName: "公众号",
    color: "var(--platform-wechat)",
    icon: "message",
  },
  youtube: {
    key: "youtube",
    name: "YouTube",
    shortName: "YouTube",
    color: "var(--platform-youtube)",
    icon: "play",
  },
  x: {
    key: "x",
    name: "X",
    shortName: "X",
    color: "var(--platform-x)",
    icon: "at",
  },
  course: {
    key: "course",
    name: "课程站",
    shortName: "课程站",
    color: "var(--platform-course)",
    icon: "graduation",
  },
};

export const PLATFORM_THEME_KEYS = Object.keys(PLATFORM_THEME) as PlatformThemeKey[];

const PLATFORM_ALIASES: Record<string, PlatformThemeKey> = {
  xiaohongshu: "xiaohongshu",
  xhs: "xiaohongshu",
  douyin: "douyin",
  bilibili: "bilibili",
  b站: "bilibili",
  shipinhao: "shipinhao",
  wechat: "wechat",
  weixin: "wechat",
  youtube: "youtube",
  x: "x",
  twitter: "x",
  course: "course",
  zsz: "course",
};

const FALLBACK_PLATFORM_THEME: PlatformTheme = {
  key: "course",
  name: "平台",
  shortName: "平台",
  color: "var(--color-brand)",
  icon: "notebook",
};

export function resolvePlatformKey(platform: string): PlatformThemeKey | null {
  return PLATFORM_ALIASES[platform.trim().toLowerCase()] ?? null;
}

export function getPlatformTheme(platform: string): PlatformTheme {
  const key = resolvePlatformKey(platform);
  if (!key) {
    return { ...FALLBACK_PLATFORM_THEME, name: platform || "平台", shortName: platform || "平台" };
  }
  return PLATFORM_THEME[key];
}

/** 统一状态语义：已发布（成功）/ 待发布（警示）/ 计划中（品牌）/ 异常（危险）。 */
export type UnifiedStatus = "published" | "pending" | "scheduled" | "error";

export const STATUS_THEME: Record<
  UnifiedStatus,
  { key: UnifiedStatus; label: string; color: string; soft: string }
> = {
  published: {
    key: "published",
    label: "已发布",
    color: "var(--color-success)",
    soft: "var(--color-success-soft)",
  },
  pending: {
    key: "pending",
    label: "待发布",
    color: "var(--color-warning)",
    soft: "var(--color-warning-soft)",
  },
  scheduled: {
    key: "scheduled",
    label: "计划中",
    color: "var(--color-brand-ink)",
    soft: "var(--color-brand-soft)",
  },
  error: {
    key: "error",
    label: "异常",
    color: "var(--color-danger)",
    soft: "var(--color-danger-soft)",
  },
};

export function projectStatusToUnified(status: string): UnifiedStatus {
  if (status === "published") return "published";
  if (status === "pending") return "pending";
  return "scheduled";
}

export function receiptStatusToUnified(
  status: string,
  scheduledAt?: Date | string | null,
  now: number = Date.now(),
): UnifiedStatus {
  if (status === "published") return "published";
  if (status === "partial") return "error";
  if (scheduledAt) {
    const time = scheduledAt instanceof Date ? scheduledAt.getTime() : Date.parse(scheduledAt);
    if (!Number.isNaN(time) && time > now) return "scheduled";
  }
  return "pending";
}

export function unifiedStatusLabel(status: UnifiedStatus): string {
  return STATUS_THEME[status].label;
}
