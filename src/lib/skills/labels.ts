import type { SkillPlatform, SkillScenario } from "./types";

export const SKILL_SCENARIO_LABELS: Record<SkillScenario, string> = {
  chat: "对话",
  adapt: "平台适配",
  check: "发布前检查",
  report: "周报",
};

export const SKILL_PLATFORM_LABELS: Record<SkillPlatform, string> = {
  xiaohongshu: "小红书",
  wechat: "公众号",
  douyin: "抖音",
  shipinhao: "视频号",
};

export function skillAppliesToLabel(token: string): string {
  if (token === "all") return "全部场景";
  if (token in SKILL_SCENARIO_LABELS) {
    return SKILL_SCENARIO_LABELS[token as SkillScenario];
  }
  if (token in SKILL_PLATFORM_LABELS) {
    return SKILL_PLATFORM_LABELS[token as SkillPlatform];
  }
  return token;
}
