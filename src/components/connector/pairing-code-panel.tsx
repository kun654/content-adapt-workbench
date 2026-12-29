"use client";

import { useActionState } from "react";
import {
  generatePairingCodeAction,
  type ConnectorActionState,
} from "@/app/actions/connector";
import { CopyButton } from "@/components/publish/copy-button";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/shared/format";

const INITIAL_STATE: ConnectorActionState = {};

export function PairingCodePanel() {
  const [state, formAction, pending] = useActionState(
    generatePairingCodeAction,
    INITIAL_STATE,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <form action={formAction}>
          <Button type="submit" disabled={pending}>
            {pending ? "生成中…" : "生成配对码"}
          </Button>
        </form>
        <p className="text-sm text-muted-foreground">
          配对码 10 分钟内有效，只能使用一次；工作台只保存配对码与令牌的哈希。
        </p>
      </div>

      {state.pairingCode ? (
        <div className="motion-fade-in flex flex-col gap-3 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/60 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">一次性配对码</span>
            <code
              data-testid="pairing-code"
              className="rounded-[10px] border border-border/70 bg-card px-3 py-1.5 font-mono text-lg font-semibold tracking-[0.18em]"
            >
              {state.pairingCode}
            </code>
          </div>
          {state.expiresAt ? (
            <p className="text-sm text-muted-foreground">
              过期时间：{formatDateTime(new Date(state.expiresAt))}（Asia/Shanghai）
            </p>
          ) : null}
          <p className="text-sm leading-relaxed">
            在已确认风险告知的本机终端执行：
            <code className="ml-1 rounded-[10px] bg-card px-2 py-1 font-mono text-xs break-all">
              npm run connector -- --pair {state.pairingCode}
            </code>
          </p>
          <div>
            <CopyButton
              label="复制配对命令"
              text={`npm run connector -- --pair ${state.pairingCode}`}
            />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            如连接器已在运行但尚未配对，请先停止连接器再执行以上命令；也可以在终端交互启动连接器时直接输入此配对码。
          </p>
        </div>
      ) : null}

      {state.message ? (
        <p
          role={state.ok ? "status" : "alert"}
          data-testid="pairing-message"
          className={
            state.ok
              ? "rounded-[10px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-sm text-[var(--color-success)]"
              : "rounded-[10px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-destructive"
          }
        >
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
