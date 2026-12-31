export const SKILL_SCENARIOS = ["chat", "adapt", "check", "report"] as const;
export type SkillScenario = (typeof SKILL_SCENARIOS)[number];

export const SKILL_PLATFORMS = ["xiaohongshu", "wechat", "douyin", "shipinhao"] as const;
export type SkillPlatform = (typeof SKILL_PLATFORMS)[number];

export const SKILL_APPLIES_TO_VALUES = [
  ...SKILL_SCENARIOS,
  ...SKILL_PLATFORMS,
  "all",
] as const;

export type Skill = {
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
  builtin: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type SkillSnapshot = {
  slug: string;
  name: string;
  description: string;
  body: string;
  appliesTo: string[];
  tools: string[] | null;
};

export type SkillVersion = {
  id: string;
  skillId: string;
  version: number;
  snapshot: SkillSnapshot;
  createdAt: Date;
};

export type ResolvedSkill = {
  id: string;
  slug: string;
  name: string;
  version: number;
  appliesTo: string[];
  tools: string[] | null;
  body: string;
};
