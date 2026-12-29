import type {
  InspirationKind,
  InspirationSourceType,
  InspirationStatus,
  ResearchSearchProvider,
} from "./types";

export const INSPIRATION_KIND_LABELS: Record<InspirationKind, string> = {
  topic: "话题",
  work: "作品参考",
  idea: "灵感",
};

export const INSPIRATION_SOURCE_LABELS: Record<InspirationSourceType, string> = {
  manual: "手动添加",
  search: "搜索线索",
  public_parse: "公开链接解析",
  agent: "Agent 收藏",
  comment_insight: "评论洞察",
};

export const INSPIRATION_STATUS_LABELS: Record<InspirationStatus, string> = {
  inbox: "收件箱",
  shortlisted: "已精选",
  converted: "已转项目",
  archived: "已归档",
};

export const RESEARCH_PROVIDER_LABELS: Record<ResearchSearchProvider, string> = {
  off: "未启用联网搜索",
  fake: "离线测试搜索（fake）",
  tavily: "Tavily 搜索",
  brave: "Brave Search",
};
