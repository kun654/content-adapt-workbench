"use client";

import { useActionState, useId, useState } from "react";
import {
  createManualMemoryAction,
  updateManualMemoryAction,
  type MemoryFormActionState,
} from "@/app/actions/memory";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMemoryKindLabel, memoryScopeLabel } from "@/lib/memory/labels";
import {
  MEMORY_KINDS,
  MEMORY_SCOPES,
  type MemoryEntry,
  type MemoryKind,
  type MemoryScope,
} from "@/lib/memory/types";
import { formatDateTime } from "@/lib/shared/format";
import { toDateTimeLocalValue } from "@/lib/shared/time";

const selectClassName =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20";

export function MemoryCreateForm({
  projects,
  idempotencyKey,
}: {
  projects: Array<{ id: string; title: string }>;
  idempotencyKey: string;
}) {
  const [state, action, pending] = useActionState<
    MemoryFormActionState | undefined,
    FormData
  >(createManualMemoryAction, undefined);
  const idPrefix = useId();
  const [scope, setScope] = useState<MemoryScope>("global");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [kind, setKind] = useState<MemoryKind>("fact");
  const [content, setContent] = useState("");
  const [confidence, setConfidence] = useState("0.5");
  const [importance, setImportance] = useState("3");
  const [expiresAt, setExpiresAt] = useState("");

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-scope`}>作用域</Label>
          <select
            id={`${idPrefix}-scope`}
            name="scope"
            value={scope}
            onChange={(event) => setScope(event.target.value as MemoryScope)}
            className={selectClassName}
          >
            {MEMORY_SCOPES.map((value) => (
              <option key={value} value={value}>
                {memoryScopeLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-project`}>项目（项目级记忆必填）</Label>
          <select
            id={`${idPrefix}-project`}
            name="projectId"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            disabled={scope !== "project"}
            className={selectClassName}
          >
            <option value="">请选择项目</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-kind`}>类型</Label>
          <select
            id={`${idPrefix}-kind`}
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as MemoryKind)}
            className={selectClassName}
          >
            {MEMORY_KINDS.map((value) => (
              <option key={value} value={value}>
                {formatMemoryKindLabel(value)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-content`}>内容（一条只放一个结论）</Label>
        <Textarea
          id={`${idPrefix}-content`}
          name="content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="例如：小红书正文开头更适合用具体生活场景切入"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-confidence`}>置信度（0–1）</Label>
          <Input
            id={`${idPrefix}-confidence`}
            name="confidence"
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={confidence}
            onChange={(event) => setConfidence(event.target.value)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-importance`}>重要度</Label>
          <select
            id={`${idPrefix}-importance`}
            name="importance"
            value={importance}
            onChange={(event) => setImportance(event.target.value)}
            className={selectClassName}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-expires`}>有效期（可选）</Label>
          <Input
            id={`${idPrefix}-expires`}
            name="expiresAt"
            type="datetime-local"
            value={expiresAt}
            onChange={(event) => setExpiresAt(event.target.value)}
          />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "保存中…" : "新建记忆"}
        </Button>
        <span className="text-xs text-muted-foreground">
          来源固定记录为「手动」；作用域为全局或不绑定项目。
        </span>
      </div>
    </form>
  );
}

export function MemoryEditForm({
  entry,
  idempotencyKey,
  projectId,
}: {
  entry: MemoryEntry;
  idempotencyKey: string;
  projectId?: string;
}) {
  const [state, action, pending] = useActionState<
    MemoryFormActionState | undefined,
    FormData
  >(updateManualMemoryAction, undefined);
  const idPrefix = useId();
  const [kind, setKind] = useState<MemoryKind>(entry.kind);
  const [content, setContent] = useState(entry.content);
  const [confidence, setConfidence] = useState(String(entry.confidence));
  const [importance, setImportance] = useState(String(entry.importance));
  const [expiresAt, setExpiresAt] = useState(
    entry.expiresAt ? toDateTimeLocalValue(entry.expiresAt) : "",
  );

  const revision = state?.current?.revision ?? entry.revision;
  const latest = state?.conflict ? state.current : undefined;

  return (
    <form action={action} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="memoryId" value={entry.id} />
      <input type="hidden" name="projectId" value={projectId ?? ""} />
      <input type="hidden" name="expectedRevision" value={revision} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {state?.conflict && latest ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-col gap-1">
            <strong>已被更新</strong>
            <span>
              服务端最新版本（revision {latest.revision}）：
              {formatMemoryKindLabel(latest.kind)} · {latest.content}
            </span>
            <span>你的当前输入仍保留在表单中，确认后会以最新 revision 重新提交。</span>
          </AlertDescription>
        </Alert>
      ) : state?.message ? (
        <Alert variant={state.ok ? "default" : "destructive"}>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-kind`}>类型</Label>
          <select
            id={`${idPrefix}-kind`}
            name="kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as MemoryKind)}
            className={selectClassName}
          >
            {MEMORY_KINDS.map((value) => (
              <option key={value} value={value}>
                {formatMemoryKindLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-confidence`}>置信度</Label>
          <Input
            id={`${idPrefix}-confidence`}
            name="confidence"
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={confidence}
            onChange={(event) => setConfidence(event.target.value)}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-importance`}>重要度</Label>
          <select
            id={`${idPrefix}-importance`}
            name="importance"
            value={importance}
            onChange={(event) => setImportance(event.target.value)}
            className={selectClassName}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-expires`}>有效期（清空即清除）</Label>
          <Input
            id={`${idPrefix}-expires`}
            name="expiresAt"
            type="datetime-local"
            value={expiresAt}
            onChange={(event) => setExpiresAt(event.target.value)}
          />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-content`}>内容</Label>
        <Textarea
          id={`${idPrefix}-content`}
          name="content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={2000}
          rows={2}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "保存中…" : "保存修改"}
        </Button>
        <span className="text-xs text-muted-foreground">
          当前 revision {revision} · 更新于 {formatDateTime(entry.updatedAt)}
        </span>
      </div>
    </form>
  );
}
