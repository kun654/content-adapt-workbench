"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_EXECUTION_MODE,
  parseExecutionMode,
  readStoredExecutionMode,
  subscribeBrowserPreference,
  writeStoredExecutionMode,
} from "@/lib/agent/execution-mode";
import type { ChatPermissionMode } from "@/lib/projects/chat-view";

const MODE_OPTIONS: Array<{ value: ChatPermissionMode; label: string; description: string }> = [
  {
    value: "explore",
    label: "只读",
    description: "只读：助手只能查看内容、数据和建议，不会修改任何东西。",
  },
  {
    value: "ask",
    label: "需审批",
    description: "需审批：助手可以起草和操作，但每次修改前都会先问你。",
  },
  {
    value: "auto",
    label: "自动执行",
    description: "自动执行：助手可以直接生成内容和调整排期，发布前仍需要你确认。",
  },
];

export function ExecutionModeSetting() {
  const mode = useSyncExternalStore(
    subscribeBrowserPreference,
    readStoredExecutionMode,
    () => DEFAULT_EXECUTION_MODE,
  );
  const current = MODE_OPTIONS.find((option) => option.value === mode) ?? MODE_OPTIONS[1];

  return (
    <div className="flex flex-col gap-2.5">
      <div
        data-testid="execution-mode-select"
        role="group"
        aria-label="默认执行模式"
        className="inline-flex w-fit rounded-[4px] border border-border bg-[var(--color-surface-muted)] p-0.5"
      >
        {MODE_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={mode === option.value}
            onClick={() => writeStoredExecutionMode(parseExecutionMode(option.value))}
            className={
              mode === option.value
                ? "h-[30px] rounded-[3px] bg-card px-3 text-[12.5px] font-semibold text-foreground shadow-[0_1px_1px_rgba(0,0,0,0.06)]"
                : "h-[30px] rounded-[3px] px-3 text-[12.5px] text-muted-foreground hover:text-foreground"
            }
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">{current.description}</p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        保存在本机浏览器，仅影响之后创建的新会话/新运行；运行中的会话继续使用创建时的权限模式。外部写入与发布类 MCP 工具始终只创建待确认任务。
      </p>
    </div>
  );
}
