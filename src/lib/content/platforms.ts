export const PLATFORM_IDS = ["xiaohongshu", "wechat", "douyin", "shipinhao"] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];

export type PlatformConfig = {
  id: PlatformId;
  name: string;
  fieldHint: string;
};

// 平台只放标识、名称与编辑提示；各平台字数与内容规则在票 05 单独配置。
export const PLATFORMS: readonly PlatformConfig[] = [
  { id: "xiaohongshu", name: "小红书", fieldHint: "短标题、口语化正文与话题标签" },
  { id: "wechat", name: "公众号", fieldHint: "标题与摘要清晰，正文可以较长" },
  { id: "douyin", name: "抖音", fieldHint: "开头抓人，口播节奏紧凑" },
  { id: "shipinhao", name: "视频号", fieldHint: "标题简洁，适合转发与口播" },
];

export function isPlatformId(value: string): value is PlatformId {
  return (PLATFORM_IDS as readonly string[]).includes(value);
}

export function getPlatformConfig(value: string): PlatformConfig | undefined {
  return PLATFORMS.find((platform) => platform.id === value);
}
