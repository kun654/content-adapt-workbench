import type { CSSProperties } from "react";
import { getPlatformTheme } from "@/lib/shared/platform-theme";

export function platformColor(platform: string): string {
  return getPlatformTheme(platform).color;
}

export function platformAccentStyle(platform: string): CSSProperties {
  return { "--card-accent": platformColor(platform) } as CSSProperties;
}
