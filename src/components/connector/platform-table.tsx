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

function stateBadgeClass(state: ConnectionState, disabled: boolean): string {
  if (disabled) {
    return "border-border/70 bg-[var(--color-surface-muted)] text-muted-foreground";
  }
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
    <tr data-testid={`platform-card-${row.platform}`} className="border-t border-border/60 align-top text-sm">
      <th scope="row" className="py-4 pr-4 text-left font-semibold">
        {row.displayName}
      </th>
      <td className="py-4 pr-4">
        <span
          data-testid={`platform-state-${row.platform}`}
          className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${stateBadgeClass(row.state, row.disabled)}`}
        >
          {row.disabled ? "已禁用" : CONNECTION_STATE_LABELS[row.state]}
        </span>
      </td>
      <td className="py-4 pr-4 text-xs leading-relaxed text-muted-foreground">
        <span className="block text-foreground">
          {row.lastSuccessAtLabel ?? "尚无成功同步记录"}
        </span>
        {row.latestFailure ? (
          <span data-testid={`failure-reason-${row.platform}`} className="mt-1 block text-destructive">
            最近失败（{row.latestFailure.startedAtLabel}）：{row.latestFailure.errorKindLabel} ·{" "}
            {row.latestFailure.errorMessage}
          </span>
        ) : null}
        {row.configError ? (
          <span data-testid={`config-error-${row.platform}`} className="mt-1 block text-destructive">
            配置异常：{row.configError}
          </span>
        ) : null}
      </td>
      <td className="py-4">
        <div className="flex flex-wrap items-center gap-2">
          <form action={loginAction}>
            <input type="hidden" name="platform" value={row.platform} />
            <Button type="submit" variant="outline" size="sm" disabled={loginDisabled}>
              {loginPending ? "打开中…" : "打开登录"}
            </Button>
          </form>
          <form action={syncAction}>
            <input type="hidden" name="platform" value={row.platform} />
            <Button type="submit" variant="outline" size="sm" disabled={syncDisabled}>
              {syncPending ? "同步中…" : "立即同步"}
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
            >
              {togglePending ? "处理中…" : row.disabled ? "启用" : "禁用"}
            </Button>
          </form>
        </div>
        {row.disabled ? (
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted-foreground">
            已暂停登录与同步，启用后可恢复。
          </p>
        ) : null}
        {[loginState, syncState, toggleState].map((state, index) =>
          state.message ? (
            <p
              key={index}
              role={state.ok ? "status" : "alert"}
              className={`mt-2 ${messageClass(state.ok)}`}
            >
              {state.message}
            </p>
          ) : null,
        )}
      </td>
    </tr>
  );
}

export function PlatformTable({ rows }: { rows: PlatformTableRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <thead>
          <tr className="text-xs font-medium text-muted-foreground">
            <th scope="col" className="pb-3 pr-4">平台</th>
            <th scope="col" className="pb-3 pr-4">状态</th>
            <th scope="col" className="pb-3 pr-4">上次同步</th>
            <th scope="col" className="pb-3">操作</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <PlatformRow key={row.platform} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
