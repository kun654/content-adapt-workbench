"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  clearAllDataAction,
  type ClearAllDataActionState,
} from "@/app/actions/data";
import {
  setAutoBackupAction,
  updateExportScopeAction,
} from "@/app/actions/settings";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CLEAR_ALL_CONFIRMATION_TEXT } from "@/lib/data/validation";
import type { ExportScope } from "@/lib/settings/types";

const EXPORT_SCOPE_OPTIONS: Array<{ key: keyof ExportScope; label: string }> = [
  { key: "content", label: "内容与素材" },
  { key: "schedule", label: "排期与发布结果" },
  { key: "data", label: "流量数据" },
  { key: "prefs", label: "设置与偏好" },
];

export function ExportScopePanel({ initialScope }: { initialScope: ExportScope }) {
  const [scope, setScope] = useState<ExportScope>(initialScope);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(key: keyof ExportScope) {
    const next = { ...scope, [key]: !scope[key] };
    const previous = scope;
    setScope(next);
    setMessage(null);
    startTransition(async () => {
      const result = await updateExportScopeAction(next);
      if (result.ok && result.exportScope) {
        setScope(result.exportScope);
        setMessage("导出范围已保存。");
      } else {
        setScope(previous);
        setMessage(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        选择要包含在 JSON 备份里的内容。导出文件不包含 API Key、模型密钥与连接器访问令牌。
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="导出范围">
        {EXPORT_SCOPE_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={scope[option.key]}
            disabled={pending}
            onClick={() => toggle(option.key)}
            data-testid={`export-scope-${option.key}`}
            className={`inline-flex h-[30px] items-center gap-1.5 rounded-[4px] border px-2.5 text-[12px] transition-colors ${
              scope[option.key]
                ? "border-foreground bg-card font-semibold text-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <span
              aria-hidden="true"
              className={`grid size-[13px] place-items-center rounded-[2px] border text-[10px] leading-none ${
                scope[option.key]
                  ? "border-foreground bg-foreground text-card"
                  : "border-border text-transparent"
              }`}
            >
              ✓
            </span>
            {option.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/api/data/export"
          download="workbench-data-export.json"
          data-testid="export-data-link"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          导出 JSON
        </a>
        {message ? (
          <span role="status" data-testid="export-scope-message" className="text-[12px] text-muted-foreground">
            {message}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function AutoBackupPanel({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !enabled;
    const previous = enabled;
    setEnabled(next);
    setMessage(null);
    startTransition(async () => {
      const result = await setAutoBackupAction(next);
      if (result.ok && typeof result.autoBackup === "boolean") {
        setEnabled(result.autoBackup);
        setMessage(result.autoBackup ? "已开启自动备份偏好。" : "已关闭自动备份偏好。");
      } else {
        setEnabled(previous);
        setMessage(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[5px] border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold">每天自动备份</p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
            记录是否希望每天自动备份的偏好；当前版本尚未内置定时快照任务，请定期手动导出 JSON 备份。
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="每天自动备份"
          disabled={pending}
          onClick={toggle}
          className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors disabled:opacity-60 ${
            enabled
              ? "border-foreground bg-foreground"
              : "border-border bg-[var(--color-surface-muted)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`block size-3 rounded-full bg-card shadow-sm transition-transform ${
              enabled ? "translate-x-[15px]" : "translate-x-[2px]"
            }`}
          />
        </button>
      </div>
      {message ? (
        <p role="status" data-testid="auto-backup-message" className="text-[12px] text-muted-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function ClearAllDangerPanel() {
  const [state, action, pending] = useActionState<
    ClearAllDataActionState | undefined,
    FormData
  >(clearAllDataAction, undefined);
  const [confirmation, setConfirmation] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const canStart = confirmation.trim() === CLEAR_ALL_CONFIRMATION_TEXT;

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, pending]);

  return (
    <div className="flex flex-col gap-3">
      {state?.ok ? (
        <p
          role={state.fileCleanupError ? "alert" : "status"}
          data-testid="clear-all-message"
          className={
            state.fileCleanupError
              ? "w-fit rounded-[3px] border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1.5 text-xs font-medium text-destructive"
              : "w-fit rounded-[3px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-1.5 text-xs font-medium text-[var(--color-success)]"
          }
        >
          {state.message}
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[color-mix(in_oklab,var(--destructive)_35%,transparent)] bg-[var(--color-danger-soft)]/35 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold">清空全部数据</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
              删除所有内容、排期、偏好和平台连接，无法恢复；请先导出备份。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="clear-all-open"
            onClick={() => {
              setConfirmation("");
              setModalOpen(true);
            }}
            className="border-[color-mix(in_oklab,var(--destructive)_45%,transparent)] text-[var(--color-accent,var(--destructive))]"
          >
            清空…
          </Button>
        </div>
      )}

      {!state?.ok && state?.message ? (
        <p
          role="alert"
          data-testid="clear-all-message"
          className="w-fit rounded-[3px] border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1.5 text-xs font-medium text-destructive"
        >
          {state.message}
        </p>
      ) : null}

      {modalOpen && !state?.ok ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          role="presentation"
        >
          <button
            type="button"
            aria-label="关闭确认弹窗"
            className="absolute inset-0 bg-[rgba(14,12,10,0.38)] backdrop-blur-[2px]"
            onClick={() => {
              if (!pending) setModalOpen(false);
            }}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-all-modal-title"
            data-testid="clear-all-modal"
            className="relative z-10 flex w-full max-w-md flex-col gap-4 rounded-[5px] border border-border bg-card p-6 shadow-[var(--shadow-float)]"
          >
            <h2 id="clear-all-modal-title" className="text-[17px] font-bold tracking-tight">
              再次确认：清空全部数据？
            </h2>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              此操作不可恢复，所有本地内容与记录都会被删除。建议先取消并导出备份。
            </p>
            <form action={action} className="flex flex-col gap-3">
              <input type="hidden" name="confirmation" value={confirmation} />
              <input type="hidden" name="secondConfirm" value="true" />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="clear-all-confirmation-input">
                  输入「{CLEAR_ALL_CONFIRMATION_TEXT}」以继续
                </Label>
                <Input
                  id="clear-all-confirmation-input"
                  data-testid="clear-all-confirmation-input"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  placeholder={CLEAR_ALL_CONFIRMATION_TEXT}
                  autoComplete="off"
                  disabled={pending}
                  className="bg-card"
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  disabled={pending}
                  data-testid="clear-all-cancel"
                >
                  取消
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={!canStart || pending}
                  data-testid="clear-all-confirm"
                >
                  {pending ? "清空中…" : "确认清空全部数据"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
