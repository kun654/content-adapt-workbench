"use client";

import { useActionState } from "react";
import {
  openLoginAction,
  setPlatformDisabledAction,
  syncPlatformAction,
  type ConnectorActionState,
} from "@/app/actions/connector";
import { PlatformIcon } from "@/components/publish/platform-icon";
import { Button } from "@/components/ui/button";
import {
  CONNECTION_STATE_LABELS,
  type ConnectionState,
} from "@/lib/connector/types";

const INITIAL_STATE: ConnectorActionState = {};

function stateBadgeClass(state: ConnectionState, disabled: boolean): string {
  if (disabled) {
    return "border-border bg-[var(--color-surface-muted)] text-muted-foreground";
  }
  if (state === "connected") {
    return "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  if (state === "login_required") {
    return "border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "border-border bg-[var(--color-surface-muted)] text-muted-foreground";
}

function messageClass(ok: boolean | undefined): string {
  if (ok) {
    return "rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-sm text-[var(--color-success)]";
  }
  return "rounded-[4px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive";
}

export type PlatformTableRow = {
  platform: string;
  displayName: string;
  state: ConnectionState;
  disabled: boolean;
  lastSuccessAtLabel: string | null;
  latestFailure: {
    errorKindLabel: string;
    errorMessage: string;
    startedAtLabel: string;
  } | null;
  configError: string | null;
  connectorReachable: boolean;
  riskAccepted: boolean;
  paired: boolean;
};

function PlatformRow({ row }: { row: PlatformTableRow }) {
  const [loginState, loginAction, loginPending] = useActionState(
    openLoginAction,
    INITIAL_STATE,
  );
  const [syncState, syncAction, syncPending] = useActionState(
    syncPlatformAction,
    INITIAL_STATE,
  );
  const [toggleState, toggleAction, togglePending] = useActionState(
    setPlatformDisabledAction,
    INITIAL_STATE,
  );

  const loginDisabled =
    row.disabled ||
    !row.connectorReachable ||
    !row.riskAccepted ||
    Boolean(row.configError) ||
    loginPending;
  const syncDisabled =
    row.disabled ||
    !row.connectorReachable ||
    !row.riskAccepted ||
    !row.paired ||
    Boolean(row.configError) ||
    syncPending;
  const toggleDisabled = !row.connectorReachable || !row.riskAccepted || togglePending;

  return (
    <div
      data-testid={`platform-card-${row.platform}`}
      className="flex flex-col gap-2.5 border-t border-border py-3.5 text-sm first:border-t-0 first:pt-0 last:pb-0"
    >
      <div className="flex flex-wrap items-center gap-3">
        <PlatformIcon platform={row.platform} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{row.displayName}</span>
            <span
              data-testid={`platform-state-${row.platform}`}
              className={`inline-flex items-center whitespace-nowrap rounded-[3px] border px-2 py-0.5 text-[11px] font-medium ${stateBadgeClass(row.state, row.disabled)}`}
            >
              {row.disabled ? "已禁用" : CONNECTION_STATE_LABELS[row.state]}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            上次成功同步：
            <span className="text-foreground">
              {row.lastSuccessAtLabel ?? "尚无成功同步记录"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <form action={syncAction}>
            <input type="hidden" name="platform" value={row.platform} />
            <Button type="submit" variant="outline" size="sm" disabled={syncDisabled}>
              {syncPending ? "同步中…" : "立即同步"}
            </Button>
          </form>
          <form action={loginAction}>
            <input type="hidden" name="platform" value={row.platform} />
            <Button type="submit" variant="outline" size="sm" disabled={loginDisabled}>
              {loginPending ? "打开中…" : "打开登录"}
            </Button>
          </form>
          <form action={toggleAction}>
            <input type="hidden" name="platform" value={row.platform} />
            <input type="hidden" name="disabled" value={row.disabled ? "false" : "true"} />
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              disabled={toggleDisabled}
              data-testid={`platform-toggle-${row.platform}`}
              aria-pressed={!row.disabled}
            >
              {togglePending ? "处理中…" : row.disabled ? "启用" : "禁用"}
            </Button>
          </form>
        </div>
      </div>

      {row.latestFailure ? (
        <p
          data-testid={`failure-reason-${row.platform}`}
          className="text-xs leading-relaxed text-destructive"
        >
          最近失败（{row.latestFailure.startedAtLabel}）：{row.latestFailure.errorKindLabel} ·{" "}
          {row.latestFailure.errorMessage}
        </p>
      ) : null}
      {row.configError ? (
        <p
          data-testid={`config-error-${row.platform}`}
          className="text-xs leading-relaxed text-destructive"
        >
          配置异常：{row.configError}
        </p>
      ) : null}
      {row.disabled ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          已暂停登录与同步，启用后可恢复。
        </p>
      ) : null}
      {[loginState, syncState, toggleState].map((state, index) =>
        state.message ? (
          <p
            key={index}
            role={state.ok ? "status" : "alert"}
            className={messageClass(state.ok)}
          >
            {state.message}
          </p>
        ) : null,
      )}
    </div>
  );
}

export function PlatformTable({ rows }: { rows: PlatformTableRow[] }) {
  return (
    <div className="flex flex-col">
      {rows.map((row) => (
        <PlatformRow key={row.platform} row={row} />
      ))}
    </div>
  );
}
