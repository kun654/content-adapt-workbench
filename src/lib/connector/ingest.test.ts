import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { closeDatabase, getDb } from "@/lib/db";
import {
  connectorSyncBatches,
  trafficRecords,
} from "@/lib/db/schema";
import { createProject } from "@/lib/projects/service";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import { buildTrafficRecordKey } from "@/lib/traffic/keys";
import {
  getSyncOverview,
  ingestConnectorBatch,
  listSyncBatches,
  listTrafficRecords,
  matchContentProjectId,
} from "./ingest";
import {
  ConnectorValidationError,
  type ConnectorBatchPayload,
  type TrafficRecordInput,
} from "./types";
import { isHttpUrl, normalizeHttpLink } from "@/lib/shared/links";

let tempRoot: string;
const originalDb = process.env.DATABASE_PATH;

beforeAll(async () => {
  tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "workbench-connector-ingest-"));
  process.env.DATABASE_PATH = path.join(tempRoot, "workbench.db");
});

afterAll(async () => {
  await closeDatabase();
  process.env.DATABASE_PATH = originalDb;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

function makeRecord(overrides: Partial<TrafficRecordInput> = {}): TrafficRecordInput {
  return {
    statDate: "2026-12-27",
    externalId: `ext-${randomUUID()}`,
    title: "同步作品",
    link: "https://www.xiaohongshu.com/explore/abc",
    publishedAt: "2026-12-20T02:30:00.000Z",
    views: 100,
    likes: 10,
    comments: 1,
    shares: 2,
    favorites: 3,
    followerDelta: 5,
    raw: { fields: { views: "100" } },
    ...overrides,
  };
}

function makeBatch(overrides: Partial<ConnectorBatchPayload> = {}): ConnectorBatchPayload {
  return {
    batchId: randomUUID(),
    platform: "xiaohongshu",
    adapterVersion: "1.0.0",
    trigger: "manual",
    status: "succeeded",
    startedAt: "2026-12-27T01:00:00.000Z",
    finishedAt: "2026-12-27T01:00:05.000Z",
    errorKind: null,
    errorMessage: null,
    records: [],
    ...overrides,
  };
}

async function expectValidationError(input: unknown, message?: RegExp) {
  try {
    await ingestConnectorBatch(input);
    throw new Error("Expected ConnectorValidationError");
  } catch (error) {
    expect(error).toBeInstanceOf(ConnectorValidationError);
    if (message) {
      expect((error as ConnectorValidationError).message).toMatch(message);
    }
  }
}

describe("连接器 ingest 校验与落库", () => {
  it("校验平台枚举、日期、数值、链路与失败批次语义", async () => {
    const record = makeRecord();
    await expectValidationError(makeBatch({ platform: "kuaishou" as never }), /不支持的平台/);
    await expectValidationError(
      makeBatch({
        records: [{ ...record, statDate: "2026-02-30" }],
      }),
      /统计日期/,
    );
    await expectValidationError(
      makeBatch({ records: [{ ...record, views: -1 }] }),
    );
    await expectValidationError(
      makeBatch({ records: [{ ...record, views: 1.5 }] }),
    );
    await expectValidationError(
      makeBatch({ records: [{ ...record, views: 1_000_000_001 }] }),
    );
    await expectValidationError(
      makeBatch({ records: [{ ...record, link: "ftp://example.com/a" }] }),
      /http\/https/,
    );
    await expectValidationError(
      makeBatch({
        status: "failed",
        errorKind: "captcha_or_risk",
        errorMessage: "检测到验证码",
        records: [record],
      }),
      /失败批次不能包含流量记录/,
    );
    await expectValidationError(
      makeBatch({
        status: "failed",
        errorKind: "captcha_or_risk",
        errorMessage: "",
      }),
      /必须包含错误类型/,
    );
    await expectValidationError(
      makeBatch({
        status: "succeeded",
        errorKind: "network",
        errorMessage: "不该出现",
      }),
      /成功批次不应包含错误信息/,
    );
    await expectValidationError(
      makeBatch({
        status: "failed",
        errorKind: "login_required",
        errorMessage: "登录过期",
      }),
      /登录过期批次的状态应为/,
    );
    await expectValidationError(
      makeBatch({
        status: "login_required",
        errorKind: "captcha_or_risk",
        errorMessage: "错误类型不对",
      }),
      /需重新登录批次/,
    );
    await expectValidationError(
      makeBatch({
        startedAt: "2026-12-27T01:00:10.000Z",
        finishedAt: "2026-12-27T01:00:00.000Z",
      }),
      /结束时间不能早于开始时间/,
    );
  });

  it("成功批次同事务写入批次与流量记录，并按回执链接/外部标识匹配项目", async () => {
    const projectByLink = await createProject({ title: "链接匹配项目", body: "正文" });
    const receiptLink = "https://www.xiaohongshu.com/explore/abc123";
    await upsertPublishReceipt({
      projectId: projectByLink.id,
      platform: "xiaohongshu",
      status: "published",
      link: receiptLink,
    });

    const projectByExternalId = await createProject({ title: "外部标识匹配项目", body: "正文" });
    await upsertPublishReceipt({
      projectId: projectByExternalId.id,
      platform: "xiaohongshu",
      status: "published",
      link: "https://www.xiaohongshu.com/explore/receipt-token-ext",
    });

    const recordByLink = makeRecord({
      externalId: "abc123",
      link: receiptLink,
      title: "通过回执链接匹配",
    });
    const recordByExternal = makeRecord({
      externalId: "receipt-token-ext",
      link: "https://www.xiaohongshu.com/explore/another-page",
      title: "通过外部标识匹配",
    });
    const unmatched = makeRecord({
      externalId: "unmatched-ext",
      link: "https://www.xiaohongshu.com/explore/unmatched-page",
      title: "未匹配项目作品",
    });
    const batch = makeBatch({
      adapterVersion: "2.1.0",
      trigger: "scheduled",
      records: [recordByLink, recordByExternal, unmatched],
    });

    const response = await ingestConnectorBatch(batch);
    expect(response).toEqual({
      batchId: batch.batchId,
      status: "succeeded",
      recordCount: 3,
      duplicate: false,
    });

    const db = await getDb();
    const batchRow = await db
      .select()
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, batch.batchId))
      .get();
    expect(batchRow).toMatchObject({
      platform: "xiaohongshu",
      adapterVersion: "2.1.0",
      status: "succeeded",
      trigger: "scheduled",
      recordCount: 3,
      errorKind: null,
      errorMessage: null,
    });
    expect(batchRow?.startedAt.toISOString()).toBe("2026-12-27T01:00:00.000Z");
    expect(batchRow?.finishedAt?.toISOString()).toBe("2026-12-27T01:00:05.000Z");

    const records = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.batchId, batch.batchId));
    expect(records).toHaveLength(3);
    const byExternal = new Map(records.map((row) => [row.externalId, row]));
    expect(byExternal.get("abc123")?.contentProjectId).toBe(projectByLink.id);
    expect(byExternal.get("receipt-token-ext")?.contentProjectId).toBe(projectByExternalId.id);
    expect(byExternal.get("unmatched-ext")?.contentProjectId).toBeNull();
    expect(byExternal.get("unmatched-ext")).toMatchObject({
      platform: "xiaohongshu",
      title: "未匹配项目作品",
      link: "https://www.xiaohongshu.com/explore/unmatched-page",
      views: 100,
      source: "connector",
      rawJson: { fields: { views: "100" } },
    });

    const listed = await listTrafficRecords(100);
    const listedByExternal = new Map(listed.map((row) => [row.externalId, row]));
    expect(listedByExternal.get("abc123")?.projectTitle).toBe("链接匹配项目");
    expect(listedByExternal.get("receipt-token-ext")?.projectTitle).toBe("外部标识匹配项目");
    expect(listedByExternal.get("unmatched-ext")?.projectTitle).toBeNull();
  });

  it("重复 ingest 同一批次幂等，不重复写记录也不覆盖原批次内容", async () => {
    const record = makeRecord({ externalId: "idempotent-ext", views: 100 });
    const batch = makeBatch({ records: [record] });
    const first = await ingestConnectorBatch(batch);
    expect(first).toEqual({
      batchId: batch.batchId,
      status: "succeeded",
      recordCount: 1,
      duplicate: false,
    });

    const altered = {
      ...batch,
      adapterVersion: "9.9.9",
      records: [{ ...record, views: 999 }],
    };
    const second = await ingestConnectorBatch(altered);
    expect(second).toEqual({ ...first, duplicate: true });

    const db = await getDb();
    const batches = await db
      .select()
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, batch.batchId));
    expect(batches).toHaveLength(1);
    expect(batches[0].adapterVersion).toBe("1.0.0");
    const rows = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.externalId, "idempotent-ext"));
    expect(rows).toHaveLength(1);
    expect(rows[0].views).toBe(100);
  });

  it("同平台+日期+外部标识唯一键 upsert，重复同步替换数值而不累加", async () => {
    const first = makeBatch({
      records: [
        makeRecord({ externalId: "upsert-ext", views: 100, likes: 10 }),
        makeRecord({ externalId: "upsert-ext", views: 110, likes: 12 }),
      ],
    });
    const firstResponse = await ingestConnectorBatch(first);
    expect(firstResponse.recordCount).toBe(1);

    const db = await getDb();
    let rows = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.externalId, "upsert-ext"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ views: 110, likes: 12, batchId: first.batchId });

    const second = makeBatch({
      startedAt: "2026-12-28T01:00:00.000Z",
      finishedAt: "2026-12-28T01:00:05.000Z",
      records: [makeRecord({ externalId: "upsert-ext", views: 250, likes: 20 })],
    });
    const secondResponse = await ingestConnectorBatch(second);
    expect(secondResponse.recordCount).toBe(1);

    rows = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.externalId, "upsert-ext"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      views: 250,
      likes: 20,
      batchId: second.batchId,
    });
    expect(rows[0].syncedAt.toISOString()).toBe("2026-12-28T01:00:05.000Z");

    const storedBatches = await db
      .select()
      .from(connectorSyncBatches)
      .where(
        and(
          eq(connectorSyncBatches.platform, "xiaohongshu"),
          eq(connectorSyncBatches.recordCount, 1),
        ),
      );
    expect(storedBatches.length).toBeGreaterThanOrEqual(2);
  });

  it("失败批次与确认空列表批次保留旧数据，不写入空记录也不清零", async () => {
    const baseline = makeBatch({
      platform: "douyin",
      records: [
        makeRecord({
          externalId: "keep-ext",
          link: "https://creator.douyin.com/work/keep-ext",
          views: 500,
        }),
      ],
    });
    await ingestConnectorBatch(baseline);

    const failed = makeBatch({
      platform: "douyin",
      adapterVersion: "1.1.0",
      status: "failed",
      errorKind: "captcha_or_risk",
      errorMessage: "检测到验证码或风控提示",
      records: [],
    });
    const failedResponse = await ingestConnectorBatch(failed);
    expect(failedResponse).toMatchObject({ status: "failed", recordCount: 0 });

    const loginBatch = makeBatch({
      platform: "douyin",
      adapterVersion: "1.1.0",
      status: "login_required",
      errorKind: "login_required",
      errorMessage: "登录已过期",
      records: [],
    });
    await ingestConnectorBatch(loginBatch);

    const emptySuccess = makeBatch({ platform: "douyin", records: [] });
    await ingestConnectorBatch(emptySuccess);

    const db = await getDb();
    const failedRow = await db
      .select()
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, failed.batchId))
      .get();
    expect(failedRow).toMatchObject({
      status: "failed",
      errorKind: "captcha_or_risk",
      errorMessage: "检测到验证码或风控提示",
      adapterVersion: "1.1.0",
      recordCount: 0,
    });
    const loginRow = await db
      .select()
      .from(connectorSyncBatches)
      .where(eq(connectorSyncBatches.id, loginBatch.batchId))
      .get();
    expect(loginRow).toMatchObject({
      status: "login_required",
      errorKind: "login_required",
      recordCount: 0,
    });

    const rows = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.externalId, "keep-ext"));
    expect(rows).toHaveLength(1);
    expect(rows[0].views).toBe(500);

    // 失败批次即使构造了记录也不得落库
    await expectValidationError(
      makeBatch({
        platform: "douyin",
        status: "failed",
        errorKind: "network",
        errorMessage: "网络失败",
        records: [makeRecord({ externalId: "must-not-write" })],
      }),
    );
    const notWritten = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.externalId, "must-not-write"));
    expect(notWritten).toHaveLength(0);
  });

  it("概览返回各平台最近批次与上次成功时间，失败不清空上次成功时间", async () => {
    const success = makeBatch({
      platform: "wechat",
      startedAt: "2026-12-25T01:00:00.000Z",
      finishedAt: "2026-12-25T01:00:05.000Z",
      records: [],
    });
    const failure = makeBatch({
      platform: "wechat",
      status: "failed",
      errorKind: "network",
      errorMessage: "网络失败",
      startedAt: "2026-12-26T01:00:00.000Z",
      finishedAt: "2026-12-26T01:00:05.000Z",
      records: [],
    });
    await ingestConnectorBatch(success);
    await ingestConnectorBatch(failure);

    const overview = await getSyncOverview();
    expect(overview.latestByPlatform.wechat?.id).toBe(failure.batchId);
    expect(overview.lastSuccessAtByPlatform.wechat?.toISOString()).toBe(
      "2026-12-25T01:00:05.000Z",
    );
    const recent = await listSyncBatches(200);
    const wechatIds = recent.filter((batch) => batch.platform === "wechat").map((b) => b.id);
    expect(wechatIds.indexOf(failure.batchId)).toBeLessThan(wechatIds.indexOf(success.batchId));
  });
});

