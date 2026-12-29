"use client";

import { useActionState } from "react";
import {
  syncCommentsAction,
  type CommentsActionState,
} from "@/app/actions/comments";
import { Button } from "@/components/ui/button";

const INITIAL_STATE: CommentsActionState = {};

export type CommentPlatformSyncInfo = {
  platform: string;
  displayName: string;
  adapterVersion: string | null;
  verifiedAt: string | null;
  latestStatusLabel: string | null;
  latestStartedAtLabel: string | null;
  latestCommentCount: number | null;
  latestErrorMessage: string | null;
  configError: string | null;
};

function SyncPlatformRow({
  info,
  disabled,
  disabledHint,
}: {
  info: CommentPlatformSyncInfo;
  disabled: boolean;
  disabledHint: string;
}) {
  const [state, action, pending] = useActionState(syncCommentsAction, INITIAL_STATE);
  return (
    <li
      data-testid={`comment-platform-${info.platform}`}
      className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">{info.displayName}</p>
          <span className="text-xs text-muted-foreground">
            {info.adapterVersion ? `适配器 v${info.adapterVersion}` : "适配器不可用"}
          </span>
          <span className="text-xs text-muted-foreground">
            {info.verifiedAt ?? "未实测核对"}
          </span>
        </div>
        <form action={action}>
          <input type="hidden" name="platform" value={info.platform} />
          <Button
            type="submit"
            size="sm"
            disabled={disabled || pending}
            data-testid={`sync-comments-${info.platform}`}
          >
            {pending ? "同步中…" : "同步评论"}
          </Button>
        </form>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {info.configError
          ? `适配器配置错误：${info.configError}`
          : info.latestStatusLabel
            ? `最近同步：${info.latestStatusLabel}${
                info.latestStartedAtLabel ? `（${info.latestStartedAtLabel}）` : ""
              }${
                info.latestCommentCount !== null ? ` · 写入 ${info.latestCommentCount} 条评论` : ""
              }`
            : "尚无评论同步记录"}
      </p>
      {info.latestErrorMessage ? (
        <p className="text-xs leading-relaxed text-destructive">
          最近失败原因：{info.latestErrorMessage}
        </p>
      ) : null}
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          data-testid={`comment-sync-message-${info.platform}`}
          className={
            state.ok
              ? "rounded-[10px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-sm text-[var(--color-success)]"
              : "rounded-[10px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive"
          }
        >
          {state.message}
        </p>
      ) : null}
      {disabled && disabledHint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{disabledHint}</p>
      ) : null}
    </li>
  );
}

export function CommentsSyncPanel({
  platforms,
  connectorReachable,
  riskAccepted,
  paired,
}: {
  platforms: CommentPlatformSyncInfo[];
  connectorReachable: boolean;
  riskAccepted: boolean;
  paired: boolean;
}) {
  let disabledHint = "";
  if (!connectorReachable) {
    disabledHint = "连接器未运行：请在本机终端执行 npm run connector。";
  } else if (!riskAccepted) {
    disabledHint = "需先在连接器终端确认风险告知后才能同步评论。";
  } else if (!paired) {
    disabledHint = "请先在设置中心 /settings/connections 完成连接器配对。";
  }
  const baseDisabled = !connectorReachable || !riskAccepted || !paired;
  return (
    <ul className="grid gap-3 md:grid-cols-2" aria-label="评论同步平台">
      {platforms.map((info) => (
        <SyncPlatformRow
          key={info.platform}
          info={info}
          disabled={baseDisabled || Boolean(info.configError)}
          disabledHint={
            info.configError
              ? "修复该平台适配器配置后可继续同步。"
              : baseDisabled
                ? disabledHint
                : ""
          }
        />
      ))}
    </ul>
  );
}
