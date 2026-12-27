import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as exportMarkdown } from "@/app/api/reports/[reportId]/markdown/route";
import { closeDatabase, getDb } from "@/lib/db";
import {
  calendarEntries,
  connectorSyncBatches,
  contentProjects,
  publishReceipts,
  trafficRecords,
  weeklyReports,
} from "@/lib/db/schema";
import { createProject } from "@/lib/projects/service";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import { createCalendarEntry } from "@/lib/publish/schedule";
import { importCsvText } from "@/lib/traffic/service";
import {
  generateWeeklyReport,
  getWeeklyReport,
  listWeeklyReports,
} from "./service";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-report-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  const db = await getDb();
  db.delete(trafficRecords).run();
  db.delete(connectorSyncBatches).run();
  db.delete(publishReceipts).run();
  db.delete(calendarEntries).run();
  db.delete(weeklyReports).run();
  db.delete(contentProjects).run();
});

const NOW = new Date("2026-12-23T06:00:00.000Z"); // 上海时间 2026-12-23 14:00（周三）

describe("周报持久化服务", () => {
  it("汇总本周排期、回执与流量并写入 weekly_reports（manual），刷新后仍可读取与导出 Markdown", async () => {
    const project = await createProject({ title: "早起方法", body: "正文" });
    await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-22T10:00",
    });
    await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      publishedAt: "2026-12-22T11:00",
      link: "https://example.invalid/xhs/1",
    });
    // 本周内：CSV 导入一条；本周外：不应进入周报
    await importCsvText({
      text: [
        "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题,项目匹配",
        `2026-12-22,小红书,500,20,3,2,4,早起方法,${project.id}`,
        "2026-12-20,公众号,9999,1,1,1,0,上周作品,",
      ].join("\n"),
      fileName: "weekly.csv",
    });

    const report = await generateWeeklyReport({ now: NOW });
    expect(report.weekStart).toBe("2026-12-21");
    expect(report.weekEnd).toBe("2026-12-27");
    expect(report.generationMethod).toBe("manual");
    expect(report.createdAt.toISOString()).toBe(NOW.toISOString());

    expect(report.summary.publish).toMatchObject({
      scheduledCount: 1,
      publishedCount: 1,
      pendingCount: 0,
    });
    expect(report.summary.receipts).toMatchObject({
      total: 1,
      published: 1,
      partial: 0,
      pending: 0,
    });
    expect(report.summary.traffic.hasData).toBe(true);
    expect(report.summary.traffic.totals.views).toBe(500);
    expect(report.summary.traffic.sources).toEqual(["csv"]);
    expect(report.summary.traffic.topContent?.title).toBe("早起方法");
    expect(report.summary.missingPlatforms).toEqual(["wechat", "douyin", "shipinhao"]);
    expect(report.contentMarkdown).toContain("# 周报：2026-12-21 至 2026-12-27");
    expect(report.contentMarkdown).toContain("确定性汇总（manual），不调用模型");
    expect(report.contentMarkdown).toContain("早起方法");
    expect(report.contentMarkdown).toContain("https://example.invalid/xhs/1");
    expect(report.contentMarkdown).toContain("CSV 兜底导入数据");
    expect(report.contentMarkdown).not.toContain("上周作品");
    expect(report.contentMarkdown).not.toContain("9999");

    const db = await getDb();
    const stored = db.select().from(weeklyReports).all();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      id: report.id,
      weekStart: "2026-12-21",
      weekEnd: "2026-12-27",
      generationMethod: "manual",
      contentMarkdown: report.contentMarkdown,
    });
    expect(stored[0].summaryJson).toEqual(report.summary);

    const list = await listWeeklyReports();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: report.id,
      weekStart: "2026-12-21",
      weekEnd: "2026-12-27",
      generationMethod: "manual",
    });
    expect(list[0].summary.traffic.totals.views).toBe(500);

    expect(await getWeeklyReport(report.id)).toEqual(report);
    expect(await getWeeklyReport("missing-id")).toBeNull();

    const response = await exportMarkdown(
      new Request(`http://127.0.0.1/api/reports/${report.id}/markdown`),
      { params: Promise.resolve({ reportId: report.id }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="weekly-report-2026-12-21-2026-12-27.md"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe(report.contentMarkdown);

    const missingResponse = await exportMarkdown(
      new Request("http://127.0.0.1/api/reports/missing/markdown"),
      { params: Promise.resolve({ reportId: "missing" }) },
    );
    expect(missingResponse.status).toBe(404);

    // 模拟刷新/重新打开数据库后仍可读取
    await closeDatabase();
    const afterReopen = await getWeeklyReport(report.id);
    expect(afterReopen?.contentMarkdown).toBe(report.contentMarkdown);
  });

  it("相同数据重复生成得到相同确定性 Markdown 与汇总，但各自保存一条记录", async () => {
    await createProject({ title: "确定性项目", body: "正文" });
    const first = await generateWeeklyReport({ now: NOW });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await generateWeeklyReport({
      now: new Date(NOW.getTime() + 60_000),
    });

    expect(second.id).not.toBe(first.id);
    expect(second.contentMarkdown).toBe(first.contentMarkdown);
    expect(second.summary).toEqual(first.summary);
    expect(second.createdAt.getTime()).toBeGreaterThan(first.createdAt.getTime());

    const list = await listWeeklyReports();
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(second.id);
    expect(list.map((item) => item.id)).toContain(first.id);
  });

  it("空数据周报明确说明无流量数据且不编造数字，并按 Asia/Shanghai 归属周区间", async () => {
    const empty = await generateWeeklyReport({ now: NOW });
    expect(empty.summary.traffic.hasData).toBe(false);
    expect(empty.summary.traffic.recordCount).toBe(0);
    expect(empty.summary.traffic.topContent).toBeNull();
    expect(empty.summary.missingPlatforms).toEqual([
      "xiaohongshu",
      "wechat",
      "douyin",
      "shipinhao",
    ]);
    expect(empty.summary.publish.scheduledCount).toBe(0);
    expect(empty.summary.receipts.total).toBe(0);
    expect(empty.contentMarkdown).toContain(
      "本周四个平台均无流量数据，无法给出播放、互动与涨粉数字。",
    );
    expect(empty.contentMarkdown).toContain("本周暂无流量数据，无法评选表现最好的内容。");
    expect(empty.contentMarkdown).not.toMatch(/合计：播放\/阅读 \d+/);
    expect(empty.contentMarkdown).not.toContain("数据来源：连接器");
    expect(empty.contentMarkdown).not.toContain("数据来源：CSV");
    expect(empty.contentMarkdown).not.toContain("数据来源：演示数据");

    // UTC 周日 16:30 已是上海时间周一 00:30，应归入下一周
    const boundaryNow = new Date("2026-12-27T16:30:00.000Z");
    const boundary = await generateWeeklyReport({ now: boundaryNow });
    expect(boundary.weekStart).toBe("2026-12-28");
    expect(boundary.weekEnd).toBe("2027-01-03");
    expect(boundary.createdAt.toISOString()).toBe(boundaryNow.toISOString());
  });
});
