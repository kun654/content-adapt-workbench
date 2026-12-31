"use client";

import { useRef, useState, useTransition } from "react";
import { Plus, Upload } from "lucide-react";
import {
  deleteSkillAction,
  importSkillAction,
  toggleSkillAction,
} from "@/app/actions/skills";
import { Button } from "@/components/ui/button";
import {
  SkillCreateForm,
  SkillEditForm,
  type EditableSkill,
} from "@/components/skills/skill-forms";
import { SettingsModal } from "@/components/settings/settings-modal";
import { skillAppliesToLabel } from "@/lib/skills/labels";

export type SkillVersionView = {
  id: string;
  version: number;
  createdAtLabel: string;
  name: string;
  description: string;
};

export type SkillCard = {
  id: string;
  slug: string;
  name: string;
  description: string;
  body: string;
  appliesTo: string[];
  tools: string[] | null;
  triggerText: string;
  version: number;
  enabled: boolean;
  builtin: boolean;
  versions: SkillVersionView[];
};

function friendlySkillText(text: string): string {
  return text.replaceAll("适配", "改写");
}

const FILTERS = [
  { key: "all", label: "全部" },
  { key: "builtin", label: "内置" },
  { key: "custom", label: "自定义" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const SCENARIO_TOKENS = new Set(["chat", "adapt", "check", "report"]);

function scenarioLabel(skill: SkillCard): string {
  const scenarios = skill.appliesTo.filter((token) => SCENARIO_TOKENS.has(token));
  if (scenarios.length === 0) return "通用";
  return scenarios.map((token) => friendlySkillText(skillAppliesToLabel(token))).join(" / ");
}

function platformLabel(skill: SkillCard): string {
  const platforms = skill.appliesTo.filter((token) => !SCENARIO_TOKENS.has(token));
  if (platforms.length === 0) return "通用";
  return platforms.map((token) => friendlySkillText(skillAppliesToLabel(token))).join(" / ");
}

function VersionHistory({ versions }: { versions: SkillVersionView[] }) {
  return (
    <details className="mt-3 rounded-[4px] border border-border bg-card/70 p-3 text-xs">
      <summary className="cursor-pointer text-muted-foreground">
        版本历史（{versions.length}）
      </summary>
      <ul className="mt-2 flex flex-col gap-1.5" aria-label="技能版本历史">
        {versions.map((version) => (
          <li
            key={version.id}
            className="rounded-[4px] border border-border bg-card px-2.5 py-1.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">v{version.version}</span>
              <span className="text-muted-foreground">{version.createdAtLabel}</span>
              <span>{friendlySkillText(version.name)}</span>
            </div>
            <p className="mt-1 break-words text-muted-foreground">
              {friendlySkillText(version.description) || "（无描述）"}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function SkillsPanel({ skills }: { skills: SkillCard[] }) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [cloneSource, setCloneSource] = useState<SkillCard | null>(null);
  const [viewing, setViewing] = useState<SkillCard | null>(null);
  const [editing, setEditing] = useState<SkillCard | null>(null);
  const [deleting, setDeleting] = useState<SkillCard | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importPending, startImport] = useTransition();
  const [deletePending, startDelete] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const counts = {
    all: skills.length,
    builtin: skills.filter((skill) => skill.builtin).length,
    custom: skills.filter((skill) => !skill.builtin).length,
  };
  const visible = skills.filter((skill) =>
    filter === "all" ? true : filter === "builtin" ? skill.builtin : !skill.builtin,
  );

  function handleImport(file: File | null) {
    if (!file) return;
    const formData = new FormData();
    formData.set("file", file);
    startImport(async () => {
      const result = await importSkillAction(undefined, formData);
      setNotice(result.message ?? null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    });
  }

  function confirmDelete() {
    if (!deleting) return;
    const target = deleting;
    const formData = new FormData();
    formData.set("skillId", target.id);
    startDelete(async () => {
      const result = await deleteSkillAction(undefined, formData);
      setDeleting(null);
      setNotice(result.message ?? null);
    });
  }

  function cloneSkill(skill: SkillCard) {
    setViewing(null);
    setNotice(null);
    setCloneSource(skill);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">
          告诉助手在什么场景下怎么写、怎么检查；启用后会在对应任务中自动生效。技能不能授予工具权限、改变风险级别或执行代码。
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,text/markdown"
            className="hidden"
            data-testid="skill-import-input"
            onChange={(event) => handleImport(event.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={importPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" aria-hidden="true" />
            {importPending ? "导入中…" : "导入技能"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setNotice(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            新建技能
          </Button>
        </div>
      </div>

      {notice ? (
        <p
          role="status"
          data-testid="skills-notice"
          className="rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-[12.5px] text-[var(--color-success)]"
        >
          {notice}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="技能筛选">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={filter === item.key}
            onClick={() => setFilter(item.key)}
            className={`h-[30px] rounded-[4px] border px-2.5 text-[12px] transition-colors ${
              filter === item.key
                ? "border-foreground bg-card font-semibold text-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label} {counts[item.key]}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[5px] border border-dashed border-[var(--color-border-strong,var(--border))] bg-[var(--color-surface-muted)]/50 px-4 py-8 text-center">
          <p className="text-[13px] font-semibold">这个分类下还没有技能</p>
          <p className="text-[12px] text-muted-foreground">
            可以新建一个自定义技能，或导入已有的技能文件。
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5" aria-label="技能列表">
          {visible.map((skill) => (
            <li
              key={skill.id}
              data-testid="skill-item"
              data-skill-slug={skill.slug}
              className="rounded-[5px] border border-border bg-card px-4 py-3.5"
            >
              <div className="mb-1.5 flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
                  <span className="break-all">{friendlySkillText(skill.name)}</span>
                  <span
                    className={`rounded-[3px] px-2 py-0.5 text-[11px] font-medium ${
                      skill.builtin
                        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand-ink)]"
                        : "border border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {skill.builtin ? "内置" : "自定义"}
                  </span>
                  {!skill.enabled ? (
                    <span className="rounded-[3px] border border-border bg-[var(--color-surface-muted)] px-2 py-0.5 text-[11px] text-muted-foreground">
                      已停用
                    </span>
                  ) : null}
                </div>
                <form action={toggleSkillAction}>
                  <input type="hidden" name="skillId" value={skill.id} />
                  <input type="hidden" name="enabled" value={skill.enabled ? "false" : "true"} />
                  <button
                    type="submit"
                    role="switch"
                    aria-checked={skill.enabled}
                    aria-label={`启用 ${friendlySkillText(skill.name)}`}
                    className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors ${
                      skill.enabled
                        ? "border-foreground bg-foreground"
                        : "border-border bg-[var(--color-surface-muted)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`block size-3 rounded-full bg-card shadow-sm transition-transform ${
                        skill.enabled ? "translate-x-[15px]" : "translate-x-[2px]"
                      }`}
                    />
                  </button>
                </form>
              </div>

              <p className="mb-2 text-[12.5px] leading-relaxed text-muted-foreground">
                {friendlySkillText(skill.description) || "暂无说明"}
              </p>

              <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
                <span>场景：{scenarioLabel(skill)}</span>
                <span>平台：{platformLabel(skill)}</span>
                <span>触发：{skill.triggerText || "场景匹配时"}</span>
                <code className="rounded-[3px] border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]">
                  {skill.slug}
                </code>
                <span className="font-medium text-foreground">v{skill.version}</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11.5px] text-muted-foreground">
                  {skill.enabled ? "已启用，生成内容时自动参考" : "停用后不再注入提示词"}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {skill.builtin ? (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setViewing(skill)}
                      >
                        查看
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => cloneSkill(skill)}
                      >
                        复制为自定义
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setNotice(null);
                          setEditing(skill);
                        }}
                      >
                        编辑
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => cloneSkill(skill)}
                      >
                        复制
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleting(skill)}
                        className="h-8 rounded-[4px] px-2.5 text-[12px] font-medium text-[var(--color-accent,var(--destructive))] underline-offset-2 hover:underline"
                      >
                        删除
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SettingsModal
        open={createOpen}
        title="新建技能"
        onClose={() => setCreateOpen(false)}
        testId="skill-create-modal"
      >
        <SkillCreateForm
          onSuccess={(message) => {
            setCreateOpen(false);
            setNotice(message);
          }}
        />
      </SettingsModal>

      <SettingsModal
        open={cloneSource !== null}
        title="复制为自定义技能"
        onClose={() => setCloneSource(null)}
        testId="skill-clone-modal"
      >
        {cloneSource ? (
          <SkillCreateForm
            initial={{
              name: `${friendlySkillText(cloneSource.name)} 副本`,
              description: friendlySkillText(cloneSource.description),
              appliesTo: cloneSource.appliesTo,
              triggerText: cloneSource.triggerText,
              body: friendlySkillText(cloneSource.body),
              tools: cloneSource.tools,
              enabled: cloneSource.enabled,
            }}
            onSuccess={(message) => {
              setCloneSource(null);
              setNotice(message);
            }}
          />
        ) : null}
      </SettingsModal>

      <SettingsModal
        open={viewing !== null}
        title="查看内置技能"
        onClose={() => setViewing(null)}
        testId="skill-view-modal"
        footer={
          viewing ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => setViewing(null)}>
                关闭
              </Button>
              <Button type="button" size="sm" onClick={() => cloneSkill(viewing)}>
                复制为自定义
              </Button>
            </>
          ) : null
        }
      >
        {viewing ? (
          <div className="flex flex-col gap-3 text-sm">
            <div>
              <p className="text-[12px] text-muted-foreground">技能名称</p>
              <p className="font-semibold">{friendlySkillText(viewing.name)}</p>
            </div>
            <div>
              <p className="text-[12px] text-muted-foreground">描述</p>
              <p>{friendlySkillText(viewing.description) || "暂无说明"}</p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
              <span>场景：{scenarioLabel(viewing)}</span>
              <span>平台：{platformLabel(viewing)}</span>
              <span>触发：{viewing.triggerText || "场景匹配时"}</span>
              <span>v{viewing.version}</span>
            </div>
            <div>
              <p className="mb-1 text-[12px] text-muted-foreground">技能正文</p>
              <pre className="max-h-64 overflow-auto break-words whitespace-pre-wrap rounded-[4px] border border-border bg-[var(--color-surface-muted)] p-3 text-xs leading-relaxed">
                {friendlySkillText(viewing.body)}
              </pre>
            </div>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              内置技能不能直接修改；可以复制为自定义技能后再编辑。
            </p>
            <VersionHistory versions={viewing.versions} />
          </div>
        ) : null}
      </SettingsModal>

      <SettingsModal
        open={editing !== null}
        title="编辑技能"
        onClose={() => setEditing(null)}
        testId="skill-edit-modal"
      >
        {editing ? (
          <>
            <SkillEditForm
              skill={editing as EditableSkill}
              onSuccess={(message) => {
                setEditing(null);
                setNotice(message);
              }}
            />
            <VersionHistory versions={editing.versions} />
          </>
        ) : null}
      </SettingsModal>

      <SettingsModal
        open={deleting !== null}
        title="删除技能"
        onClose={() => setDeleting(null)}
        wide={false}
        testId="skill-delete-modal"
        footer={
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={deletePending}
              onClick={confirmDelete}
              data-testid="skill-delete-confirm"
            >
              {deletePending ? "删除中…" : "确认删除"}
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed">
          确认删除自定义技能「{deleting ? friendlySkillText(deleting.name) : ""}」？删除后不可恢复。
        </p>
      </SettingsModal>
    </div>
  );
}
