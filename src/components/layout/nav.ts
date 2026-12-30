export const NAV_ITEMS = [
  { key: "content", href: "/workspace", label: "内容" },
  { key: "calendar", href: "/calendar", label: "日历" },
  { key: "data", href: "/data", label: "数据" },
  { key: "hot", href: "/hot", label: "热点" },
] as const;

export const SETTINGS_NAV_ITEM = {
  key: "settings",
  href: "/settings/model",
  label: "设置",
} as const;

export type NavKey = (typeof NAV_ITEMS)[number]["key"];
export type ActiveNavKey = NavKey | typeof SETTINGS_NAV_ITEM.key;

export type SectionTabItem = {
  href: string;
  label: string;
  exact?: boolean;
};

// 兼容旧引用，待测试更新后移除；页面已不再使用发布子标签。
export const PUBLISH_TABS: readonly SectionTabItem[] = [
  { href: "/workspace", label: "内容项目", exact: true },
  { href: "/calendar", label: "发布日历" },
];

export const DATA_TABS: readonly SectionTabItem[] = [
  { href: "/data", label: "数据大屏", exact: true },
  { href: "/comments", label: "评论洞察" },
  { href: "/reports", label: "周报" },
];

export const HOT_TABS: readonly SectionTabItem[] = [
  { href: "/hot", label: "热榜聚合", exact: true },
  { href: "/hot/news", label: "行业新闻" },
  { href: "/research", label: "选题研究" },
];

export const SETTINGS_REGULAR_TABS: readonly SectionTabItem[] = [
  { href: "/settings/connections", label: "平台账号" },
  { href: "/settings/data", label: "数据导入导出" },
  { href: "/settings/model", label: "AI 助手" },
];

export const SETTINGS_ADVANCED_TABS: readonly SectionTabItem[] = [
  { href: "/settings/data-sources", label: "MCP 数据源" },
  { href: "/settings/skills", label: "技能提示词" },
  { href: "/settings/memory", label: "记忆管理" },
  { href: "/settings/developer", label: "开发者选项" },
];

export const SETTINGS_TABS: readonly SectionTabItem[] = [
  ...SETTINGS_REGULAR_TABS,
  ...SETTINGS_ADVANCED_TABS,
];

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

function matchesPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function resolveActiveNav(pathname: string): ActiveNavKey | undefined {
  if (!pathname) return undefined;
  const normalized = normalizePath(pathname);
  if (
    normalized === "/" ||
    matchesPath(normalized, "/data") ||
    matchesPath(normalized, "/comments") ||
    matchesPath(normalized, "/reports")
  ) {
    return "data";
  }
  if (matchesPath(normalized, "/workspace") || matchesPath(normalized, "/projects")) {
    return "content";
  }
  if (matchesPath(normalized, "/calendar")) {
    return "calendar";
  }
  if (matchesPath(normalized, "/hot") || matchesPath(normalized, "/research")) {
    return "hot";
  }
  if (matchesPath(normalized, "/settings")) return "settings";
  return undefined;
}

export function isTabActive(pathname: string, item: SectionTabItem): boolean {
  if (!pathname) return false;
  const normalized = normalizePath(pathname);
  if (item.exact) return normalized === item.href;
  return matchesPath(normalized, item.href);
}
