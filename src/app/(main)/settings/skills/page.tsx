import type { Metadata } from "next";
import { SkillsPanel, type SkillCard } from "@/components/skills/skills-panel";
import { SettingsHeader } from "@/components/settings/settings-section";
import { getDb } from "@/lib/db";
import { listSkillVersions, listSkills } from "@/lib/skills";
import { formatDateTime } from "@/lib/shared/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "技能 · 创作工作台",
};

export default async function SkillsSettingsPage() {
  const db = await getDb();
  const skills = listSkills(db);
  const skillCards: SkillCard[] = skills.map((skill) => ({
    id: skill.id,
    slug: skill.slug,
    name: skill.name,
    description: skill.description,
    body: skill.body,
    appliesTo: skill.appliesTo,
    tools: skill.tools,
    triggerText: skill.triggerText,
    version: skill.version,
    enabled: skill.enabled,
    builtin: skill.builtin,
    versions: listSkillVersions(db, skill.id, 10).map((version) => ({
      id: version.id,
      version: version.version,
      createdAtLabel: formatDateTime(version.createdAt),
      name: version.snapshot.name,
      description: version.snapshot.description,
    })),
  }));

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="技能"
        description="管理内置与自定义技能提示词，以及它们的触发场景和启用状态。"
      />
      <SkillsPanel skills={skillCards} />
    </div>
  );
}
