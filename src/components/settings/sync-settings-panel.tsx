"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { updateSyncSettingsAction } from "@/app/actions/settings";
import { computeNextSyncLabel } from "@/lib/settings/sync-label";
import {
  SYNC_MODE_LABELS,
  SYNC_MODES,
  type SyncMode,
  type SyncSettings,
  type SyncScope,
} from "@/lib/settings/types";

const SCOPE_OPTIONS: Array<{ key: keyof SyncScope; label: string }> = [
  { key: "content", label: "作品数据" },
  { key: "followers", label: "粉丝数据" },
  { key: "comments", label: "评论数据" },
];

const chipClass = (active: boolean) =>
  `inline-flex h-[30px] items-center gap-1.5 rounded-[4px] border px-2.5 text-[12px] transition-colors ${
    active
      ? "border-foreground bg-card font-semibold text-foreground"
      : "border-border text-muted-foreground hover:text-foreground"
  }`;

export function SyncSettingsPanel({
  initial,
  lastSyncLabel,
}: {
  initial: SyncSettings;
  lastSyncLabel: string | null;
}) {
  const [sync, setSync] = useState<SyncSettings>(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [newTime, setNewTime] = useState("12:00");
  const [pending, startTransition] = useTransition();

  function persist(next: SyncSettings, successMessage?: string) {
    const previous = sync;
    setSync(next);
    setMessage(null);
    startTransition(async () => {
      const result = await updateSyncSettingsAction(next);
      if (result.ok && result.sync) {
        setSync(result.sync);
        if (successMessage) setMessage(successMessage);
      } else {
        setSync(previous);
        setMessage(result.message);
      }
    });
  }

  function changeMode(mode: SyncMode) {
    persist({ ...sync, mode }, `同步方式已改为「${SYNC_MODE_LABELS[mode]}」`);
  }

  function addTime() {
    const value = newTime.trim();
    if (!value) {
      setMessage("先选择一个时间。");
      return;
    }
    if (sync.times.includes(value)) {
      setMessage("这个时间已经添加过了。");
      return;
    }
    const times = [...sync.times, value].sort();
    persist({ ...sync, times }, `已添加同步时间 ${value}`);
  }

  function removeTime(time: string) {
    if (sync.times.length <= 1) {
      setMessage("至少保留一个同步时间。");
      return;
    }
    const times = sync.times.filter((item) => item !== time);
    persist({ ...sync, times }, `已移除同步时间 ${time}`);
  }

  function changeInterval(raw: string) {
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > 24) {
      setMessage("间隔同步小时数必须是 1 到 24 的整数。");
      return;
    }
    persist({ ...sync, intervalHours: value }, `已改为每 ${value} 小时同步一次`);
  }

  function toggleScope(key: keyof SyncScope) {
    const scope = { ...sync.scope, [key]: !sync.scope[key] };
    if (!scope.content && !scope.followers && !scope.comments) {
      setMessage("同步内容至少选择一项。");
      return;
    }
    const label = SCOPE_OPTIONS.find((option) => option.key === key)?.label ?? "";
    persist(
      { ...sync, scope },
      `${label}${scope[key] ? "已加入同步" : "已从同步中移除"}`,
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-[5px] border border-border bg-card px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="同步方式"
          className="inline-flex rounded-[4px] border border-border bg-[var(--color-surface-muted)] p-0.5"
        >
          {SYNC_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={sync.mode === mode}
              disabled={pending}
              onClick={() => changeMode(mode)}
              className={
                sync.mode === mode
                  ? "h-[30px] rounded-[3px] bg-card px-3 text-[12.5px] font-semibold text-foreground shadow-[0_1px_1px_rgba(0,0,0,0.06)]"
                  : "h-[30px] rounded-[3px] px-3 text-[12.5px] text-muted-foreground hover:text-foreground disabled:opacity-60"
              }
            >
              {SYNC_MODE_LABELS[mode]}
            </button>
          ))}
        </div>
        <span className="ml-auto text-[12px] text-muted-foreground">时区：Asia/Shanghai</span>
      </div>

      {sync.mode === "daily" ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {sync.times.map((time) => (
                <span
                  key={time}
                  data-testid={`sync-time-chip-${time}`}
                  className="inline-flex h-[30px] items-center gap-1 rounded-[4px] border border-border bg-[var(--color-surface-muted)] pr-1.5 pl-2.5 text-[12.5px] font-semibold tabular-nums"
                >
                  {time}
                  <button
                    type="button"
                    aria-label={`移除 ${time}`}
                    disabled={pending}
                    onClick={() => removeTime(time)}
                    className="grid size-[18px] place-items-center rounded-full text-muted-foreground hover:bg-[var(--color-fill-2)] hover:text-foreground"
                  >
                    <X className="size-2.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                aria-label="新增同步时间"
                value={newTime}
                onChange={(event) => setNewTime(event.target.value)}
                className="h-[30px] w-[106px] rounded-[4px] border border-border bg-card px-1.5 text-[12px] outline-none focus-visible:border-foreground"
              />
              <button
                type="button"
                disabled={pending}
                onClick={addTime}
                className="h-[30px] rounded-[4px] border border-border px-2.5 text-[12px] font-medium hover:bg-[var(--color-fill-2)] disabled:opacity-60"
              >
                添加时间
              </button>
            </div>
          </div>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            每天到点自动拉取所选平台的数据；可以添加多个时间。连接器按这里的设置执行定时同步。
          </p>
        </div>
      ) : null}

      {sync.mode === "interval" ? (
        <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
          <span>每</span>
          <input
            type="number"
            aria-label="同步间隔小时数"
            min={1}
            max={24}
            value={sync.intervalHours}
            disabled={pending}
            onChange={(event) => changeInterval(event.target.value)}
            className="h-8 w-[72px] rounded-[4px] border border-border bg-card px-2 text-[13px] outline-none focus-visible:border-foreground"
          />
          <span>小时同步一次</span>
        </div>
      ) : null}

      {sync.mode === "manual" ? (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          不自动同步，只有点击平台右侧的「立即同步」按钮时才会更新数据。
        </p>
      ) : null}

      <div className="border-t border-border pt-3">
        <p className="mb-2 text-[12px] font-semibold text-muted-foreground">同步内容</p>
        <div className="flex flex-wrap gap-2">
          {SCOPE_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={sync.scope[option.key]}
              disabled={pending}
              onClick={() => toggleScope(option.key)}
              className={chipClass(sync.scope[option.key])}
            >
              <span
                aria-hidden="true"
                className={`grid size-[13px] place-items-center rounded-[2px] border text-[10px] leading-none ${
                  sync.scope[option.key]
                    ? "border-foreground bg-foreground text-card"
                    : "border-border text-transparent"
                }`}
              >
                ✓
              </span>
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-3 text-[12px] text-muted-foreground">
        <span>
          下一次同步：
          <b data-testid="sync-next-label" className="text-foreground">
            {computeNextSyncLabel(sync)}
          </b>
        </span>
        <span>
          最近同步：
          <b className="text-foreground">{lastSyncLabel ?? "尚无同步记录"}</b>
        </span>
      </div>

      {message ? (
        <p role="status" data-testid="sync-settings-message" className="text-[12px] text-muted-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}
