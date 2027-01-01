"use client";

import { useState, useTransition } from "react";
import { Play, Settings2 } from "lucide-react";
import {
  runAutomationNowAction,
  saveAutomationSettingsAction,
} from "@/app/actions/publish";
import { Button } from "@/components/ui/button";
import type { AutomationSettings } from "@/lib/publish/automation";

type ToggleKey = "masterEnabled" | "autoPublishEnabled" | "precheckEnabled" | "backfillEnabled";

const RULES: Array<{
  key: ToggleKey;
  label: string;
  description: string;
}> = [
  {
    key: "autoPublishEnabled",
    label: "到点自动发布",
    description: "排期到点且已生成内容的平台，自动创建浏览器扩展发布任务；需要扩展在线才会真正发布。",
  },
  {
    key: "precheckEnabled",
    label: "发布前检查",
    description: "自动发布前先跑规则检查，硬上限超限或缺少内容时跳过。",
  },
  {
    key: "backfillEnabled",
    label: "发布后回填数据",
    description: "在数据页手动同步或回填各平台发布后的表现数据。",
  },
];

export function AutomationPanel({
  settings: initialSettings,
  compact = false,
}: {
  settings: AutomationSettings;
  compact?: boolean;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<ToggleKey | null>(null);
  const [, startTransition] = useTransition();

  const enabledCount = [
    settings.autoPublishEnabled,
    settings.precheckEnabled,
    settings.backfillEnabled,
  ].filter(Boolean).length;

  const toggle = (key: ToggleKey, value: boolean) => {
    const previous = settings;
    setSettings((current) => ({ ...current, [key]: value }));
    setPendingKey(key);
    setError(null);
    setStatus(null);
    startTransition(async () => {
      const field =
        key === "masterEnabled"
          ? "master"
          : key === "autoPublishEnabled"
            ? "autoPublish"
            : key === "precheckEnabled"
              ? "precheck"
              : "backfill";
      const formData = new FormData();
      formData.set("field", field);
      formData.set("enabled", String(value));
      try {
        const result = await saveAutomationSettingsAction(undefined, formData);
        if (result.ok && result.settings) {
          setSettings(result.settings);
          setStatus("自动化设置已保存");
        } else {
          setSettings(previous);
          setError(result.message ?? "自动化配置保存失败，请稍后重试。");
        }
      } catch {
        setSettings(previous);
        setError("自动化配置保存失败，请稍后重试。");
      } finally {
        setPendingKey(null);
      }
    });
  };

  const runNow = () => {
    setError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        const result = await runAutomationNowAction();
        if (!result.ok) {
          setError(result.message ?? "自动化执行失败，请稍后重试。");
          return;
        }
        setStatus(
          result.queued && result.queued > 0
            ? `已检查到点排期：加入发布队列 ${result.queued} 条${result.skipped ? `，跳过 ${result.skipped} 条` : ""}（等待浏览器扩展执行）`
            : "当前没有可入队的到点自动发布排期",
        );
      } catch {
        setError("自动化执行失败，请稍后重试。");
      }
    });
  };

  return (
    <section
      aria-label="自动化"
      data-testid="automation-panel"
      className={`flex flex-col gap-3 border border-border bg-card ${compact ? "p-4" : "p-4"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground">
            <Settings2 className="size-3.5" aria-hidden="true" />
            自动化
          </p>
          <h2 className="mt-1 text-[17px] font-bold tracking-[-0.01em]">发布自动化</h2>
        </div>
        <span
          data-testid="automation-enabled-count"
          className="shrink-0 rounded-[3px] border border-border bg-[var(--color-surface-muted)] px-2 py-1 text-[11px] font-medium text-muted-foreground"
        >
          已启用 {enabledCount} 项
        </span>
      </div>

      <label className="flex items-start justify-between gap-3 border-y border-border py-3">
        <span>
          <span className="block text-[13px] font-semibold">自动化总开关</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            关闭后，到点自动发布与检查都会暂停，已排期内容仍保留在日历。
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label="自动化总开关"
          checked={settings.masterEnabled}
          disabled={pendingKey === "masterEnabled"}
          onChange={(event) => toggle("masterEnabled", event.target.checked)}
          className="mt-1 size-4 shrink-0 accent-[var(--color-brand)]"
        />
      </label>

      <ul className="flex flex-col gap-2.5">
        {RULES.map((rule) => (
          <li
            key={rule.key}
            className={`flex items-start justify-between gap-3 rounded-[3px] border border-border bg-[var(--color-surface)] p-2.5 ${
              settings.masterEnabled ? "" : "opacity-60"
            }`}
          >
            <span className="min-w-0">
              <span className="block text-[13px] font-medium">{rule.label}</span>
              <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted-foreground">
                {rule.description}
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-label={rule.label}
              checked={settings[rule.key]}
              disabled={pendingKey === rule.key}
              onChange={(event) => toggle(rule.key, event.target.checked)}
              className="mt-1 size-4 shrink-0 accent-[var(--color-brand)]"
            />
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" className="text-xs leading-relaxed text-destructive">
          {error}
        </p>
      ) : null}
      {status ? (
        <p role="status" className="text-xs leading-relaxed text-[var(--color-success)]">
          {status}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-[11px] leading-relaxed text-muted-foreground">
          由已连接的浏览器扩展在平台页面执行；扩展离线时任务排队等待。
        </span>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={runNow}
          disabled={pendingKey !== null}
        >
          <Play className="size-3" aria-hidden="true" />
          立即检查
        </Button>
      </div>
    </section>
  );
}
