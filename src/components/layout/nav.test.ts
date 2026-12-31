import { describe, expect, it } from "vitest";
import {
  DATA_TABS,
  HOT_TABS,
  PUBLISH_TABS,
  SETTINGS_TABS,
  isTabActive,
  resolveActiveNav,
} from "./nav";

describe("resolveActiveNav", () => {
  it.each([
    ["/", "data"],
    ["/data", "data"],
    ["/data/", "data"],
    ["/reports", "data"],
    ["/reports/123", "data"],
    ["/workspace", "content"],
    ["/workspace/import/", "content"],
    ["/calendar", "calendar"],
    ["/projects/123", "content"],
    ["/projects/new", "content"],
    ["/agent", undefined],
    ["/hot", "hot"],
    ["/hot/news", "hot"],
    ["/research", "hot"],
    ["/research/", "hot"],
    ["/settings", "settings"],
    ["/settings/data", "settings"],
    ["/settings/data-sources", "settings"],
    ["/settings/connections", "settings"],
    ["/settings/model", "settings"],
    ["/settings/memory", "settings"],
    ["/settings/skills", "settings"],
  ])("maps %s to %s", (pathname, key) => {
    expect(resolveActiveNav(pathname)).toBe(key);
  });

  it("returns undefined for unknown paths and empty input", () => {
    expect(resolveActiveNav("/unknown")).toBeUndefined();
    expect(resolveActiveNav("")).toBeUndefined();
  });
});

describe("isTabActive", () => {
  it("uses exact matching for overview tabs", () => {
    expect(isTabActive("/data", DATA_TABS[0])).toBe(true);
    expect(isTabActive("/data/trend", DATA_TABS[0])).toBe(false);
    expect(isTabActive("/settings/connections", SETTINGS_TABS[0])).toBe(true);
    expect(isTabActive("/settings/skills", SETTINGS_TABS[0])).toBe(false);
  });

  it("matches nested paths for section tabs", () => {
    expect(isTabActive("/calendar", PUBLISH_TABS[1])).toBe(true);
    expect(isTabActive("/hot/news", HOT_TABS[1])).toBe(true);
    expect(isTabActive("/hot/news/", HOT_TABS[0])).toBe(false);
    expect(isTabActive("/research/", HOT_TABS[2])).toBe(true);
  });

  it("does not confuse data import with MCP data sources", () => {
    const dataImport = SETTINGS_TABS.find((tab) => tab.href === "/settings/data")!;
    const mcp = SETTINGS_TABS.find((tab) => tab.href === "/settings/data-sources")!;
    expect(isTabActive("/settings/data-sources", dataImport)).toBe(false);
    expect(isTabActive("/settings/data-sources", mcp)).toBe(true);
  });
});
