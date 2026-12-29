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
});
