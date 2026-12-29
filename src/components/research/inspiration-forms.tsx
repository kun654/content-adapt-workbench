"use client";

import { useActionState, useId } from "react";
import {
  createInspirationAction,
  parsePublicWorkAction,
  type ResearchFormActionState,
} from "@/app/actions/research";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PLATFORMS } from "@/lib/content/platforms";
import { INSPIRATION_KIND_LABELS } from "@/lib/research/labels";
import { SELECT_CLASS, TrackSelect, type TrackOption } from "./form-controls";

export function ParsePublicWorkForm({ tracks }: { tracks: TrackOption[] }) {
  const [state, action, pending] = useActionState<ResearchFormActionState | undefined, FormData>(
    parsePublicWorkAction,
    undefined,
  );
  const idPrefix = useId();

  return (
    <form
      data-testid="parse-public-work-form"
      action={action}
      noValidate
      className="flex flex-col gap-3"
    >
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-url`}>公开作品链接（http/https）</Label>
        <Input
          id={`${idPrefix}-url`}
          name="url"
          placeholder="https://example.com/post/123"
          maxLength={2048}
        />
        <p className="text-xs leading-relaxed text-muted-foreground">
          只读取公开 HTML 页面的标题、摘要、作者、发布时间、封面等元数据；不支持解析本机/内网地址、需要登录或纯动态渲染的页面。
        </p>
      </div>
      <TrackSelect
        id={`${idPrefix}-track`}
        tracks={tracks}
        label="关联赛道（可选）"
        emptyLabel="不关联赛道"
      />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "解析中…" : "解析并收藏"}
        </Button>
      </div>
    </form>
  );
}

export function ManualInspirationForm({ tracks }: { tracks: TrackOption[] }) {
  const [state, action, pending] = useActionState<ResearchFormActionState | undefined, FormData>(
    createInspirationAction,
    undefined,
  );
  const idPrefix = useId();

  return (
    <form
      data-testid="manual-inspiration-form"
      action={action}
      noValidate
      className="flex flex-col gap-3"
    >
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-title`}>标题</Label>
        <Input id={`${idPrefix}-title`} name="title" placeholder="例如：30 岁转行的 3 个误区" maxLength={200} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-kind`}>类型</Label>
          <select id={`${idPrefix}-kind`} name="kind" defaultValue="topic" className={SELECT_CLASS}>
            {Object.entries(INSPIRATION_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-platform`}>平台（可选）</Label>
          <select id={`${idPrefix}-platform`} name="platform" defaultValue="" className={SELECT_CLASS}>
            <option value="">不指定平台</option>
            {PLATFORMS.map((platform) => (
              <option key={platform.id} value={platform.id}>
                {platform.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <TrackSelect
        id={`${idPrefix}-track`}
        tracks={tracks}
        label="关联赛道（可选）"
        emptyLabel="不关联赛道"
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-summary`}>摘要（可选）</Label>
        <Textarea
          id={`${idPrefix}-summary`}
          name="summary"
          rows={2}
          maxLength={1000}
          placeholder="这个参考为什么值得收藏？"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-sourceUrl`}>来源链接（可选）</Label>
        <Input
          id={`${idPrefix}-sourceUrl`}
          name="sourceUrl"
          placeholder="https://..."
          maxLength={2048}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-tags`}>标签（可选，逗号分隔）</Label>
        <Input id={`${idPrefix}-tags`} name="tags" placeholder="例如：转行, 面试" maxLength={200} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-notes`}>备注（可选）</Label>
        <Textarea
          id={`${idPrefix}-notes`}
          name="notes"
          rows={2}
          maxLength={2000}
          placeholder="记录可借鉴的钩子、结构与下一步"
        />
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "添加到灵感池"}
        </Button>
      </div>
    </form>
  );
}
