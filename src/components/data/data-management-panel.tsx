"use client";

import { useActionState, useEffect, useState } from "react";
import {
  clearAllDataAction,
  type ClearAllDataActionState,
} from "@/app/actions/data";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CLEAR_ALL_CONFIRMATION_TEXT } from "@/lib/data/validation";


export function DataManagementPanel() {
  const [state, action, pending] = useActionState<
    ClearAllDataActionState | undefined,
    FormData
  >(clearAllDataAction, undefined);
  const [confirmation, setConfirmation] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [dangerChecked, setDangerChecked] = useState(false);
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-bold tracking-tight">导出本地数据</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          下载当前工作台的本地数据 JSON（内容项目与作品正文、各平台内容、素材清单、发布与排期、流量与同步记录、周报、偏好与记忆、运行记录、技能与数据源配置）。不包含
          API Key、模型密钥与连接器访问令牌。
        </p>
        <div>
          <a
            href="/api/data/export"
            download="workbench-data-export.json"
            data-testid="export-data-link"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            下载数据导出 JSON
          </a>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-[4px] border border-destructive/30 bg-[var(--color-danger-soft)]/35 p-5">
        <h2 className="text-lg font-bold tracking-tight text-destructive">危险操作：清空全部数据</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          清空后内容项目、各平台内容、素材、排期、流量、周报、记忆、技能与运行记录都会被删除，连接器令牌也会失效；操作不可恢复，请先导出备份。
        </p>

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
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (canStart) {
                setDangerChecked(false);
                setModalOpen(true);
              }
            }}
            className="flex flex-col gap-2"
          >
            <Label htmlFor="clear-all-confirmation-input">
              输入「{CLEAR_ALL_CONFIRMATION_TEXT}」以继续
            </Label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id="clear-all-confirmation-input"
                data-testid="clear-all-confirmation-input"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                placeholder={CLEAR_ALL_CONFIRMATION_TEXT}
                autoComplete="off"
                className="bg-card sm:max-w-xs"
                disabled={pending}
              />
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={!canStart || pending}
                data-testid="clear-all-start"
              >
                清空全部数据
              </Button>
            </div>
          </form>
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
      </div>

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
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
            className="relative z-10 flex w-full max-w-md flex-col gap-4 rounded-[4px] border border-border bg-card p-6 shadow-[var(--shadow-float)]"
          >
            <h2 id="clear-all-modal-title" className="text-lg font-bold tracking-tight">
              再次确认：清空全部数据？
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              此操作不可恢复，所有本地内容与记录都会被删除。建议先取消并导出备份。
            </p>
            <form action={action} className="flex flex-col gap-3">
              <input type="hidden" name="confirmation" value={confirmation} />
              <input type="hidden" name="secondConfirm" value="true" />
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={dangerChecked}
                  onChange={(event) => setDangerChecked(event.target.checked)}
                  disabled={pending}
                  className="mt-0.5 size-4 shrink-0 accent-destructive"
                />
                <span>我确认已备份，并了解清空后无法恢复</span>
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">
                点击确认后立即删除，无法撤销。
              </p>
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
                  disabled={pending || !dangerChecked}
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
