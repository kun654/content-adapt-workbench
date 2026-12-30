import type { Metadata } from "next";
import { toggleSkillAction } from "@/app/actions/skills";
import { SkillCreateForm, SkillEditForm } from "@/components/skills/skill-forms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { getDb } from "@/lib/db";
import { listSkillVersions, listSkills } from "@/lib/skills";
import { skillAppliesToLabel } from "@/lib/skills/labels";
import { formatDateTime } from "@/lib/shared/format";

export const dynamic = "force-dynamic";


function friendlySkillText(text: string): string {
  return text
    .replaceAll("回执", "发布结果")
    .replaceAll("母稿", "主稿")
    .replaceAll("适配", "改写");
}

export const metadata: Metadata = {
  title: "运营技能 · 创作工作台",
};

export default async function SkillsSettingsPage() {
  const db = await getDb();
  const skills = listSkills(db);
  const versionsBySkill = new Map(
    skills.map((skill) => [skill.id, listSkillVersions(db, skill.id, 10)] as const),
  );

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="技能提示词"
        description="技能提示词是给 AI 助手的场景化写作参考：按对话、生成平台版本、检查或周报等场景，在合适时加入发给模型的提示词计划。技能不能授予工具权限、改变风险级别或执行代码；停用后只影响之后的运行。"
      />

      <SettingsSection
        title="新建自定义技能"
        description="保存后从 v1 开始，每次编辑都会版本加一并保留历史快照。唯一标识（slug，用于内部识别）不能重复。"
      >
        <SkillCreateForm />
      </SettingsSection>

      <SettingsSection
        title="技能列表"
        description="内置技能只能启用或停用；自定义技能可以编辑并查看历史版本。"
      >
            {skills.length === 0 ? (
              <Alert>
                <AlertDescription>暂无技能。</AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col divide-y divide-border/50" aria-label="技能列表">
                {skills.map((skill) => {
                  const versions = versionsBySkill.get(skill.id) ?? [];
                  return (
                    <li
                      key={skill.id}
                      data-testid="skill-item"
                      data-skill-slug={skill.slug}
                      className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-brand-ink)]">
                          {skill.builtin ? "内置" : "自定义"}
                        </span>
                        <span className="text-base font-semibold">{friendlySkillText(skill.name)}</span>
                        <code className="rounded-[10px] border border-border/70 bg-card px-1.5 py-0.5 text-xs">
                          {skill.slug}
                        </code>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                          v{skill.version}
                        </span>
                        <span
                          className={
                            skill.enabled
                              ? "rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-success)]"
                              : "rounded-full bg-[var(--color-danger-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-danger)]"
                          }
                        >
                          {skill.enabled ? "已启用" : "已停用"}
                        </span>
                        <form action={toggleSkillAction} className="ml-auto">
                          <input type="hidden" name="skillId" value={skill.id} />
                          <input
                            type="hidden"
                            name="enabled"
                            value={skill.enabled ? "false" : "true"}
                          />
                          <Button type="submit" variant="outline" size="xs">
                            {skill.enabled ? "停用" : "启用"}
                          </Button>
                        </form>
                      </div>

                      {skill.description ? (
                        <p className="mt-2 text-sm text-muted-foreground">{friendlySkillText(skill.description)}</p>
                      ) : null}

                      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                        <div>
                          <dt className="text-muted-foreground">适用场景与平台</dt>
                          <dd className="mt-0.5 flex flex-wrap gap-1.5">
                            {skill.appliesTo.map((token) => (
                              <span
                                key={token}
                                className="rounded-full border border-border/70 bg-card px-2 py-0.5"
                              >
                                {friendlySkillText(skillAppliesToLabel(token))}
                              </span>
                            ))}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">工具提示（仅参考）</dt>
                          <dd className="mt-0.5 break-words">
                            {skill.tools && skill.tools.length > 0
                              ? skill.tools.join(", ")
                              : "无"}
                          </dd>
                        </div>
                      </dl>

                      <details className="mt-3 rounded-[10px] border border-border/60 bg-card/70 p-3">
                        <summary className="cursor-pointer text-sm font-medium">技能正文</summary>
                        <pre className="mt-2 max-h-72 overflow-auto break-words whitespace-pre-wrap text-xs leading-relaxed">
                          {friendlySkillText(skill.body)}
                        </pre>
                      </details>

                      {!skill.builtin ? (
                        <details className="mt-3 rounded-[10px] border border-border/60 bg-card/70 p-3">
                          <summary className="cursor-pointer text-sm font-medium">编辑技能</summary>
                          <div className="mt-3">
                            <SkillEditForm skill={skill} />
                          </div>
                        </details>
                      ) : (
                        <p className="mt-3 text-xs text-muted-foreground">
                          内置技能不可编辑，只能启用或停用。
                        </p>
                      )}

                      <details className="mt-3 text-xs">
                        <summary className="cursor-pointer text-muted-foreground">
                          版本历史（{versions.length}）
                        </summary>
                        <ul className="mt-2 flex flex-col gap-1.5" aria-label="技能版本历史">
                          {versions.map((version) => (
                            <li
                              key={version.id}
                              className="rounded-[10px] border border-border/60 bg-card/80 px-2.5 py-1.5"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium">v{version.version}</span>
                                <span className="text-muted-foreground">
                                  {formatDateTime(version.createdAt)}
                                </span>
                                <span>{friendlySkillText(version.snapshot.name)}</span>
                              </div>
                              <p className="mt-1 break-words text-muted-foreground">
                                {version.snapshot.description ? friendlySkillText(version.snapshot.description) : "（无描述）"}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
      </SettingsSection>
    </div>
  );
}
