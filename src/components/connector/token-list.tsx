"use client";

import { useActionState } from "react";
import {
  revokeTokenAction,
  type ConnectorActionState,
} from "@/app/actions/connector";
import { Button } from "@/components/ui/button";

const INITIAL_STATE: ConnectorActionState = {};

export type TokenRowView = {
  id: string;
  fingerprint: string;
  createdAtLabel: string;
  lastUsedAtLabel: string | null;
  revoked: boolean;
  revokedAtLabel: string | null;
};

function TokenRow({ token }: { token: TokenRowView }) {
  const [state, formAction, pending] = useActionState(
    revokeTokenAction,
    INITIAL_STATE,
  );

  return (
    <li
      data-testid={`token-row-${token.id}`}
      className="flex flex-col gap-2 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code className="font-mono text-sm font-semibold">{token.fingerprint}</code>
        <span
          data-testid={`token-status-${token.id}`}
          className={
            token.revoked
              ? "inline-flex items-center rounded-full border border-border/70 bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground"
              : "inline-flex items-center rounded-full border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-success)]"
          }
        >
          {token.revoked ? "已撤销" : "有效"}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        创建时间：{token.createdAtLabel} · 最后使用：
        {token.lastUsedAtLabel ?? "从未使用"}
        {token.revokedAtLabel ? ` · 撤销时间：${token.revokedAtLabel}` : ""}
      </p>
      {!token.revoked ? (
        <div className="flex flex-wrap items-center gap-2">
          <form action={formAction}>
            <input type="hidden" name="id" value={token.id} />
            <Button type="submit" variant="outline" size="sm" disabled={pending}>
              {pending ? "撤销中…" : "撤销令牌"}
            </Button>
          </form>
        </div>
      ) : null}
      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={
            state.ok
              ? "text-xs text-[var(--color-success)]"
              : "text-xs text-destructive"
          }
        >
          {state.message}
        </p>
      ) : null}
    </li>
  );
}

export function TokenList({ tokens }: { tokens: TokenRowView[] }) {
  if (tokens.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        暂无访问令牌。生成配对码并让连接器完成配对后，这里会出现令牌指纹。
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {tokens.map((token) => (
        <TokenRow key={token.id} token={token} />
      ))}
    </ul>
  );
}
