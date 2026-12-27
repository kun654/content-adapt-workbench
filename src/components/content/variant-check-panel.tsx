import { RecheckButton } from "@/components/content/recheck-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  ComplianceRiskLevel,
  SpecCheckResult,
  SpecCheckStatus,
  VariantCheckReport,
} from "@/lib/content/rules/types";
import { formatDateTime } from "@/lib/shared/format";

const STATUS_LABELS: Record<SpecCheckStatus, string> = {
  pass: "通过",
  warning: "警告",
  exceeded: "超限",
};

const RISK_LABELS: Record<ComplianceRiskLevel, string> = {
  high: "高风险",
  medium: "中风险",
  low: "低风险",
};

const STATUS_TONES: Record<SpecCheckStatus, string> = {
  pass: "border-border/70 bg-card text-muted-foreground",
  warning:
    "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-card text-[var(--color-warning)]",
  exceeded:
    "border-[color-mix(in_oklab,var(--color-danger)_35%,transparent)] bg-card text-[var(--color-danger)]",
};

const ITEM_TONES: Record<SpecCheckStatus, string> = {
  pass: "border-border/70 bg-[var(--color-surface-muted)]/45",
  warning:
    "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)]/60",
  exceeded:
    "border-[color-mix(in_oklab,var(--color-danger)_35%,transparent)] bg-[var(--color-danger-soft)]/65",
};

const RISK_TONES: Record<ComplianceRiskLevel, string> = {
  high: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
  medium: "bg-[var(--color-warning-soft)] text-[var(--color-warning)]",
  low: "bg-[var(--color-surface-muted)] text-muted-foreground",
};

function unitOf(result: SpecCheckResult): string {
  return result.metric === "max_length" ? "字" : "个";
}

export function VariantCheckPanel({
  projectId,
  platform,
  report,
}: {
  projectId: string;
  platform: string;
  report: VariantCheckReport;
}) {
  const { spec, compliance } = report;

  return (
    <Card className="border-border/70 bg-card/95">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="text-lg">
              <h2>发布前检查</h2>
            </CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              规则版检查 · 不调用模型、不创建 Agent 运行
            </CardDescription>
          </div>
          <RecheckButton projectId={projectId} platform={platform} />
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="检查摘要">
          <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            硬上限超限 {spec.hardCount}
          </span>
          <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            软建议提醒 {spec.warningCount}
          </span>
          <span className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            合规命中 {compliance.hits.length}
          </span>
        </div>
        <p className="rounded-[14px] bg-[var(--color-surface-muted)]/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          检查基于最近保存的平台版本。{spec.advice} 已核实的硬上限超出时会拦截保存。
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <section aria-label="规格检查" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-tight">规格检查</h3>
            <span className="text-[11px] text-muted-foreground">{spec.results.length} 项规则</span>
          </div>
          {!spec.hasRules ? (
            <p className="rounded-[14px] border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
              暂无该平台规格规则。
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {spec.results.map((result) => (
                <li
                  key={result.ruleId}
                  className={`rounded-[16px] border p-3 ${ITEM_TONES[result.status]}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">{result.label}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          result.level === "hard"
                            ? "bg-[var(--color-danger-soft)] text-[var(--color-danger)]"
                            : "bg-[var(--color-surface-muted)] text-muted-foreground"
                        }`}
                      >
                        {result.level === "hard" ? "硬上限" : "软建议"}
                      </span>
                      {!result.verified ? (
                        <span className="rounded-full border border-dashed border-border bg-card/70 px-2 py-0.5 text-[11px] text-muted-foreground">
                          待核实
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_TONES[result.status]}`}
                      >
                        {STATUS_LABELS[result.status]}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[13px] text-foreground">
                    当前 {result.current} {unitOf(result)} / 上限 {result.limit} {unitOf(result)}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {result.message}
                  </p>
                  <p className="mt-1.5 break-words text-[11px] leading-relaxed text-muted-foreground/90">
                    来源：{result.source} · 更新于 {formatDateTime(result.updatedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="合规预检" className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold tracking-tight">合规预检</h3>

          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-medium text-muted-foreground">
              词表命中（{compliance.hits.length}）
            </h4>
            {compliance.hits.length === 0 ? (
              <p className="rounded-[14px] border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
                未命中词表规则。
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {compliance.hits.map((hit) => (
                  <li
                    key={`${hit.ruleId}-${hit.fieldLabel}-${hit.position}-${hit.end}`}
                    className="rounded-[16px] border border-[color-mix(in_oklab,var(--color-danger)_25%,transparent)] bg-[var(--color-danger-soft)]/55 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">{hit.ruleTitle}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${RISK_TONES[hit.riskLevel]}`}
                      >
                        {RISK_LABELS[hit.riskLevel]}
                      </span>
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px]">
                      <span className="text-muted-foreground">命中词</span>
                      <span className="rounded-md bg-card px-1.5 py-0.5 font-semibold text-[var(--color-danger)]">
                        {hit.matchedText}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        · {hit.fieldLabel} 第 {hit.position + 1} 个字
                      </span>
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-foreground/90">
                      修改建议：{hit.suggestion}
                    </p>
                    <p className="mt-1.5 break-words text-[11px] leading-relaxed text-muted-foreground/90">
                      来源：{hit.source} · 更新于 {formatDateTime(hit.updatedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-medium text-muted-foreground">
              发布提醒（{compliance.reminders.length}）
            </h4>
            {compliance.reminders.length === 0 ? (
              <p className="rounded-[14px] border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
                暂无平台提醒项。
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {compliance.reminders.map((reminder) => (
                  <li
                    key={reminder.ruleId}
                    className="rounded-[16px] border border-border/70 bg-[var(--color-surface-muted)]/50 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">{reminder.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${RISK_TONES[reminder.riskLevel]}`}
                      >
                        {RISK_LABELS[reminder.riskLevel]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {reminder.message}
                    </p>
                    <p className="mt-1.5 break-words text-[11px] leading-relaxed text-muted-foreground/90">
                      来源：{reminder.source} · 更新于 {formatDateTime(reminder.updatedAt)}
                      {!reminder.verified ? " · 待核实" : null}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            {compliance.disclaimer}
          </p>
        </section>
      </CardContent>
    </Card>
  );
}
