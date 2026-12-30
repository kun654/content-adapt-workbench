import { describe, expect, it } from "vitest";
import { getDemoDashboardData } from "./demo-data";

describe("getDemoDashboardData", () => {
  it("builds a 30-day series anchored to the simulated snapshot", () => {
    const data = getDemoDashboardData(30);
    expect(data.fanSeries).toHaveLength(30);
    expect(data.fanSeries[0].dateKey).toBe("2026-11-30");
    expect(data.fanSeries[29].dateKey).toBe("2026-12-29");
    expect(data.fansTotal).toBe(128460);
    expect(data.fansGrowth).toBe(3284);
    expect(data.viewsTotal).toBeGreaterThan(0);
  });

  it("builds a 7-day series with the same total and a smaller period gain", () => {
    const week = getDemoDashboardData(7);
    const month = getDemoDashboardData(30);
    expect(week.fanSeries).toHaveLength(7);
    expect(week.fansTotal).toBe(month.fansTotal);
    expect(week.fansGrowth).toBeLessThan(month.fansGrowth);
    expect(week.platforms.reduce((sum, item) => sum + item.followers, 0)).toBe(
      week.fansTotal,
    );
    expect(week.platforms.reduce((sum, item) => sum + item.growth30d, 0)).toBe(
      month.fansGrowth,
    );
  });

  it("builds a views series whose sum matches the period total", () => {
    for (const days of [7, 30] as const) {
      const data = getDemoDashboardData(days);
      expect(data.viewsSeries).toHaveLength(days);
      expect(data.viewsSeries[days - 1].dateKey).toBe("2026-12-29");
      expect(data.viewsSeries.reduce((sum, point) => sum + point.value, 0)).toBe(
        data.viewsTotal,
      );
      expect(data.viewsSeries[1].gained).toBe(
        data.viewsSeries[1].value - data.viewsSeries[0].value,
      );
      expect(
        data.platforms.reduce((sum, platform) => sum + platform.views, 0),
      ).toBe(data.viewsTotal);
      for (const platform of data.platforms) {
        expect(platform.views).toBeGreaterThan(0);
      }
    }
  });

  it("gives every platform deterministic profile breakdowns that total 100%", () => {
    const data = getDemoDashboardData(30);
    expect(data.platforms).toHaveLength(4);
    for (const platform of data.platforms) {
      expect(platform.profile.ageBreakdown).toHaveLength(4);
      expect(platform.profile.cityBreakdown).toHaveLength(4);
      expect(
        platform.profile.ageBreakdown.reduce((sum, item) => sum + item.value, 0),
      ).toBe(100);
      expect(
        platform.profile.cityBreakdown.reduce((sum, item) => sum + item.value, 0),
      ).toBe(100);
    }
  });
});
