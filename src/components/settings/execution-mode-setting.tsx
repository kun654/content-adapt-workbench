"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_EXECUTION_MODE,
  parseExecutionMode,
  readStoredExecutionMode,
  subscribeBrowserPreference,
  writeStoredExecutionMode,
} from "@/lib/agent/execution-mode";
import { PERMISSION_MODE_OPTIONS } from "@/lib/projects/chat-view";

export function ExecutionModeSetting() {
  const mode = useSyncExternalStore(
    subscribeBrowserPreference,
    readStoredExecutionMode,
    () => DEFAULT_EXECUTION_MODE,
  );

  return (
    <div className="flex flex-col gap-2">
      <label className="flex max-w-xl flex-col gap-1.5 text-sm">
        <span className="font-medium">默认执行模式</span>
        <select
          aria-label="默认执行模式"
          data-testid="execution-mode-select"
          value={mode}
          onChange={(event) => {
            writeStoredExecutionMode(parseExecutionMode(event.target.value));
          }}
          className="h-10 w-full rounded-[12px] border border-input bg-card/75 px-3 text-sm text-foreground outline-none focus-visible:border-ring"
        >
          {PERMISSION_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
        保存在本机浏览器，仅影响之后创建的新会话/新运行；运行中的会话继续使用创建时的权限模式。Explore 只读、Ask 写操作需审批、Auto 写操作自动执行；外部写入与发布类 MCP 工具始终只创建待确认任务。
      </p>
    </div>
  );
}
