import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDatabase, getDb } from "@/lib/db";
import {
  calendarEntries,
  connectorSyncBatches,
  contentProjects,
  publishReceipts,
  trafficRecords,
  weeklyReports,
} from "@/lib/db/schema";
import { ingestConnectorBatch, listSyncBatches } from "@/lib/connector/ingest";
import type { ConnectorBatchPayload } from "@/lib/connector/types";
import { createProject } from "@/lib/projects/service";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import {
  deleteCsvBatch,
  getDashboardTraffic,
  getPlatformDataSources,
  getRecentDateRange,
  importCsvText,
  listCsvBatches,
  loadDemoTraffic,
  parseTrafficRangeDays,
  previewCsvImport,
} from "./service";
import { buildTrafficRecordKey } from "./keys";
import {
  CsvImportError,
  TrafficNotFoundError,
  type CsvMappingInput,
} from "./types";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-traffic-"));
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

function connectorBatch(overrides: Partial<ConnectorBatchPayload> = {}): ConnectorBatchPayload {
  return {
    batchId: randomUUID(),
    platform: "xiaohongshu",
    adapterVersion: "1.0.0",
    trigger: "manual",
    status: "succeeded",
    startedAt: "2026-12-26T01:00:00.000Z",
    finishedAt: "2026-12-26T01:00:05.000Z",
    errorKind: null,
    errorMessage: null,
    records: [],
    ...overrides,
  };
}

const CSV_HEADER = "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题,项目匹配";

