import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Bot, Settings2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { BudgetPanel } from "@/components/xray/budget-panel";
import { getDb } from "@/lib/db";
import {
  XRAY_RUN_STATUS_LABELS,
  evaluateBudgets,
  formatDurationMs,
  formatRunCost,
  formatTokenCount,
  formatXrayTimestamp,
  listXrayRuns,
  permissionModeLabel,
  runStatusLabel,
  strategyLabel,
  type XrayRunFilter,
} from "@/lib/observability";
import { listProjects } from "@/lib/projects/service";
import type { AgentRunStatus } from "@/lib/agent/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "运行观测 · 创作工作台",
};

const VALID_STATUSES = new Set(Object.keys(XRAY_RUN_STATUS_LABELS));

function statusBadgeClass(status: string): string {
  if (status === "failed") {
    return "border-[color-mix(in_oklab,var(--color-danger)_30%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  if (status === "waiting_approval") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  if (status === "done") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  return "border-[color-mix(in_oklab,var(--color-brand)_30%,transparent)] bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]";
}

export default async function XrayPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[]; project?: string | string[] }>;
}) {
  const query = await searchParams;
  const rawStatus = typeof query.status === "string" ? query.status : "";
  const status = VALID_STATUSES.has(rawStatus) ? (rawStatus as AgentRunStatus) : undefined;
  const projectId = typeof query.project === "string" ? query.project : "";
  const filter: XrayRunFilter = {
    ...(status ? { status } : {}),
    ...(projectId ? { projectId } : {}),
  };
  const db = await getDb();
  const [projects, runs] = await Promise.all([
    listProjects(),
    Promise.resolve(listXrayRuns(db, { filter })),
  ]);
  const budget = evaluateBudgets(db, process.env);
  const hasFilter = Boolean(status || projectId);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          eyebrow="X-Ray"
          title="运行观测"
          description="查看每次 Agent 运行的时间线、PromptPlan 快照、审批、工具调用、延迟拆分与成本。数据全部来自本地 SQLite；未定价模型的调用显示为「未定价」并单独统计。"
          actions={
            <>
              <Link
                href="/workspace"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Bot className="size-4" aria-hidden="true" />
                内容项目
              </Link>
              <Link
                href="/settings/model"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                <Settings2 className="size-4" aria-hidden="true" />
                模型与单价
              </Link>
            </>
          }
        />

        <BudgetPanel budget={budget} />

        <section
          aria-label="筛选运行"
          className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
              <Activity className="size-4 text-muted-foreground" aria-hidden="true" />
              运行列表
              <span
                data-testid="xray-run-count"
                className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums"
              >
                {runs.length} 条
              </span>
            </h2>
            {hasFilter ? (
              <Link
                href="/xray"
                className="text-xs font-medium text-[var(--color-brand-ink)] hover:underline"
              >
                清除筛选
              </Link>
            ) : null}
          </div>
          <form method="get" className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
              <span>状态</span>
              <select
                name="status"
                defaultValue={status ?? ""}
                className="h-9 w-full min-w-0 rounded-full border border-border bg-card/80 px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring"
              >
                <option value="">全部状态</option>
                {Object.entries(XRAY_RUN_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-muted-foreground">
              <span>内容项目</span>
              <select
                name="project"
                defaultValue={projectId}
                className="h-9 w-full min-w-0 rounded-full border border-border bg-card/80 px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring"
              >
                <option value="">全部项目</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className={buttonVariants({ variant: "outline", size: "sm", className: "w-full sm:w-auto" })}
            >
              筛选
            </button>
          </form>
        </section>

        {runs.length === 0 ? (
          <section className="rounded-[22px] border border-dashed border-border/70 bg-card/70 p-6 text-sm leading-relaxed text-muted-foreground">
            {hasFilter
              ? "当前筛选条件下没有运行记录。可以清除筛选查看全部运行。"
              : "还没有运行记录。在助手侧栏中发起一次运行后，这里会显示时间线、审批、延迟与成本。"}
          </section>
        ) : (
          <ul className="flex min-w-0 flex-col gap-3" data-testid="xray-run-list">
            {runs.map((run) => (
              <li
                key={run.id}
                data-testid="xray-run-item"
                data-run-id={run.id}
                data-run-status={run.status}
                className="min-w-0 rounded-[22px] border border-border/70 bg-card/95 p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[color-mix(in_oklab,var(--color-brand)_35%,var(--border))]"
              >
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(run.status)}`}
                    >
                      {runStatusLabel(run.status)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {strategyLabel(run.strategy)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {permissionModeLabel(run.permissionMode)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {run.projectId ? (run.projectTitle ?? "未命名项目") : "默认会话"}
                    </span>
                    <time
                      dateTime={run.createdAt.toISOString()}
                      className="text-[11px] text-muted-foreground tabular-nums"
                    >
                      {formatXrayTimestamp(run.createdAt)}
                    </time>
                  </div>
                  <Link
                    href={`/xray/${run.id}`}
                    data-testid="xray-run-link"
                    className="min-w-0 text-sm leading-snug font-semibold break-words text-foreground outline-none hover:text-[var(--color-brand-ink)] hover:underline"
                  >
                    {run.input || "（无输入）"}
                  </Link>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] sm:grid-cols-3 lg:grid-cols-6">
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">模型</dt>
                      <dd className="break-words text-foreground">
                        {run.provider ? `${run.provider} · ` : ""}
                        {run.model ?? "—"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">步数</dt>
                      <dd className="text-foreground tabular-nums">{run.steps}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Token（输入/输出）</dt>
                      <dd className="break-words text-foreground tabular-nums">
                        {formatTokenCount(run.totalTokens)}
                        <span className="text-muted-foreground">
                          {" "}
                          / {formatTokenCount(run.promptTokens)} ·{" "}
                          {formatTokenCount(run.completionTokens)}
                        </span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">耗时</dt>
                      <dd className="text-foreground tabular-nums">
                        {formatDurationMs(run.durationMs)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">成本</dt>
                      <dd className="break-words text-foreground tabular-nums" data-testid="xray-run-cost">
                        {formatRunCost(run)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">未定价调用</dt>
                      <dd className="text-foreground tabular-nums" data-testid="xray-run-unpriced">
                        {run.unpricedCalls}
                      </dd>
                    </div>
                  </dl>
                  {run.errorKind || run.errorMessage ? (
                    <p className="text-xs leading-relaxed break-words text-destructive">
                      {run.errorKind ? `${run.errorKind}：` : ""}
                      {run.errorMessage ?? ""}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
