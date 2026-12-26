import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const nowMs = sql`(unixepoch() * 1000)`;

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    // 预留：未来关联的平台账号（如小红书/公众号/抖音/视频号），当前不采集、不展示
    platform: text("platform").notNull(),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("accounts_platform_idx").on(table.platform)],
);

export const contentProjects = sqliteTable(
  "content_projects",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status").notNull().default("draft"),
    // 预留：未来关联平台账号与平台数据指标（播放/互动等），当前不读写
    accountId: text("account_id").references(() => accounts.id, { onDelete: "set null" }),
    platformMetrics: text("platform_metrics", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(nowMs),
  },
  (table) => [index("content_projects_updated_at_idx").on(table.updatedAt)],
);
