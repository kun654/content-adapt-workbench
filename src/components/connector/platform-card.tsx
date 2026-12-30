"use client";

import { useActionState } from "react";
import {
  openLoginAction,
  setPlatformDisabledAction,
  syncPlatformAction,
  type ConnectorActionState,
} from "@/app/actions/connector";
import { Button } from "@/components/ui/button";
import {
  CONNECTION_STATE_LABELS,
  type ConnectionState,
} from "@/lib/connector/types";

const INITIAL_STATE: ConnectorActionState = {};

function stateBadgeClass(state: ConnectionState): string {
  if (state === "connected") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (state === "login_required") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border/70 bg-[var(--color-surface-muted)] text-muted-foreground";
}

function messageClass(ok: boolean | undefined): string {
  if (ok) {
    return "rounded-[10px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-sm text-[var(--color-success)]";
  }
  return "rounded-[10px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive";
}

export type PlatformCardProps = {
  platform: string;
  displayName: string;
  state: ConnectionState;
  connectorReachable: boolean;
  riskAccepted: boolean;
  paired: boolean;
  adapterVersion: string | null;
  verifiedAt: string | null;
  configError: string | null;
  disabled: boolean;
  lastSuccessAtLabel: string | null;
  latestFailure: {
    errorKindLabel: string;
    errorMessage: string;
    startedAtLabel: string;
  } | null;
};

export function PlatformCard({
  platform,
  displayName,
  state,
  connectorReachable,
  riskAccepted,
  paired,
  adapterVersion,
  verifiedAt,
  configError,
  disabled,
  lastSuccessAtLabel,
  latestFailure,
}: PlatformCardProps) {
  const [loginState, loginAction, loginPending] = useActionState(
    openLoginAction,
    INITIAL_STATE,
  );
  const [syncState, syncAction, syncPending] = useActionState(
    syncPlatformAction,
    INITIAL_STATE,
  );
  const [stateToggle, toggleAction, togglePending] = useActionState(
    setPlatformDisabledAction,
    INITIAL_STATE,
  );

  const loginDisabled =
    disabled || !connectorReachable || !riskAccepted || Boolean(configError) || loginPending;
  const syncDisabled =
    disabled ||
    !connectorReachable ||
    !riskAccepted ||
    !paired ||
    Boolean(configError) ||
    syncPending;
  const toggleDisabled = !connectorReachable || !riskAccepted || togglePending;

  let disabledHint = "";
  if (disabled) {
    disabledHint = "该平台已禁用：已暂停打开登录与手动/定时同步，启用后可恢复。";
  } else if (!connectorReachable) {
    disabledHint = "请先在本机终端运行 npm run connector 启动连接器。";
  } else if (!riskAccepted) {
    disabledHint = "需先在连接器终端确认风险告知后才能打开平台页面或同步。";
  } else if (!paired) {
    disabledHint = "请先生成配对码并完成连接器配对，配对后才能同步。";
  }

  return (
    <section
      data-testid={`platform-card-${platform}`}
      aria-label={`${displayName} 连接状态`}
      className="flex flex-col gap-3 border-t border-border/60 py-5 text-card-foreground first:border-t-0 md:[&:nth-child(2)]:border-t-0 md:[&:nth-child(2)]:pt-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-primary shadow-[0_0_0_4px_var(--color-brand-soft)]"
          />
          <h2 className="text-lg font-bold tracking-tight">{displayName}</h2>
        </div>
        <span
          data-testid={`platform-state-${platform}`}
          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
            disabled
              ? "border-border/70 bg-[var(--color-surface-muted)] text-muted-foreground"
              : stateBadgeClass(state)
          }`}
        >
          {disabled ? "已禁用" : CONNECTION_STATE_LABELS[state]}
        </span>
      </div>

      <dl className="grid gap-2 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">适配器版本</dt>
          <dd data-testid={`adapter-version-${platform}`}>
            {adapterVersion ? `v${adapterVersion}` : "—"}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">最后验证日期</dt>
          <dd data-testid={`verified-at-${platform}`}>
            {adapterVersion
              ? (verifiedAt ?? "未实测核对（需在本机真实页面核对后手工更新）")
              : "—"}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">上次成功同步</dt>
          <dd>{lastSuccessAtLabel ?? "尚无成功同步记录"}</dd>
        </div>
      </dl>

      {configError ? (
        <p
          role="alert"
          data-testid={`config-error-${platform}`}
          className={messageClass(false)}
        >
          适配器配置错误，该平台已停止同步：{configError}
        </p>
      ) : null}

      {latestFailure ? (
        <p
          role="status"
          data-testid={`failure-reason-${platform}`}
          className={messageClass(false)}
        >
          最近失败原因（{latestFailure.startedAtLabel}）：{latestFailure.errorKindLabel} ·{" "}
          {latestFailure.errorMessage}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <form action={loginAction}>
          <input type="hidden" name="platform" value={platform} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={loginDisabled}
          >
            {loginPending ? "打开中…" : "打开登录"}
          </Button>
        </form>
        <form action={syncAction}>
          <input type="hidden" name="platform" value={platform} />
          <Button type="submit" size="sm" disabled={syncDisabled}>
            {syncPending ? "同步中…" : "立即同步"}
          </Button>
        </form>
        <form action={toggleAction} className="ml-auto">
          <input type="hidden" name="platform" value={platform} />
          <input type="hidden" name="disabled" value={disabled ? "false" : "true"} />
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            disabled={toggleDisabled}
            data-testid={`platform-toggle-${platform}`}
          >
            {togglePending ? "处理中…" : disabled ? "启用" : "禁用"}
          </Button>
        </form>
      </div>

      {disabledHint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{disabledHint}</p>
      ) : null}

      {loginState.message ? (
        <p
          role={loginState.ok ? "status" : "alert"}
          data-testid={`open-login-message-${platform}`}
          className={messageClass(loginState.ok)}
        >
          {loginState.message}
        </p>
      ) : null}
      {syncState.message ? (
        <p
          role={syncState.ok ? "status" : "alert"}
          data-testid={`sync-message-${platform}`}
          className={messageClass(syncState.ok)}
        >
          {syncState.message}
        </p>
      ) : null}
      {stateToggle.message ? (
        <p
          role={stateToggle.ok ? "status" : "alert"}
          data-testid={`platform-toggle-message-${platform}`}
          className={messageClass(stateToggle.ok)}
        >
          {stateToggle.message}
        </p>
      ) : null}
    </section>
  );
}
