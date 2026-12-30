"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  aiComplianceAction,
  generateVariantsAction,
  type AiComplianceActionState,
  type AiVariantActionState,
} from "@/app/actions/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export type AiVariantAvailability = {
  available: boolean;
  modelValid: boolean;
  workerAvailable: boolean;
  message: string | null;
};

const RISK_LABELS: Record<string, string> = {
  high: "高风险",
  medium: "中风险",
  low: "低风险",
};

const FIELD_LABELS: Record<string, string> = {
  title: "选定标题",
  body: "正文/口播稿",
  tags: "标签",
  intro: "简介",
  coverText: "封面文案",
};

export function AiVariantActions({
  projectId,
  platform,
  platformName,
  hasActiveVariant,
  availability,
}: {
  projectId: string;
  platform: string;
  platformName: string;
  hasActiveVariant: boolean;
  availability: AiVariantAvailability;
}) {
  const [generateState, generateAction, generatePending] = useActionState<
    AiVariantActionState | undefined,
    FormData
  >(generateVariantsAction, undefined);
  const [complianceState, complianceAction, compliancePending] = useActionState<
    AiComplianceActionState | undefined,
    FormData
  >(aiComplianceAction, undefined);
  const disabled = !availability.available;

  return (
    <div className="flex flex-col gap-4" data-testid="ai-variant-actions">
      <div className="flex flex-wrap items-center gap-2">
        <form action={generateAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="mode" value="all" />
          <Button type="submit" size="sm" disabled={disabled || generatePending}>
            {generatePending ? "AI 生成中…" : "AI 生成全部平台"}
          </Button>
        </form>
        <form action={generateAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="platform" value={platform} />
          <input type="hidden" name="mode" value="platform" />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={disabled || generatePending || !hasActiveVariant}
          >
            {generatePending ? "AI 重生成中…" : `重新生成${platformName}版本`}
          </Button>
        </form>
        <form action={complianceAction}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="platform" value={platform} />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={disabled || compliancePending || !hasActiveVariant}
          >
            {compliancePending ? "AI 检查中…" : "获取 AI 合规建议"}
          </Button>
        </form>
      </div>

      {disabled ? (
        <div
          data-testid="ai-unavailable-hint"
          role="status"
          className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/55 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground"
        >
          {!availability.modelValid
            ? "还没有配置模型，请先在设置中完成模型接入；手动编辑与规则检查不受影响。"
            : "AI 助手暂不可用，请稍后重试；手动编辑与规则检查不受影响。"}{" "}
          {!availability.modelValid ? (
            <Link href="/settings/model" className="text-[var(--color-brand-ink)] hover:underline">
              前往设置
            </Link>
          ) : null}
        </div>
      ) : null}

      {generateState?.message ? (
        generateState.ok ? (
          <p
            role="status"
            data-testid="ai-variant-message"
            className="rounded-full border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-1 text-xs font-medium text-[var(--color-success)]"
          >
            {generateState.message}
          </p>
        ) : (
          <Alert variant="destructive" data-testid="ai-variant-message">
            <AlertDescription>{generateState.message}</AlertDescription>
          </Alert>
        )
      ) : null}

      {complianceState?.message && complianceState.ok === false ? (
        <Alert variant="destructive" data-testid="ai-compliance-message">
          <AlertDescription>{complianceState.message}</AlertDescription>
        </Alert>
      ) : null}

      {complianceState?.status === "fallback" ? (
        <Alert variant="destructive" data-testid="ai-compliance-fallback">
          <AlertDescription>{complianceState.message}</AlertDescription>
        </Alert>
      ) : null}

      {complianceState?.status === "ok" ? (
        <section
          aria-label="AI 合规建议"
          data-testid="ai-compliance-result"
          className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-3.5 text-xs leading-relaxed"
        >
          <h3 className="text-sm font-semibold">AI 合规建议</h3>
          {complianceState.suggestions && complianceState.suggestions.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {complianceState.suggestions.map((item, index) => (
                <li
                  key={`${item.field}-${index}`}
                  className="rounded-[10px] border border-border/60 bg-card/70 p-2.5"
                >
                  <p className="font-medium">
                    {FIELD_LABELS[item.field] ?? item.field} ·{" "}
                    {RISK_LABELS[item.riskLevel] ?? item.riskLevel}
                  </p>
                  <p className="mt-1 text-muted-foreground">风险：{item.issue}</p>
                  <p className="mt-0.5">建议：{item.suggestion}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">AI 未补充额外风险建议。</p>
          )}
          {complianceState.disclaimer ? (
            <p className="text-muted-foreground">{complianceState.disclaimer}</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
