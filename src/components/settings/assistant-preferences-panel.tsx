"use client";

import { useState, useTransition } from "react";
import { updateAssistantPreferencesAction } from "@/app/actions/settings";
import { Switch } from "@/components/ui/switch";
import type { AssistantPreferences } from "@/lib/settings/types";

const ROWS: Array<{
  key: keyof AssistantPreferences;
  title: string;
  description: string;
}> = [
  {
    key: "showPoints",
    title: "生成前先给要点",
    description: "先列出拟好的标题和结构，确认后再展开全文。",
  },
  {
    key: "attachProject",
    title: "自动关联当前作品",
    description: "对话时默认把当前作品作为上下文，不用每次重复贴正文。",
  },
  {
    key: "confirmPublish",
    title: "发布前始终让我确认",
    description: "任何自动发布或修改排期的操作，都会先暂停等你确认。",
  },
];

export function AssistantPreferencesPanel({ initial }: { initial: AssistantPreferences }) {
  const [prefs, setPrefs] = useState<AssistantPreferences>({ ...initial, confirmPublish: true });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(key: keyof AssistantPreferences, next: boolean) {
    if (key === "confirmPublish") {
      setMessage("发布前始终确认是安全保护，不能关闭；任何发布或排期修改都会先暂停等你确认。");
      return;
    }
    const optimistic = { ...prefs, [key]: next, confirmPublish: true };
    setPrefs(optimistic);
    startTransition(async () => {
      const result = await updateAssistantPreferencesAction({
        showPoints: optimistic.showPoints,
        attachProject: optimistic.attachProject,
      });
      if (result.ok && result.assistant) {
        setPrefs(result.assistant);
        setMessage(result.message);
      } else {
        setPrefs({ ...initial, confirmPublish: true });
        setMessage(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col">
      {ROWS.map((row, index) => (
        <div
          key={row.key}
          className={`flex items-start justify-between gap-4 py-3 ${
            index === 0 ? "pt-0" : "border-t border-border"
          } last:pb-0`}
        >
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold">{row.title}</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
              {row.description}
            </p>
          </div>
          <Switch
            checked={prefs[row.key]}
            onCheckedChange={(next) => toggle(row.key, next)}
            label={row.title}
            disabled={pending}
          />
        </div>
      ))}
      {message ? (
        <p role="status" data-testid="assistant-prefs-message" className="mt-2 text-[12px] text-muted-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}