describe("CSV 兜底导入与批次服务", () => {
  it("预览映射、校验错误行、写入 source=csv 与批次 ID，并按统一去重键 upsert", async () => {
    const project = await createProject({ title: "早起方法", body: "正文" });
    const text = [
      CSV_HEADER,
      "2026-12-27,小红书,500,10,2,1,3,CSV作品,早起方法",
      "2026-12-27,小红书,520,12,2,1,3,CSV作品,早起方法",
      `2026-12-27,公众号,800,30,5,4,-2,公众号作品,${project.id}`,
      "2026-13-01,抖音,100,1,1,1,0,日期错误,未知项目",
    ].join("\n");

    const preview = await previewCsvImport({ text, fileName: "traffic.csv" });
    expect(preview.mapping).not.toBeNull();
    expect(preview.totalRows).toBe(4);
    expect(preview.validRows).toHaveLength(3);
    expect(preview.errorRows).toHaveLength(1);
    expect(preview.errorRows[0].rowNumber).toBe(5);
    expect(preview.errorRows[0].messages.join("")).toContain("日期格式应为 YYYY-MM-DD");

    const result = await importCsvText({
      text,
      fileName: "traffic.csv",
      now: new Date("2026-12-27T06:00:00.000Z"),
    });
    expect(result.importedCount).toBe(2);
    expect(result.dedupedCount).toBe(1);
    expect(result.validRowCount).toBe(3);
    expect(result.errorRows).toHaveLength(1);
    expect(result.batches).toHaveLength(2);
    expect(result.batches.map((batch) => batch.platform).sort()).toEqual([
      "wechat",
      "xiaohongshu",
    ]);

    const db = await getDb();
    const rows = db.select().from(trafficRecords).all();
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.source === "csv")).toBe(true);
    expect(rows.every((row) => row.batchId !== null)).toBe(true);

    const xhs = rows.find((row) => row.platform === "xiaohongshu");
    expect(xhs).toMatchObject({
      statDate: "2026-12-27",
      title: "CSV作品",
      contentProjectId: project.id,
      views: 520,
      likes: 12,
      followerDelta: 3,
      source: "csv",
    });
    expect(xhs?.recordKey).toBe(
      buildTrafficRecordKey({
        platform: "xiaohongshu",
        statDate: "2026-12-27",
        externalId: null,
        contentProjectId: project.id,
        link: null,
        title: "CSV作品",
      }),
    );
    expect(xhs?.rawJson).toMatchObject({ csv: { fileName: "traffic.csv" } });

    const batches = await listCsvBatches();
    expect(batches).toHaveLength(2);
    expect(batches.every((batch) => batch.recordCount === 1)).toBe(true);
    // CSV 批次不出现在连接器同步批次列表中
    expect(await listSyncBatches()).toEqual([]);

    // 再次导入相同 CSV：同一去重键覆盖更新，不新增记录，旧批次记录数归零
    const second = await importCsvText({
      text,
      fileName: "traffic.csv",
      now: new Date("2026-12-27T07:00:00.000Z"),
    });
    expect(second.importedCount).toBe(2);
    expect(second.dedupedCount).toBe(3);
    const dbRowsAfter = db.select().from(trafficRecords).all();
    expect(dbRowsAfter).toHaveLength(2);

    const allBatches = await listCsvBatches();
    expect(allBatches).toHaveLength(4);
    expect(allBatches.filter((batch) => batch.recordCount === 0)).toHaveLength(2);
    const latestXhsBatch = second.batches.find((batch) => batch.platform === "xiaohongshu");
    const deleted = await deleteCsvBatch(latestXhsBatch!.id);
    expect(deleted.deletedRecords).toBe(1);
    expect(db.select().from(trafficRecords).all()).toHaveLength(1);
    await expect(deleteCsvBatch(latestXhsBatch!.id)).rejects.toBeInstanceOf(
      TrafficNotFoundError,
    );
  });

  it("与连接器使用同一去重键：CSV 导入可覆盖同键连接器记录，但不会混入连接器批次列表", async () => {
    const ingest = await ingestConnectorBatch(
      connectorBatch({
        records: [
          {
            statDate: "2026-12-26",
            externalId: null,
            title: "同名作品",
            link: null,
            publishedAt: null,
            views: 100,
            likes: 1,
            comments: 1,
            shares: 1,
            favorites: 1,
            followerDelta: 1,
            raw: null,
          },
        ],
      }),
    );
    expect(ingest.recordCount).toBe(1);

    const text = [
      "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题",
      "2026-12-26,小红书,777,7,7,7,7,同名作品",
    ].join("\n");
    const result = await importCsvText({ text, fileName: "same-key.csv" });
    expect(result.importedCount).toBe(1);
    expect(result.dedupedCount).toBe(1);

    const db = await getDb();
    const rows = db.select().from(trafficRecords).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      recordKey: "xiaohongshu:2026-12-26:title:同名作品",
      views: 777,
      source: "csv",
      batchId: result.batches[0].id,
    });

    // 连接器批次查询只返回连接器自己的批次；清除 CSV 批次不会误删连接器批次
    expect(await listSyncBatches()).toHaveLength(1);
    const connectorBatchId = ingest.batchId;
    await expect(deleteCsvBatch(connectorBatchId)).rejects.toBeInstanceOf(
      TrafficNotFoundError,
    );
    const connectorRows = db
      .select()
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, connectorBatchId))
      .all();
    expect(connectorRows).toHaveLength(1);
  });

  it("连接器记录匹配到内容项目后，CSV 按同一项目导入会覆盖同键记录而不是重复累加", async () => {
    const project = await createProject({ title: "跨来源项目", body: "正文" });
    await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      publishedAt: "2026-12-26T11:00",
      link: "https://example.invalid/xhs/work-1",
    });
    await ingestConnectorBatch(
      connectorBatch({
        records: [
          {
            statDate: "2026-12-26",
            externalId: "work-1",
            title: "连接器作品",
            link: "https://example.invalid/xhs/work-1",
            publishedAt: "2026-12-26T10:00:00.000Z",
            views: 100,
            likes: 1,
            comments: 1,
            shares: 1,
            favorites: 1,
            followerDelta: 1,
            raw: null,
          },
        ],
      }),
    );

    const text = [
      "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题,项目匹配",
      "2026-12-26,小红书,777,7,7,7,7,CSV 作品,跨来源项目",
    ].join("\n");
    const result = await importCsvText({ text, fileName: "cross-source.csv" });
    expect(result.importedCount).toBe(1);
    expect(result.dedupedCount).toBe(1);

    const db = await getDb();
    const rows = db.select().from(trafficRecords).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      recordKey: `xiaohongshu:2026-12-26:project:${project.id}`,
      contentProjectId: project.id,
      views: 777,
      source: "csv",
    });
  });

  it("无有效行或缺少必填映射时拒绝导入，并可指定自定义列映射", async () => {
    const allError = [
      "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化",
      "bad-date,xiaohongshu,1,1,1,1,1",
    ].join("\n");
    await expect(importCsvText({ text: allError, fileName: "bad.csv" })).rejects.toBeInstanceOf(
      CsvImportError,
    );

    const text = [
      "col_a,col_b,col_c,col_d,col_e,col_f,col_g",
      "2026-12-27,wechat,300,3,2,1,0",
    ].join("\n");
    const mapping: CsvMappingInput = {
      date: 0,
      platform: 1,
      views: 2,
      likes: 3,
      comments: 4,
      shares: 5,
      followerDelta: 6,
    };
    await expect(importCsvText({ text, fileName: "custom.csv" })).rejects.toBeInstanceOf(
      CsvImportError,
    );
    const result = await importCsvText({ text, fileName: "custom.csv", rawMapping: mapping });
    expect(result.importedCount).toBe(1);
    expect(result.batches[0].platform).toBe("wechat");
  });
});

