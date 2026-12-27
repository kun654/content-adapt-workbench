import { describe, expect, it } from "vitest";
import {
  isNavigationRequestAllowed,
  normalizeBrowserChannel,
} from "./browser.ts";

describe("连接器浏览器导航限制", () => {
  const allowedHosts = [
    "creator.xiaohongshu.com",
    "mp.weixin.qq.com",
    "creator.douyin.com",
    "channels.weixin.qq.com",
  ];

  it("只允许顶层文档导航到四个平台官方域名与工作台/本机回环地址", () => {
    expect(
      isNavigationRequestAllowed(
        "https://creator.xiaohongshu.com/creator/notes",
        "document",
        allowedHosts,
      ),
    ).toBe(true);
    expect(
      isNavigationRequestAllowed(
        "https://mp.weixin.qq.com/cgi-bin/appmsgpublish",
        "document",
        allowedHosts,
      ),
    ).toBe(true);
    expect(
      isNavigationRequestAllowed("http://127.0.0.1:3000/workspace", "document", allowedHosts),
    ).toBe(true);
    expect(
      isNavigationRequestAllowed("http://localhost:3000/workspace", "document", allowedHosts),
    ).toBe(true);
    expect(
      isNavigationRequestAllowed("https://evil.example.com/login", "document", allowedHosts),
    ).toBe(false);
    expect(
      isNavigationRequestAllowed("https://creator.xiaohongshu.com.evil.com/", "document", allowedHosts),
    ).toBe(false);
    expect(
      isNavigationRequestAllowed("file:///C:/Windows/win.ini", "document", allowedHosts),
    ).toBe(false);
  });

  it("非 document 子资源不拦截，避免破坏真实平台页面加载", () => {
    expect(
      isNavigationRequestAllowed(
        "https://cdn.example.com/app.js",
        "script",
        allowedHosts,
      ),
    ).toBe(true);
    expect(
      isNavigationRequestAllowed(
        "https://cdn.example.com/style.css",
        "stylesheet",
        allowedHosts,
      ),
    ).toBe(true);
  });

  it("系统浏览器 channel 只支持 msedge 或 chrome", () => {
    expect(normalizeBrowserChannel(undefined)).toBe("msedge");
    expect(normalizeBrowserChannel("")).toBe("msedge");
    expect(normalizeBrowserChannel("chrome")).toBe("chrome");
    expect(normalizeBrowserChannel("MSEDGE")).toBe("msedge");
    expect(() => normalizeBrowserChannel("firefox")).toThrow(/msedge 或 chrome/);
  });
});
