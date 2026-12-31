"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import {
  createSkillAction,
  updateSkillAction,
  type SkillFormActionState,
} from "@/app/actions/skills";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SCENARIO_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "chat", label: "对话" },
  { value: "adapt", label: "生成各平台内容" },
  { value: "check", label: "发布前检查" },
  { value: "report", label: "周报" },
];

const PLATFORM_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "xiaohongshu", label: "小红书" },
  { value: "wechat", label: "公众号" },
  { value: "douyin", label: "抖音" },
  { value: "shipinhao", label: "视频号" },
];

export type EditableSkill = {
  id: string;
  slug: string;
  name: string;
  description: string;
  body: string;
  appliesTo: string[];
  tools: string[] | null;
  triggerText: string;
  enabled: boolean;
  version: number;
};

export type SkillInitialValues = {
  name?: string;
  description?: string;
  appliesTo?: string[];
  triggerText?: string;
  body?: string;
  tools?: string[] | null;
  enabled?: boolean;
};

function useSuccessMessage(
  state: SkillFormActionState | undefined,
  onSuccess: ((message: string) => void) | undefined,
) {
  const lastMessage = useRef<string | null>(null);
  useEffect(() => {
    if (!state?.ok || !state.message) return;
    if (lastMessage.current === state.message) return;
    lastMessage.current = state.message;
    onSuccess?.(state.message);
  }, [state, onSuccess]);
}

function AppliesToFieldset({
  idPrefix,
  selected,
}: {
  idPrefix: string;
  selected: string[];
}) {
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">触发场景（至少选择一个）</legend>
        <div className="flex flex-wrap gap-2">
          {SCENARIO_OPTIONS.map((option) => (
            <label
              key={option.value}
              htmlFor={`${idPrefix}-applies-${option.value}`}
              className="inline-flex items-center gap-2 rounded-[4px] border border-border bg-card px-3 py-1.5 text-[12.5px]"
            >
              <input
                id={`${idPrefix}-applies-${option.value}`}
                type="checkbox"
                name="appliesTo"
                value={option.value}
                defaultChecked={selected.includes(option.value)}
                className="size-3.5 accent-[var(--color-brand-ink)]"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">适用平台（不选表示通用）</legend>
        <div className="flex flex-wrap gap-2">
          {PLATFORM_OPTIONS.map((option) => (
            <label
              key={option.value}
              htmlFor={`${idPrefix}-applies-${option.value}`}
              className="inline-flex items-center gap-2 rounded-[4px] border border-border bg-card px-3 py-1.5 text-[12.5px]"
            >
              <input
                id={`${idPrefix}-applies-${option.value}`}
                type="checkbox"
                name="appliesTo"
                value={option.value}
                defaultChecked={selected.includes(option.value)}
                className="size-3.5 accent-[var(--color-brand-ink)]"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs leading-relaxed text-muted-foreground">
        场景决定在哪种任务中使用；选择平台后，只在项目已有该平台内容或输入提到该平台时生效。技能只是提示词参考，不能授予工具权限或改变风险级别。
      </p>
    </div>
  );
}

export function SkillCreateForm({
  idPrefix: externalPrefix,
  initial,
  onSuccess,
}: {
  idPrefix?: string;
  initial?: SkillInitialValues;
  onSuccess?: (message: string) => void;
}) {
  const [state, action, pending] = useActionState<SkillFormActionState | undefined, FormData>(
    createSkillAction,
    undefined,
  );
  const generatedId = useId();
  const idPrefix = externalPrefix ?? generatedId;
  useSuccessMessage(state, onSuccess);

  return (
    <form data-testid="skill-create-form" action={action} noValidate className="flex flex-col gap-4">
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-name`}>技能名称</Label>
          <Input
            id={`${idPrefix}-name`}
            name="name"
            defaultValue={initial?.name ?? ""}
            placeholder="例如：我的小红书风格"
            maxLength={80}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-slug`}>唯一标识（slug，用于内部识别，可选）</Label>
          <Input
            id={`${idPrefix}-slug`}
            name="slug"
            placeholder="小写字母、数字、连字符，留空自动生成"
            maxLength={64}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-description`}>描述</Label>
        <Input
          id={`${idPrefix}-description`}
          name="description"
          defaultValue={initial?.description ?? ""}
          placeholder="简要说明这个技能做什么"
          maxLength={300}
        />
      </div>
      <AppliesToFieldset idPrefix={idPrefix} selected={initial?.appliesTo ?? ["chat"]} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-trigger`}>触发条件（可选）</Label>
        <Input
          id={`${idPrefix}-trigger`}
          name="triggerText"
          defaultValue={initial?.triggerText ?? ""}
          maxLength={120}
          placeholder="例如：用户提到小红书或需要改写时"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-body`}>技能正文（Markdown 提示词）</Label>
        <Textarea
          id={`${idPrefix}-body`}
          name="body"
          rows={6}
          maxLength={8000}
          defaultValue={initial?.body ?? ""}
          placeholder="写下希望 Agent 遵循的写作与运营要点"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-tools`}>工具提示（可选，每行或逗号分隔）</Label>
        <Input
          id={`${idPrefix}-tools`}
          name="tools"
          defaultValue={initial?.tools?.join(", ") ?? ""}
          placeholder="例如：generate_platform_variants, update_variant"
        />
        <p className="text-xs text-muted-foreground">
          仅作参考提示，不参与工具授权或风险判断。
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          value="true"
          defaultChecked={initial?.enabled ?? true}
          className="size-4 accent-[var(--color-brand-ink)]"
        />
        启用这个技能
      </label>
      <input type="hidden" name="enabled" value="false" />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存技能"}
        </Button>
      </div>
    </form>
  );
}

export function SkillEditForm({
  skill,
  onSuccess,
}: {
  skill: EditableSkill;
  onSuccess?: (message: string) => void;
}) {
  const [state, action, pending] = useActionState<SkillFormActionState | undefined, FormData>(
    updateSkillAction,
    undefined,
  );
  const idPrefix = useId();
  useSuccessMessage(state, onSuccess);

  return (
    <form data-testid="skill-edit-form" action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="skillId" value={skill.id} />
      <input type="hidden" name="expectedVersion" value={skill.version} />
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-name`}>技能名称</Label>
          <Input id={`${idPrefix}-name`} name="name" defaultValue={skill.name} maxLength={80} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-slug`}>唯一标识（slug）</Label>
          <Input id={`${idPrefix}-slug`} value={skill.slug} readOnly disabled />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-description`}>描述</Label>
        <Input
          id={`${idPrefix}-description`}
          name="description"
          defaultValue={skill.description}
          maxLength={300}
        />
      </div>
      <AppliesToFieldset idPrefix={idPrefix} selected={skill.appliesTo} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-trigger`}>触发条件（可选）</Label>
        <Input
          id={`${idPrefix}-trigger`}
          name="triggerText"
          defaultValue={skill.triggerText}
          maxLength={120}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-body`}>技能正文（Markdown 提示词）</Label>
        <Textarea
          id={`${idPrefix}-body`}
          name="body"
          rows={6}
          maxLength={8000}
          defaultValue={skill.body}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-tools`}>工具提示（可选，每行或逗号分隔）</Label>
        <Input
          id={`${idPrefix}-tools`}
          name="tools"
          defaultValue={skill.tools?.join(", ") ?? ""}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          value="true"
          defaultChecked={skill.enabled}
          className="size-4 accent-[var(--color-brand-ink)]"
        />
        启用这个技能
      </label>
      <input type="hidden" name="enabled" value="false" />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "保存修改"}
        </Button>
      </div>
    </form>
  );
}
