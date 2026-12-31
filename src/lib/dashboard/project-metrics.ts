import { isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { trafficRecords } from "@/lib/db/schema";

export type ProjectPlatformMetric = {
  platform: string;
  views: number;
  likes: number;
  favorites: number;
  comments: number;
  series: number[];
};

export type ProjectMetricsMap = Record<string, ProjectPlatformMetric[]>;

/** 汇总每个项目在各平台的真实流量记录：总量 + 按日期播放序列（用于迷你趋势线）。 */
export async function listProjectPlatformMetrics(): Promise<ProjectMetricsMap> {
  const db = await getDb();
  const rows = await db
    .select({
      projectId: trafficRecords.contentProjectId,
      platform: trafficRecords.platform,
      statDate: trafficRecords.statDate,
      views: trafficRecords.views,
      likes: trafficRecords.likes,
      favorites: trafficRecords.favorites,
      comments: trafficRecords.comments,
    })
    .from(trafficRecords)
    .where(isNotNull(trafficRecords.contentProjectId));
  const grouped = new Map<
    string,
    Map<
      string,
      {
        views: number;
        likes: number;
        favorites: number;
        comments: number;
        byDate: Map<string, number>;
      }
    >
  >();
  for (const row of rows) {
    if (!row.projectId) continue;
    const byPlatform = grouped.get(row.projectId) ?? new Map();
    grouped.set(row.projectId, byPlatform);
    const entry =
      byPlatform.get(row.platform) ?? {
        views: 0,
        likes: 0,
        favorites: 0,
        comments: 0,
        byDate: new Map<string, number>(),
      };
    entry.views += row.views;
    entry.likes += row.likes;
    entry.favorites += row.favorites ?? 0;
    entry.comments += row.comments;
    entry.byDate.set(row.statDate, (entry.byDate.get(row.statDate) ?? 0) + row.views);
    byPlatform.set(row.platform, entry);
  }
  const result: ProjectMetricsMap = {};
  for (const [projectId, byPlatform] of grouped) {
    result[projectId] = Array.from(byPlatform.entries()).map(([platform, entry]) => ({
      platform,
      views: entry.views,
      likes: entry.likes,
      favorites: entry.favorites,
      comments: entry.comments,
      series: Array.from(entry.byDate.entries())
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([, views]) => views),
    }));
  }
  return result;
}