describe("流量记录匹配与唯一键纯函数", () => {
  it("链接规范化只接受 http/https", () => {
    expect(isHttpUrl("https://example.com/a")).toBe(true);
    expect(isHttpUrl("ftp://example.com/a")).toBe(false);
    expect(normalizeHttpLink(" https://example.com/a ")).toBe("https://example.com/a");
    expect(normalizeHttpLink("")).toBeNull();
    expect(normalizeHttpLink("javascript:alert(1)")).toBeNull();
  });

  it("按回执链接精确匹配，其次按外部标识唯一命中，歧义时返回 null", () => {
    const receipts = [
      { projectId: "p1", link: "https://example.com/explore/ext-1" },
      { projectId: "p2", link: "https://example.com/explore/ext-2?note=ext-shared" },
      { projectId: "p3", link: "https://example.com/explore/ext-shared-3" },
      { projectId: "p4", link: "https://example.com/explore/ext-shared-3" },
    ];
    expect(
      matchContentProjectId(
        { externalId: "other", link: "https://example.com/explore/ext-1" },
        receipts,
      ),
    ).toBe("p1");
    expect(
      matchContentProjectId(
        { externalId: "ext-shared", link: "https://example.com/explore/other" },
        receipts,
      ),
    ).toBe("p2");
    expect(
      matchContentProjectId(
        { externalId: "ext-shared-3", link: null },
        receipts,
      ),
    ).toBeNull();
    expect(
      matchContentProjectId({ externalId: null, link: null }, receipts),
    ).toBeNull();
  });

  it("唯一键按项目、外部标识、链接、标题优先级生成", () => {
    expect(
      buildTrafficRecordKey({
        platform: "xiaohongshu",
        statDate: "2026-12-27",
        externalId: "ext-1",
        contentProjectId: "p1",
        link: "https://example.com/a",
        title: "标题",
      }),
    ).toBe("xiaohongshu:2026-12-27:project:p1");
    expect(
      buildTrafficRecordKey({
        platform: "xiaohongshu",
        statDate: "2026-12-27",
        externalId: "ext-1",
        contentProjectId: null,
        link: "https://example.com/a",
        title: "标题",
      }),
    ).toBe("xiaohongshu:2026-12-27:ext:ext-1");
    expect(
      buildTrafficRecordKey({
        platform: "xiaohongshu",
        statDate: "2026-12-27",
        externalId: null,
        contentProjectId: "p1",
        link: "https://example.com/a",
        title: "标题",
      }),
    ).toBe("xiaohongshu:2026-12-27:project:p1");
    expect(
      buildTrafficRecordKey({
        platform: "xiaohongshu",
        statDate: "2026-12-27",
        externalId: null,
        contentProjectId: null,
        link: "https://example.com/a",
        title: "标题",
      }),
    ).toBe("xiaohongshu:2026-12-27:link:https://example.com/a");
    expect(
      buildTrafficRecordKey({
        platform: "xiaohongshu",
        statDate: "2026-12-27",
        externalId: null,
        contentProjectId: null,
        link: null,
        title: " 标题 ",
      }),
    ).toBe("xiaohongshu:2026-12-27:title:标题");
  });
});
