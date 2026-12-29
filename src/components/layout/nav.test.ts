import { describe, expect, it } from "vitest";
import { resolveActiveNav } from "./nav";

describe("resolveActiveNav", () => {
  it.each([
    ["/", "dashboard"],
    ["/workspace", "workspace"],
    ["/calendar", "calendar"],
    ["/reports", "reports"],
    ["/research", "research"],
    ["/settings/data", "data"],
    ["/settings/data-sources", "dataSources"],
    ["/settings/connections", "connections"],
    ["/settings/model", "model"],
    ["/settings/memory", "memory"],
    ["/settings/skills", "skills"],
  ])("maps %s to %s", (pathname, key) => {
    expect(resolveActiveNav(pathname)).toBe(key);
  });

  it("treats nested paths and trailing slashes as active", () => {
    expect(resolveActiveNav("/research/")).toBe("research");
    expect(resolveActiveNav("/settings/data/backup")).toBe("data");
    expect(resolveActiveNav("/workspace/import/")).toBe("workspace");
  });

  it("does not confuse data sources with data settings", () => {
    expect(resolveActiveNav("/settings/data-sources/")).toBe("dataSources");
    expect(resolveActiveNav("/settings/data")).toBe("data");
  });

  it("returns undefined for project pages and unknown paths", () => {
    expect(resolveActiveNav("/projects/123")).toBeUndefined();
    expect(resolveActiveNav("/unknown")).toBeUndefined();
    expect(resolveActiveNav("")).toBeUndefined();
  });
});
