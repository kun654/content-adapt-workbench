import {
  formatXrayTimestamp,
  riskLevelLabel,
  splitPreview,
  type XrayPromptPlan,
} from "@/lib/observability";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function TextBlock({ label, text }: { label: string; text: string }) {
  const preview = splitPreview(text, 300);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h4 className="text-xs font-semibold text-muted-foreground">{label}</h4>
      {text ? (
        <>
          <pre className="max-w-full overflow-hidden rounded-[10px] border border-border/60 bg-[var(--color-surface-muted)]/30 px-3 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
            {preview.preview}
          </pre>
          {preview.truncated ? (
            <details className="min-w-0 text-[11px] text-muted-foreground">
              <summary className="w-fit cursor-pointer rounded-full border border-border/70 bg-card px-2.5 py-1 font-medium text-foreground outline-none hover:bg-[var(--color-surface-muted)]/60">
                展开完整{label}（共 {preview.full.length} 字符）
              </summary>
              <pre className="mt-1.5 max-w-full overflow-hidden rounded-[10px] border border-border/60 bg-[var(--color-surface-muted)]/30 px-3 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
                {preview.full}
              </pre>
            </details>
          ) : null}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">未记录</p>
      )}
    </div>
  );
}

export function PromptPlanPanel({ plan }: { plan: XrayPromptPlan | null }) {
  return (
    <Card className="border-border/70 bg-card/95" data-testid="xray-prompt-plan">
      <CardHeader>
        <CardTitle>
          <h2>PromptPlan 快照</h2>
        </CardTitle>
        <CardDescription>
          运行入队时固化的脱敏快照：包含规则、项目摘要、技能与工具清单；已过滤敏感字段，不展示密钥、记忆正文或原始系统提示全文。
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!plan ? (
          <p className="text-sm text-muted-foreground">该运行没有可解析的 PromptPlan 快照。</p>
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted-foreground">
              <div className="flex gap-1">
                <dt>版本</dt>
                <dd className="font-medium text-foreground tabular-nums">v{plan.version}</dd>
              </div>
              <div className="flex gap-1">
                <dt>构建时间</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {plan.builtAt ? formatXrayTimestamp(plan.builtAt) : "未记录"}
                </dd>
              </div>
            </dl>

            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <TextBlock label="系统规则" text={plan.systemRules} />
              <TextBlock label="项目摘要" text={plan.projectSummary} />
              <TextBlock
                label={`风格偏好${plan.stylePreferences ? `（revision ${plan.stylePreferences.revision}）` : ""}`}
                text={plan.stylePreferences?.text ?? ""}
              />
              <div className="flex min-w-0 flex-col gap-1">
                <h4 className="text-xs font-semibold text-muted-foreground">技能与数据源</h4>
                <p className="text-xs leading-relaxed break-words">
                  技能：
                  {plan.skills.length > 0
                    ? plan.skills
                        .map(
                          (skill) =>
                            `${skill.name}（${skill.slug} v${skill.version}${skill.appliesTo.length > 0 ? ` · ${skill.appliesTo.join("/")}` : ""}${skill.tools ? ` · 工具 ${skill.tools.join("/")}` : ""}）`,
                        )
                        .join("；")
                    : "无"}
                </p>
                <p className="text-xs leading-relaxed break-words">
                  数据源工具：{plan.dataSourceTools.length > 0 ? plan.dataSourceTools.join("、") : "无"}
                </p>
                <p className="text-xs leading-relaxed break-words">
                  注入记忆：
                  {plan.injectedMemories.length > 0
                    ? plan.injectedMemories
                        .map(
                          (memory) =>
                            `${memory.id}（${memory.scope}/${memory.kind} · ${memory.source}${memory.sourceRef ? `:${memory.sourceRef}` : ""}）`,
                        )
                        .join("；")
                    : plan.injectedMemoryIds.length > 0
                      ? plan.injectedMemoryIds.join("、")
                      : "无"}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <h4 className="text-xs font-semibold text-muted-foreground">
                可用工具（{plan.availableTools.length}）
              </h4>
              {plan.availableTools.length === 0 ? (
                <p className="text-xs text-muted-foreground">未记录</p>
              ) : (
                <ul className="flex min-w-0 flex-col gap-1.5">
                  {plan.availableTools.map((tool) => (
                    <li
                      key={tool.name}
                      className="flex min-w-0 flex-col gap-0.5 rounded-[10px] border border-border/60 bg-[var(--color-surface-muted)]/25 px-2.5 py-2 text-xs leading-relaxed"
                    >
                      <p className="break-words">
                        <span className="font-medium">{tool.name}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {riskLevelLabel(tool.riskLevel)}
                          {tool.proposalOnly ? " · 仅生成待确认任务" : ""}
                        </span>
                      </p>
                      {tool.description ? (
                        <p className="break-words text-muted-foreground">{tool.description}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {plan.recentMessages.length > 0 ? (
              <div className="flex min-w-0 flex-col gap-1.5">
                <h4 className="text-xs font-semibold text-muted-foreground">
                  近期消息（{plan.recentMessages.length}）
                </h4>
                <ul className="flex min-w-0 flex-col gap-1.5">
                  {plan.recentMessages.map((message, index) => (
                    <li
                      key={`${message.role}-${index}`}
                      className="min-w-0 rounded-[10px] border border-border/60 bg-[var(--color-surface-muted)]/25 px-2.5 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap [overflow-wrap:anywhere]"
                    >
                      <span className="font-medium text-muted-foreground">{message.role}：</span>
                      {message.content}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
