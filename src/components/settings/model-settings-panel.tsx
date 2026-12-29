import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PublicModelConfig } from "@/lib/ai/config";

function baseUrlText(config: PublicModelConfig): string {
  if (config.baseUrl) return config.baseUrl;
  return config.provider === "fake" ? "不需要（fake 提供方）" : "未配置";
}

export function ModelSettingsPanel({ config }: { config: PublicModelConfig }) {
  return (
    <Card className="border-border/70 bg-card/95">
      <CardHeader>
        <CardTitle>当前模型配置</CardTitle>
        <CardDescription>
          模型配置全部来自服务端环境变量（.env 或部署环境），本页只显示非敏感摘要，不回显
          API Key。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5">
            <dt className="text-xs text-muted-foreground">提供方</dt>
            <dd data-testid="model-provider" className="font-medium break-words">
              {config.providerLabel}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5">
            <dt className="text-xs text-muted-foreground">模型名</dt>
            <dd data-testid="model-name" className="font-medium break-words">
              {config.modelName ?? "未设置"}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5">
            <dt className="text-xs text-muted-foreground">Base URL</dt>
            <dd data-testid="model-base-url" className="font-medium break-all">
              {baseUrlText(config)}
            </dd>
          </div>
          <div className="flex flex-col gap-1 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5">
            <dt className="text-xs text-muted-foreground">API Key</dt>
            <dd data-testid="model-api-key-status" className="font-medium">
              {config.apiKeyConfigured ? "已配置" : "未配置"}
            </dd>
          </div>
        </dl>

        {config.valid ? (
          <p
            data-testid="model-config-valid"
            className="rounded-[10px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-[var(--color-success)]"
          >
            模型配置完整，可供 Agent 与 AI 功能使用。
          </p>
        ) : (
          <div
            role="alert"
            data-testid="model-config-error"
            className="flex flex-col gap-1.5 rounded-[10px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-destructive"
          >
            <p className="font-medium">{config.error ?? "模型配置无效。"}</p>
            {config.missingVariables.length > 0 ? (
              <p className="text-xs leading-relaxed">
                缺少的环境变量：
                {config.missingVariables.map((name) => (
                  <code
                    key={name}
                    className="mr-1.5 rounded-[10px] bg-card px-1.5 py-0.5 font-mono text-xs"
                  >
                    {name}
                  </code>
                ))}
              </p>
            ) : null}
            <p className="text-xs leading-relaxed">
              请在后端运行环境中设置后重启服务。未配置模型不影响内容项目、规格与合规检查、日历回执、连接器与周报等非
              Agent 功能。
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
