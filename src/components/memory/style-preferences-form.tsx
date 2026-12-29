"use client";

import { useActionState, useId, useState } from "react";
import {
  saveStylePreferencesAction,
  type StylePreferencesActionState,
} from "@/app/actions/memory";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  MEMORY_EMOJI_USAGES,
  MEMORY_LENGTH_PREFERENCES,
  type MemoryEmojiUsage,
  type MemoryLengthPreference,
  type StylePreferences,
} from "@/lib/memory/types";

const selectClassName =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20";

const LENGTH_LABELS: Record<MemoryLengthPreference, string> = {
  short: "短",
  medium: "中",
  long: "长",
};

const EMOJI_LABELS: Record<MemoryEmojiUsage, string> = {
  avoid: "不使用",
  sparing: "克制使用",
  free: "自由使用",
};

export function StylePreferencesForm({
  preferences,
}: {
  preferences: StylePreferences;
}) {
  const [state, action, pending] = useActionState<
    StylePreferencesActionState | undefined,
    FormData
  >(saveStylePreferencesAction, undefined);
  const idPrefix = useId();
  const [tone, setTone] = useState(preferences.tone);
  const [lengthPreference, setLengthPreference] = useState<MemoryLengthPreference>(
    preferences.lengthPreference,
  );
  const [emojiUsage, setEmojiUsage] = useState<MemoryEmojiUsage>(
    preferences.emojiUsage,
  );
  const [tagCount, setTagCount] = useState(
    preferences.tagCount === null ? "" : String(preferences.tagCount),
  );
  const [commonPhrases, setCommonPhrases] = useState(
    preferences.commonPhrases.join("\n"),
  );
  const [bannedWords, setBannedWords] = useState(preferences.bannedWords.join("\n"));
  const [learnFromEdits, setLearnFromEdits] = useState(preferences.learnFromEdits);
  const [autoMemoryEnabled, setAutoMemoryEnabled] = useState(
    preferences.autoMemoryEnabled,
  );

  const revision = state?.current?.revision ?? preferences.revision;
  const serverLatest = state?.conflict ? state.current : undefined;

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="expectedRevision" value={revision} />
      <div className="flex flex-wrap items-center gap-2">
        <span
          data-testid="preferences-revision"
          className="rounded-full border border-border/70 bg-[var(--color-surface-muted)]/70 px-2.5 py-1 text-xs font-medium text-muted-foreground"
        >
          当前 revision：{revision}
        </span>
        {state?.message ? (
          <span
            data-testid="preferences-message"
            className={`text-sm ${state.ok ? "text-[var(--color-success)]" : "text-destructive"}`}
          >
            {state.message}
          </span>
        ) : null}
      </div>

      {state?.conflict && serverLatest ? (
        <Alert variant="destructive" data-testid="preferences-conflict">
          <AlertDescription className="flex flex-col gap-1">
            <strong>已被更新</strong>
            <span>服务端最新版本（revision {serverLatest.revision}）：</span>
            <span>
              语气：{serverLatest.tone || "未指定"}；篇幅：
              {LENGTH_LABELS[serverLatest.lengthPreference]}；emoji：
              {EMOJI_LABELS[serverLatest.emojiUsage]}；标签数量：
              {serverLatest.tagCount ?? "未指定"}
            </span>
            <span>你的当前输入仍保留在表单中，确认后会以最新 revision 重新提交。</span>
          </AlertDescription>
        </Alert>
      ) : state?.message && !state.ok ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-tone`}>语气</Label>
          <Input
            id={`${idPrefix}-tone`}
            name="tone"
            value={tone}
            onChange={(event) => setTone(event.target.value)}
            placeholder="例如：克制、真诚、口语化"
            maxLength={200}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-length`}>篇幅</Label>
          <select
            id={`${idPrefix}-length`}
            name="lengthPreference"
            value={lengthPreference}
            onChange={(event) =>
              setLengthPreference(event.target.value as MemoryLengthPreference)
            }
            className={selectClassName}
          >
            {MEMORY_LENGTH_PREFERENCES.map((value) => (
              <option key={value} value={value}>
                {LENGTH_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-emoji`}>emoji 使用</Label>
          <select
            id={`${idPrefix}-emoji`}
            name="emojiUsage"
            value={emojiUsage}
            onChange={(event) => setEmojiUsage(event.target.value as MemoryEmojiUsage)}
            className={selectClassName}
          >
            {MEMORY_EMOJI_USAGES.map((value) => (
              <option key={value} value={value}>
                {EMOJI_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-tag-count`}>标签数量（留空表示不限制）</Label>
          <Input
            id={`${idPrefix}-tag-count`}
            name="tagCount"
            type="number"
            min={0}
            max={20}
            value={tagCount}
            onChange={(event) => setTagCount(event.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-phrases`}>常用表达（每行一条）</Label>
          <Textarea
            id={`${idPrefix}-phrases`}
            name="commonPhrases"
            value={commonPhrases}
            onChange={(event) => setCommonPhrases(event.target.value)}
            rows={4}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-banned`}>禁用词（每行一条）</Label>
          <Textarea
            id={`${idPrefix}-banned`}
            name="bannedWords"
            value={bannedWords}
            onChange={(event) => setBannedWords(event.target.value)}
            rows={4}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/45 p-3.5 text-sm">
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            name="learnFromEdits"
            checked={learnFromEdits}
            onChange={(event) => setLearnFromEdits(event.target.checked)}
            className="mt-0.5 size-4"
          />
          <span>
            从编辑学习
            <span className="block text-xs text-muted-foreground">
              开启后，保存平台版本时按字段变化生成较低置信度的编辑学习记忆；默认关闭。
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            name="autoMemoryEnabled"
            checked={autoMemoryEnabled}
            onChange={(event) => setAutoMemoryEnabled(event.target.checked)}
            className="mt-0.5 size-4"
          />
          <span>
            自动记忆
            <span className="block text-xs text-muted-foreground">
              开启后，Agent 运行正常完成时自动抽取最多 3 条候选记忆；模型未配置时不调用。
            </span>
          </span>
        </label>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存风格偏好"}
        </Button>
        <span className="text-xs text-muted-foreground">
          保存后 revision 递增；编辑学习与自动抽取不会修改这里的偏好。
        </span>
      </div>
    </form>
  );
}
