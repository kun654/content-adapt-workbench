"use client";

import { useActionState } from "react";
import {
  testModelConnectionAction,
  type ModelTestActionState,
} from "@/app/actions/model";
import { Button } from "@/components/ui/button";

const INITIAL_STATE: ModelTestActionState | null = null;

export function ModelConnectionTest() {
  const [state, formAction, pending] = useActionState(
    testModelConnectionAction,
    INITIAL_STATE,
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <form action={formAction}>
          <Button type="submit" disabled={pending} data-testid="model-test-button">
            {pending ? "测试中…" : "测试连接"}
          </Button>
        </form>
        <p className="text-sm text-muted-foreground">
          服务端会读取当前环境变量并发送一条极短提示，最多等待 15
          秒；API Key 与请求头不会发送到浏览器。
        </p>
      </div>

      {state ? (
        <p
          role={state.ok ? "status" : "alert"}
          data-testid="model-test-result"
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
