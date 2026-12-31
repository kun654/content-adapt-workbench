"use client";

import { useActionState, useState } from "react";
import { testModelConnectionAction, type ModelTestActionState } from "@/app/actions/model";
import {
  saveModelSettingsAction,
  type SettingsActionState,
} from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import {
  MODEL_SETTING_PROVIDER_LABELS,
  MODEL_SETTING_PROVIDERS,
  type ModelSettingProvider,
  type PublicModelSettings,
} from "@/lib/settings/types";

const PROVIDER_DEFAULT_MODELS: Record<ModelSettingProvider, string> = {
  demo: "fake-model",
  openai: "",
  deepseek: "deepseek-chat",
  anthropic: "claude-sonnet-4-5",
};

const INPUT_CLASS =
  "h-[34px] w-full min-w-0 rounded-[4px] border border-border bg-card px-2.5 text-[13px] text-foreground outline-none focus-visible:border-foreground";

function baseUrlHint(provider: ModelSettingProvider): string {
  if (provider === "deepseek") return "留空使用 https://api.deepseek.com/v1";
  if (provider === "anthropic") return "留空使用 https://api.anthropic.com";
  if (provider === "demo") return "演示模型不需要 Base URL";
  return "例如 https://api.openai.com/v1";
}

export function ModelSettingsForm({ initial }: { initial: PublicModelSettings }) {
  const [provider, setProvider] = useState<ModelSettingProvider>(initial.provider);
  const [modelName, setModelName] = useState(initial.modelName);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const [apiKey, setApiKey] = useState("");

  const [saveState, saveAction, savePending] = useActionState<
    SettingsActionState | undefined,
    FormData
  >(async (previousState, formData) => {
    const result = await saveModelSettingsAction(previousState, formData);
    if (result.ok) setApiKey("");
    return result;
  }, undefined);
  const [testState, testAction, testPending] = useActionState<
    ModelTestActionState | null,
    FormData
  >(testModelConnectionAction, null);

  const savedBaseUrlText =
    initial.provider === "demo"
      ? "不需要（演示模型）"
      : initial.baseUrl || "未配置";

  return (
    <div className="flex flex-col gap-3">
      <form action={saveAction} noValidate className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-muted-foreground">
            提供方
            <select
              name="provider"
              value={provider}
              onChange={(event) => {
                const next = event.target.value as ModelSettingProvider;
                setProvider(next);
                setModelName(PROVIDER_DEFAULT_MODELS[next]);
                setBaseUrl("");
                setApiKey("");
              }}
              className={INPUT_CLASS}
            >
              {MODEL_SETTING_PROVIDERS.map((value) => (
                <option key={value} value={value}>
                  {MODEL_SETTING_PROVIDER_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-muted-foreground">
            模型名
            <input
              name="modelName"
              value={modelName}
              onChange={(event) => setModelName(event.target.value)}
              placeholder={provider === "openai" ? "例如 gpt-4.1-mini" : "例如 deepseek-chat"}
              maxLength={120}
              className={INPUT_CLASS}
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-muted-foreground">
            Base URL（可选）
            <input
              name="baseUrl"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder={baseUrlHint(provider)}
              disabled={provider === "demo"}
              className={`${INPUT_CLASS} disabled:bg-[var(--color-surface-muted)] disabled:text-muted-foreground`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-muted-foreground">
            API Key
            <input
              name="apiKey"
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              autoComplete="off"
              placeholder={
                initial.apiKeyConfigured ? "已保存 ••••••••（留空保持不变）" : "未配置，本地模型可留空"
              }
              disabled={provider === "demo"}
              className={`${INPUT_CLASS} disabled:bg-[var(--color-surface-muted)] disabled:text-muted-foreground`}
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="submit" size="sm" disabled={savePending}>
            {savePending ? "保存中…" : "保存模型配置"}
          </Button>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            formAction={testAction}
            disabled={testPending || savePending}
            data-testid="model-test-button"
          >
            {testPending ? "测试中…" : "测试连接"}
          </Button>
          <span className="text-[12px] leading-relaxed text-muted-foreground">
            API Key 只保存在服务端，页面与导出都不会回显；测试连接最多等待 15 秒。
          </span>
        </div>
      </form>

      {saveState?.message ? (
        <p
          role={saveState.ok ? "status" : "alert"}
          data-testid="model-save-message"
          className={
            saveState.ok
              ? "rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-[13px] text-[var(--color-success)]"
              : "rounded-[4px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-[13px] text-destructive"
          }
        >
          {saveState.message}
        </p>
      ) : null}

      {testState ? (
        <p
          role={testState.ok ? "status" : "alert"}
          data-testid="model-test-result"
          className={
            testState.ok
              ? "rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-[13px] text-[var(--color-success)]"
              : "rounded-[4px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-[13px] text-destructive"
          }
        >
          {testState.message}
        </p>
      ) : null}

      <div className="flex flex-col gap-1.5 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/50 px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
        <p>
          当前生效：
          <span data-testid="model-provider" className="font-medium text-foreground">
            {initial.providerLabel}
          </span>
          {" · "}
          <span data-testid="model-name" className="font-medium text-foreground">
            {initial.modelName || "未设置"}
          </span>
          {" · Base URL "}
          <span data-testid="model-base-url" className="break-all font-medium text-foreground">
            {savedBaseUrlText}
          </span>
          {" · API Key "}
          <span data-testid="model-api-key-status" className="font-medium text-foreground">
            {initial.apiKeyConfigured ? "已配置" : "未配置"}
          </span>
        </p>
        {initial.valid ? (
          <p data-testid="model-config-valid" className="text-[var(--color-success)]">
            模型配置完整，AI 助手可以使用。{initial.updatedAt ? "" : "（当前来自环境变量默认配置）"}
          </p>
        ) : (
          <p role="alert" data-testid="model-config-error" className="text-destructive">
            {initial.error ?? "模型配置无效。"}
          </p>
        )}
      </div>
    </div>
  );
}
