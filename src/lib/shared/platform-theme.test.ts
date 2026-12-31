import { describe, expect, it } from "vitest";
import {
  PLATFORM_THEME,
  PLATFORM_THEME_KEYS,
  STATUS_THEME,
  getPlatformTheme,
  projectStatusToUnified,
  receiptStatusToUnified,
  resolvePlatformKey,
  unifiedStatusLabel,
} from "./platform-theme";

describe("platform-theme token", () => {
  it("覆盖 8 个平台且各自使用独立的 CSS 变量颜色与图标", () => {
    expect(PLATFORM_THEME_KEYS).toEqual([
      "xiaohongshu",
      "douyin",
      "bilibili",
      "shipinhao",
      "wechat",
      "youtube",
      "x",
      "course",
    ]);
    const colors = PLATFORM_THEME_KEYS.map((key) => PLATFORM_THEME[key].color);
    const icons = PLATFORM_THEME_KEYS.map((key) => PLATFORM_THEME[key].icon);
    for (const key of PLATFORM_THEME_KEYS) {
      expect(PLATFORM_THEME[key].color).toMatch(/^var\(--platform-[a-z]+\)$/);
      expect(PLATFORM_THEME[key].name).not.toHaveLength(0);
      expect(PLATFORM_THEME[key].shortName).not.toHaveLength(0);
    }
    expect(new Set(colors).size).toBe(8);
    expect(new Set(icons).size).toBe(8);
    expect(PLATFORM_THEME.bilibili.shortName).toBe("B站");
  });

  it("别名解析到统一平台 token，未知平台使用兜底主题", () => {
    expect(resolvePlatformKey("xhs")).toBe("xiaohongshu");
    expect(resolvePlatformKey("B站")).toBe("bilibili");
    expect(resolvePlatformKey("twitter")).toBe("x");
    expect(resolvePlatformKey("weixin")).toBe("wechat");
    expect(resolvePlatformKey("zsz")).toBe("course");
    expect(getPlatformTheme("bilibili").name).toBe("哔哩哔哩");
    const fallback = getPlatformTheme("weibo");
    expect(fallback.name).toBe("weibo");
    expect(fallback.color).toBe("var(--color-brand)");
  });

  it("统一状态为圆点 + 文案且映射一致", () => {
    expect(Object.keys(STATUS_THEME)).toEqual(["published", "pending", "scheduled", "error"]);
    expect(unifiedStatusLabel("published")).toBe("已发布");
    expect(unifiedStatusLabel("pending")).toBe("待发布");
    expect(unifiedStatusLabel("scheduled")).toBe("计划中");
    expect(unifiedStatusLabel("error")).toBe("异常");
    expect(projectStatusToUnified("draft")).toBe("scheduled");
    expect(projectStatusToUnified("pending")).toBe("pending");
    expect(projectStatusToUnified("published")).toBe("published");
    const future = new Date(Date.now() + 60 * 60 * 1000);
    const past = new Date(Date.now() - 60 * 60 * 1000);
    expect(receiptStatusToUnified("published", past)).toBe("published");
    expect(receiptStatusToUnified("partial", past)).toBe("error");
    expect(receiptStatusToUnified("pending", future)).toBe("scheduled");
    expect(receiptStatusToUnified("pending", past)).toBe("pending");
    expect(receiptStatusToUnified("pending")).toBe("pending");
  });
});
