import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Bot,
  Brain,
  Database,
  Plug,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/layout/section-tabs";
import { SETTINGS_TABS } from "@/components/layout/nav";
import { getPublicModelConfig } from "@/lib/ai/config";
import { fetchConnectorStatus } from "@/lib/connector/client";
import { getDb } from "@/lib/db";
import { listDataSources } from "@/lib/mcp";
import { listSkills } from "@/lib/skills";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "设置中心 · 创作工作台",
};

type SettingsCard = {
  href: string;
  title: string;
  description: string;
  status: string;
  icon: ReactNode;
};

function SettingsCardItem({ card }: { card: SettingsCard }) {
  return (
    <Link
      href={card.href}
      className="group flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] outline-none transition-[box-shadow,transform,border-color] duration-[var(--motion-duration-fast)] hover:-translate-y-0.5 hover:border-border hover:shadow-[var(--shadow-card-hover)] focus-visible:ring-4 focus-visible:ring-ring/25 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
        >
          {card.icon}
        </span>
        <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
          {card.status}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-base font-bold tracking-tight transition-colors group-hover:text-[var(--color-brand-ink)]">
          {card.title}
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground">{card.description}</p>
      </div>
      <span className="mt-auto text-xs font-medium text-[var(--color-brand-ink)]">
        前往设置 →
      </span>
    </Link>
  );
}

export default async function SettingsPage() {
  const [statusResult, db] = await Promise.all([fetchConnectorStatus(), getDb()]);
  const modelConfig = getPublicModelConfig();
  const sources = listDataSources(db);
  const skills = listSkills(db);
  const connectorStatus = statusResult.reachable
    ? "连接器运行中"
    : "连接器未运行";

  const cards: SettingsCard[] = [
    {
      href: "/settings/connections",
      title: "连接设置",
      description:
        "本地创作浏览器连接器、四平台登录状态、配对码与同步令牌。只读同步自己的作品与流量数据。",
      status: connectorStatus,
      icon: <Plug className="size-[18px]" />,
    },
    {
      href: "/settings/model",
      title: "模型设置",
      description:
        "查看模型提供方、模型名、Base URL 与 API Key 配置状态，并在服务端测试一次极短连接。",
      status: modelConfig.valid
        ? `${modelConfig.providerLabel} · ${modelConfig.modelName ?? "已配置"}`
        : "未配置或无效",
      icon: <Bot className="size-[18px]" />,
    },
    {
      href: "/settings/data-sources",
      title: "MCP 数据源",
      description:
        "接入本地 stdio MCP 服务器，按公开只读、账号只读与写入/发布分别管理授权与人工确认。",
      status: `${sources.length} 个数据源`,
      icon: <Database className="size-[18px]" />,
    },
    {
      href: "/settings/data",
      title: "数据与导入",
      description:
        "查看四平台连接状态、CSV 兜底导入、演示数据与同步批次；连接器不可用时仍可使用本地数据。",
      status: "流量与批次",
      icon: <RefreshCw className="size-[18px]" />,
    },
    {
      href: "/settings/skills",
      title: "运营技能",
      description:
        "管理内置与自定义 Markdown 技能，按场景和平台匹配注入 Agent PromptPlan，并保留版本历史。",
      status: `${skills.length} 个技能`,
      icon: <Sparkles className="size-[18px]" />,
    },
    {
      href: "/settings/memory",
      title: "记忆",
      description:
        "维护显式风格偏好与长期记忆条目，查看来源证据、版本历史并撤销不再适用的记忆。",
      status: "偏好与记忆",
      icon: <Brain className="size-[18px]" />,
    },
  ];

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="设置"
          title="设置中心"
          description="统一管理平台连接、模型、MCP 数据源、数据与导入、运营技能和记忆。所有配置与数据只保存在本机工作区。"
        />

        <SectionTabs items={SETTINGS_TABS} ariaLabel="设置导航" />

        <section aria-label="设置分类" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
            <SettingsCardItem key={card.href} card={card} />
          ))}
        </section>

        <section className="flex flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="size-4 text-[var(--color-brand-ink)]" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-tight">配置与安全说明</h2>
          </div>
          <ul className="grid gap-2 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2">
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              模型 API Key 与 MCP 环境变量只保存在服务端环境变量或配置中，页面与错误消息不回显。
            </li>
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              连接器只监听本机回环地址，不读取或导出 Cookie，也不保存平台密码；发布仍需用户亲手确认。
            </li>
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              写入/发布类 MCP 工具不会自动放行，必须在待执行任务中逐条人工确认后才执行一次。
            </li>
            <li className="rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/35 px-3 py-2.5">
              单用户本地部署，无登录与多用户隔离；如需公网访问，请在外层自行增加访问控制。
            </li>
          </ul>
        </section>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <Settings className="size-3" aria-hidden="true" />
          <span>设置中心只做配置入口，不改变现有业务数据与运行中的 Agent 权限。</span>
        </div>
      </main>
    </div>
  );
}