describe("演示数据与数据源概览", () => {
  it("生成 4 平台 × 近 7 天确定性演示记录，重复加载替换不累加且保留其他来源", async () => {
    await ingestConnectorBatch(
      connectorBatch({
        records: [
          {
            statDate: "2026-12-27",
            externalId: "conn-1",
            title: "连接器作品",
            link: null,
            publishedAt: null,
            views: 100,
            likes: 10,
            comments: 1,
            shares: 1,
            favorites: 1,
            followerDelta: 1,
            raw: null,
          },
        ],
      }),
    );

    const now = new Date("2026-12-27T06:00:00.000Z");
    const first = await loadDemoTraffic(now);
    expect(first).toEqual({ recordCount: 28, platforms: 4, days: 7 });

    const db = await getDb();
    const demoRows = db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.source, "demo"))
      .all();
    expect(demoRows).toHaveLength(28);
    expect(new Set(demoRows.map((row) => row.statDate))).toEqual(
      new Set([
        "2026-12-21",
        "2026-12-22",
        "2026-12-23",
        "2026-12-24",
        "2026-12-25",
        "2026-12-26",
        "2026-12-27",
      ]),
    );
    const todayXhs = demoRows.find(
      (row) => row.platform === "xiaohongshu" && row.statDate === "2026-12-27",
    );
    expect(todayXhs).toMatchObject({
      title: "小红书演示作品",
      externalId: "demo-xiaohongshu-1",
      views: 2460,
      likes: 162,
      comments: 30,
      shares: 15,
      favorites: 60,
      followerDelta: 6,
      source: "demo",
      batchId: null,
    });

    const summary = await getDashboardTraffic(7, now);
    expect(summary.hasData).toBe(true);
    expect(summary.sources).toEqual(["connector", "demo"]);
    expect(summary.totals.views).toBe(10040 + 100);
    expect(summary.totals.followerDelta).toBe(171 + 1);
    expect(summary.byPlatform.find((item) => item.platform === "xiaohongshu")).toMatchObject({
      sources: ["connector", "demo"],
      views: 2560,
      recordCount: 8,
      latestStatDate: "2026-12-27",
    });

    // 重复加载：替换演示数据，数值不变，不累加，不动连接器记录
    await loadDemoTraffic(now);
    const summaryAgain = await getDashboardTraffic(7, now);
    expect(summaryAgain.totals.views).toBe(summary.totals.views);
    expect(summaryAgain.recordCount).toBe(summary.recordCount);
    expect(summaryAgain.byPlatform.find((item) => item.platform === "xiaohongshu")?.recordCount).toBe(8);

    const dataSources = await getPlatformDataSources();
    expect(dataSources).toHaveLength(4);
    expect(dataSources.find((item) => item.platform === "xiaohongshu")).toMatchObject({
      sources: ["connector", "demo"],
      recordCount: 8,
      latestStatDate: "2026-12-27",
    });
    expect(dataSources.find((item) => item.platform === "wechat")).toMatchObject({
      sources: ["demo"],
      recordCount: 7,
    });
  });

  it("空数据源返回 4 个平台且无来源，日期区间解析近 7/30 天", async () => {
    const dataSources = await getPlatformDataSources();
    expect(dataSources.map((item) => item.platform)).toEqual([
      "xiaohongshu",
      "wechat",
      "douyin",
      "shipinhao",
    ]);
    expect(
      dataSources.every((item) => item.sources.length === 0 && item.recordCount === 0),
    ).toBe(true);

    const now = new Date("2026-12-27T06:00:00.000Z");
    expect(getRecentDateRange(7, now)).toEqual({
      startKey: "2026-12-21",
      endKey: "2026-12-27",
    });
    expect(getRecentDateRange(30, now)).toEqual({
      startKey: "2026-11-28",
      endKey: "2026-12-27",
    });
    expect(parseTrafficRangeDays("30")).toBe(30);
    expect(parseTrafficRangeDays(7)).toBe(7);
    expect(parseTrafficRangeDays("invalid")).toBe(7);

    const empty = await getDashboardTraffic(7, now);
    expect(empty.hasData).toBe(false);
    expect(empty.missingPlatforms).toEqual([
      "xiaohongshu",
      "wechat",
      "douyin",
      "shipinhao",
    ]);
  });
});
