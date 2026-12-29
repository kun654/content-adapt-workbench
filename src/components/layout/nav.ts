export const NAV_ITEMS = [
  { key: "dashboard", href: "/", label: "首页" },
  { key: "workspace", href: "/workspace", label: "工作台" },
  { key: "calendar", href: "/calendar", label: "发布日历" },
  { key: "reports", href: "/reports", label: "周报" },
  { key: "research", href: "/research", label: "选题研究" },
  { key: "data", href: "/settings/data", label: "数据" },
  { key: "connections", href: "/settings/connections", label: "连接设置" },
  { key: "model", href: "/settings/model", label: "模型设置" },
  { key: "memory", href: "/settings/memory", label: "记忆" },
  { key: "skills", href: "/settings/skills", label: "技能" },
  { key: "dataSources", href: "/settings/data-sources", label: "数据源" },
] as const;

export type NavKey = (typeof NAV_ITEMS)[number]["key"];

export function resolveActiveNav(pathname: string): NavKey | undefined {
  if (!pathname) return undefined;
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (normalized === "/") return "dashboard";
  for (const item of NAV_ITEMS) {
    if (item.href === "/") continue;
    if (normalized === item.href || normalized.startsWith(`${item.href}/`)) {
      return item.key;
    }
  }
  return undefined;
}
