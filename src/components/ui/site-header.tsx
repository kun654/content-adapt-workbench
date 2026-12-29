import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export function SiteHeader({
  active,
}: {
  active?:
    | "dashboard"
    | "workspace"
    | "calendar"
    | "reports"
    | "data"
    | "connections"
    | "model"
    | "memory";
}) {
  const navLinkClass = (isActive: boolean) =>
    `rounded-full px-3 py-1.5 text-sm transition-colors duration-[var(--motion-duration-fast)] ${
      isActive
        ? "bg-[var(--color-brand-soft)] font-medium text-[var(--color-brand-ink)]"
        : "text-muted-foreground hover:bg-card hover:text-foreground"
    }`;

  return (
    <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="glass-surface mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 rounded-[24px] px-3 py-2 sm:rounded-full sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full bg-primary shadow-[0_0_0_4px_var(--color-brand-soft)]"
          />
          <Link
            href="/"
            className="truncate text-sm font-semibold tracking-tight outline-none focus-visible:ring-4 focus-visible:ring-ring/25"
          >
            创作工作台
          </Link>
        </div>
        <nav aria-label="主导航" className="flex flex-wrap items-center gap-1">
          <Link
            href="/"
            aria-current={active === "dashboard" ? "page" : undefined}
            className={navLinkClass(active === "dashboard")}
          >
            首页
          </Link>
          <Link
            href="/workspace"
            aria-current={active === "workspace" ? "page" : undefined}
            className={navLinkClass(active === "workspace")}
          >
            工作台
          </Link>
          <Link
            href="/calendar"
            aria-current={active === "calendar" ? "page" : undefined}
            className={navLinkClass(active === "calendar")}
          >
            发布日历
          </Link>
          <Link
            href="/reports"
            aria-current={active === "reports" ? "page" : undefined}
            className={navLinkClass(active === "reports")}
          >
            周报
          </Link>
          <Link
            href="/settings/data"
            aria-current={active === "data" ? "page" : undefined}
            className={navLinkClass(active === "data")}
          >
            数据
          </Link>
          <Link
            href="/settings/connections"
            aria-current={active === "connections" ? "page" : undefined}
            className={navLinkClass(active === "connections")}
          >
            连接设置
          </Link>
          <Link
            href="/settings/model"
            aria-current={active === "model" ? "page" : undefined}
            className={navLinkClass(active === "model")}
          >
            模型设置
          </Link>
          <Link
            href="/settings/memory"
            aria-current={active === "memory" ? "page" : undefined}
            className={navLinkClass(active === "memory")}
          >
            记忆
          </Link>
        </nav>
        <Link href="/projects/new" className={buttonVariants({ size: "sm" })}>
          新建内容项目
        </Link>
      </div>
    </header>
  );
}
