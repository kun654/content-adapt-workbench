"use client";

import { useActionState, useState } from "react";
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
  const [confirming, setConfirming] = useState(false);
  const canStart = confirmation.trim() === CLEAR_ALL_CONFIRMATION_TEXT;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h3 className="text-lg font-bold tracking-tight">导出本地数据</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          下载当前工作台的本地数据 JSON（内容项目与母稿、平台版本、素材清单、发布与排期、流量与同步批次、周报、偏好与记忆、运行与审批记录、技能与数据源配置）。不包含
          API Key、模型密钥、连接器令牌/配对码哈希与连接器浏览器 profile。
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

      <div className="flex flex-col gap-3 border-t border-border/60 pt-5">
        <h3 className="text-lg font-bold tracking-tight">清空全部数据</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          清空前请先在终端执行{" "}
          <code className="rounded-[10px] bg-card px-1.5 py-0.5 font-mono text-xs">
            npm run db:backup
          </code>{" "}
          备份数据库。清空会删除全部内容项目、平台版本、素材文件、发布包与排期、流量、周报、记忆与偏好、技能、数据源配置与
          Agent 运行记录，并撤销所有连接器令牌与配对码，操作不可恢复。
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          连接器的浏览器 profile（平台登录态）不在工作台导出与清空范围内；如需清除，请在连接器侧单独处理（例如删除本机
          data/connector-profile/）。
        </p>

        {state?.ok ? (
          <p
            role={state.fileCleanupError ? "alert" : "status"}
            data-testid="clear-all-message"
            className={
              state.fileCleanupError
                ? "w-fit rounded-full border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1.5 text-xs font-medium text-destructive"
                : "w-fit rounded-full border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-1.5 text-xs font-medium text-[var(--color-success)]"
            }
          >
            {state.message}
          </p>
        ) : !confirming ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (canStart) setConfirming(true);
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
                className="sm:max-w-xs"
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
        ) : (
          <form
            action={action}
            className="flex flex-col gap-2 rounded-[14px] border border-destructive/25 bg-[var(--color-danger-soft)]/40 p-3"
          >
            <input type="hidden" name="confirmation" value={confirmation} />
            <input type="hidden" name="secondConfirm" value="true" />
            <p role="alert" className="text-sm font-medium text-destructive">
              确认清空全部数据？此操作不可恢复，请确认已执行 npm run db:backup。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={pending}
                data-testid="clear-all-confirm"
              >
                {pending ? "清空中…" : "确认清空全部数据"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirming(false)}
                disabled={pending}
              >
                取消
              </Button>
            </div>
          </form>
        )}

        {!state?.ok && state?.message ? (
          <p
            role="alert"
            data-testid="clear-all-message"
            className="w-fit rounded-full border border-destructive/25 bg-[var(--color-danger-soft)] px-3 py-1.5 text-xs font-medium text-destructive"
          >
            {state.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
