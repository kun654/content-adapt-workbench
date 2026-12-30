import type { CSSProperties } from "react";
import type { PlatformId } from "@/lib/content/platforms";

const PLATFORM_COLOR_VARS: Record<PlatformId, string> = {
  xiaohongshu: "var(--platform-xiaohongshu)",
  wechat: "var(--platform-wechat)",
  douyin: "var(--platform-douyin)",
  shipinhao: "var(--platform-shipinhao)",
};

export function platformColor(platform: string): string {
  return PLATFORM_COLOR_VARS[platform as PlatformId] ?? "var(--color-brand)";
}

export function platformAccentStyle(platform: string): CSSProperties {
  return { "--card-accent": platformColor(platform) } as CSSProperties;
}
