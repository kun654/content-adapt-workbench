import { PLATFORM_IDS } from "../platforms";
import type {
  ComplianceRule,
  ComplianceRiskLevel,
  PlatformRuleProfile,
  RuleLevel,
  SpecField,
  SpecMetric,
} from "./types";

// 2026-12-27 联网核对官方来源：
// - 小红书：创作服务平台发布页官方前端校验（标题 20 字、正文 1000 字、默认 10 个话题）
// - 公众号：微信开放文档《新增草稿》接口字段说明（标题 32 字、摘要 120 字、正文 < 2 万字符）
// - 视频号：视频号助手发布页官方脚本（描述 1000 字符；图文标题 22 字符）
// - 抖音：公开规则中心未公布字段字数/话题数量上限，相关阈值保留「待核实」
// 已核对来源的规则填写 verified=true 与具体来源，并作为 hard 硬上限拦截保存；
// 尚未核实或无公开字段限制说明的仍为 soft +「待核实」。
const SEED_UPDATED_AT = new Date("2026-12-27T00:00:00.000Z");
const UNVERIFIED_SOURCE = "平台公开规则整理（待核实）";
const SEED_NOTE = "以平台发布页实际提示为准";
const XHS_SOURCE = "小红书创作服务平台发布页校验（2026-12-27 核对）";
const WECHAT_API_SOURCE = "微信官方《新增草稿》接口文档（2026-12-27 核对）";
const CHANNELS_SOURCE = "微信视频号助手发布页校验（2026-12-27 核对）";
const CHANNELS_TITLE_SOURCE = "微信视频号助手图文标题校验（视频标题待核实）";

type PlatformRuleSeed = {
  platform: string;
  field: SpecField;
  label: string;
  metric: SpecMetric;
  threshold: number;
  level?: RuleLevel;
  source?: string;
  note?: string;
  verified?: boolean;
};

const PLATFORM_RULE_SEEDS: PlatformRuleSeed[] = [
  // 小红书（发布页校验已核对）
  {
    platform: "xiaohongshu",
    field: "title",
    label: "标题长度",
    metric: "max_length",
    threshold: 20,
    level: "hard",
    source: XHS_SOURCE,
    verified: true,
  },
  {
    platform: "xiaohongshu",
    field: "body",
    label: "正文/口播稿长度",
    metric: "max_length",
    threshold: 1000,
    level: "hard",
    source: XHS_SOURCE,
    verified: true,
  },
  {
    platform: "xiaohongshu",
    field: "tags",
    label: "标签数量",
    metric: "max_count",
    threshold: 10,
    level: "hard",
    source: XHS_SOURCE,
    verified: true,
    note: "发布页默认最多 10 个话题；部分活动场景可能更少，以发布页实际提示为准",
  },
  { platform: "xiaohongshu", field: "tag", label: "单个标签长度", metric: "max_length", threshold: 15 },
  { platform: "xiaohongshu", field: "intro", label: "简介长度", metric: "max_length", threshold: 100 },
  { platform: "xiaohongshu", field: "coverText", label: "封面文案长度", metric: "max_length", threshold: 20 },

  // 公众号（官方草稿接口字段说明已核对；标签/封面文案接口未公布）
  {
    platform: "wechat",
    field: "title",
    label: "标题长度",
    metric: "max_length",
    threshold: 32,
    level: "hard",
    source: WECHAT_API_SOURCE,
    verified: true,
  },
  {
    platform: "wechat",
    field: "body",
    label: "正文/口播稿长度",
    metric: "max_length",
    threshold: 19999,
    level: "hard",
    source: WECHAT_API_SOURCE,
    verified: true,
    note: "官方草稿接口要求少于 2 万字符（< 20000）且小于 1M，以平台发布页实际提示为准",
  },
  { platform: "wechat", field: "tags", label: "标签数量", metric: "max_count", threshold: 10 },
  {
    platform: "wechat",
    field: "intro",
    label: "简介长度",
    metric: "max_length",
    threshold: 120,
    level: "hard",
    source: WECHAT_API_SOURCE,
    verified: true,
    note: "对应图文摘要（digest）；多图文消息摘要为空，以平台发布页实际提示为准",
  },
  { platform: "wechat", field: "coverText", label: "封面文案长度", metric: "max_length", threshold: 30 },

  // 抖音（公开规则中心未公布字段上限，继续待核实）
  { platform: "douyin", field: "title", label: "标题长度", metric: "max_length", threshold: 30 },
  { platform: "douyin", field: "body", label: "正文/口播稿长度", metric: "max_length", threshold: 1000 },
  { platform: "douyin", field: "tags", label: "标签数量", metric: "max_count", threshold: 5 },
  { platform: "douyin", field: "tag", label: "单个标签长度", metric: "max_length", threshold: 15 },
  { platform: "douyin", field: "intro", label: "简介长度", metric: "max_length", threshold: 100 },
  { platform: "douyin", field: "coverText", label: "封面文案长度", metric: "max_length", threshold: 15 },

  // 视频号（描述上限与图文标题已核对；其余字段待核实）
  {
    platform: "shipinhao",
    field: "title",
    label: "标题长度",
    metric: "max_length",
    threshold: 22,
    source: CHANNELS_TITLE_SOURCE,
    note: "视频号助手「图文标题」校验为 22 字符；视频标题上限待核实，以发布页实际提示为准",
  },
  {
    platform: "shipinhao",
    field: "body",
    label: "正文/口播稿长度",
    metric: "max_length",
    threshold: 1000,
    level: "hard",
    source: CHANNELS_SOURCE,
    verified: true,
    note: "对应发布页「描述」上限；以平台发布页实际提示为准",
  },
  { platform: "shipinhao", field: "tags", label: "标签数量", metric: "max_count", threshold: 10 },
  { platform: "shipinhao", field: "tag", label: "单个标签长度", metric: "max_length", threshold: 15 },
  { platform: "shipinhao", field: "intro", label: "简介长度", metric: "max_length", threshold: 100 },
  { platform: "shipinhao", field: "coverText", label: "封面文案长度", metric: "max_length", threshold: 15 },
];

export const PLATFORM_RULE_PROFILES_SEED: PlatformRuleProfile[] = PLATFORM_RULE_SEEDS.map((seed) => ({
  id: `seed-${seed.platform}-${seed.field}-${seed.metric}`,
  platform: seed.platform,
  field: seed.field,
  label: seed.label,
  metric: seed.metric,
  threshold: seed.threshold,
  level: seed.level ?? "soft",
  source: seed.source ?? UNVERIFIED_SOURCE,
  note: seed.note ?? SEED_NOTE,
  verified: seed.verified ?? false,
  updatedAt: SEED_UPDATED_AT,
}));

type ComplianceRuleSeed = {
  ruleKey: string;
  category: ComplianceRule["category"];
  title: string;
  matchType: ComplianceRule["matchType"];
  terms?: string[];
  pattern?: string | null;
  riskLevel: ComplianceRiskLevel;
  suggestion: string;
  source: string;
  verified?: boolean;
  platforms?: string[];
};

const COMPLIANCE_RULE_SEEDS: ComplianceRuleSeed[] = [
  {
    ruleKey: "ad-law-absolute-terms",
    category: "ad_law",
    title: "广告法极限词",
    matchType: "terms",
    terms: [
      "国家级",
      "最高级",
      "最佳",
      "顶级",
      "顶级品牌",
      "绝对",
      "唯一",
      "全网第一",
      "销量第一",
      "100%",
      "百分百",
      "永久",
      "万能",
      "零风险",
      "无副作用",
      "最先进",
      "最有效",
      "最便宜",
      "最赚钱",
      "史无前例",
      "独一无二",
      "世界领先",
      "央视展播品牌",
      "首选",
    ],
    riskLevel: "high",
    suggestion: "删除或替换绝对化、无法证实的表述，改为可验证的事实描述或温和表达。",
    source: "《广告法》第九条（2021 修正，中国政府网）；常见绝对化用语整理（2026-12-27 核对）",
    verified: true,
  },
  {
    ruleKey: "prohibited-content-terms",
    category: "prohibited",
    title: "违禁/敏感词",
    matchType: "terms",
    terms: [
      "赌博",
      "博彩",
      "色情",
      "毒品",
      "枪支",
      "诈骗",
      "传销",
      "高利贷",
      "洗钱",
      "假证",
      "代考",
      "刷单",
      "代写论文",
      "迷药",
      "窃听",
    ],
    riskLevel: "high",
    suggestion: "删除相关表述；如为引用或必要说明，请确认平台允许并谨慎处理。",
    source: "《广告法》第九条等法律法规与平台规范整理（待核实）",
  },
  {
    ruleKey: "off-platform-contact",
    category: "contact",
    title: "站外引流/联系方式",
    matchType: "regex",
    pattern: "(?:加|加我|私信|联系).{0,4}(?:微信|vx|v信|qq|公众号)",
    riskLevel: "medium",
    suggestion: "避免直接留联系方式或引导站外交易，改为平台内合规互动方式。",
    source: "抖音社区自律公约（恶意导流）等平台规则整理；正则匹配为启发式（待核实）",
  },
  {
    ruleKey: "ai-generated-label",
    category: "ai_label",
    title: "AI 生成内容标识提醒",
    matchType: "reminder",
    riskLevel: "medium",
    suggestion: "如内容使用 AI 生成、合成或深度编辑，请按平台要求主动声明并使用平台提供的标识功能；不得删除、篡改、伪造或隐匿标识。",
    source: "《人工智能生成合成内容标识办法》第十条（2025-09-01 施行，国家网信办）",
    verified: true,
  },
  {
    ruleKey: "copyright-watermark",
    category: "copyright",
    title: "版权/水印提示",
    matchType: "reminder",
    riskLevel: "low",
    suggestion: "发布前确认图片、字体、音乐、视频素材拥有授权；如出现他人水印、未授权转载或来源不明，请替换或取得许可后再发布。",
    source: "《著作权法》与抖音社区自律公约（第三方水印/logo 导流）",
    verified: true,
  },
];

export const COMPLIANCE_RULES_SEED: ComplianceRule[] = COMPLIANCE_RULE_SEEDS.map((seed) => ({
  id: `seed-${seed.ruleKey}`,
  ruleKey: seed.ruleKey,
  category: seed.category,
  title: seed.title,
  matchType: seed.matchType,
  terms: seed.terms ?? [],
  pattern: seed.pattern ?? null,
  riskLevel: seed.riskLevel,
  suggestion: seed.suggestion,
  source: seed.source,
  verified: seed.verified ?? false,
  platforms: seed.platforms ?? [...PLATFORM_IDS],
  updatedAt: SEED_UPDATED_AT,
}));
