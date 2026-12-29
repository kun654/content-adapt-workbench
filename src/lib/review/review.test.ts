import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingestConnectorComments } from "@/lib/comments";
import type { CommentInsightsSnapshot } from "@/lib/comments/types";
import { initializeVariant, listVariants } from "@/lib/content/service";
import { getDb } from "@/lib/db";
import {
  connectorCommentBatches,
  connectorComments,
  connectorSyncBatches,
  contentProjects,
  inspirationItems,
  projectReviewAdvice,
  trafficRecords,
} from "@/lib/db/schema";
import { createProject } from "@/lib/projects/service";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import { createCalendarEntry } from "@/lib/publish/schedule";
import {
  convertInspirationToProject,
  createInspirationItem,
} from "@/lib/research";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { summarizeTraffic } from "@/lib/traffic/summary";
import { importCsvText } from "@/lib/traffic/service";
import type { TrafficSummaryRecord } from "@/lib/traffic/types";
import { buildProjectReview, type ProjectReviewBuildInput } from "./build";
import { getProjectReview, saveProjectReviewAdvice } from "./service";
import { ReviewNotFoundError, ReviewValidationError } from "./types";

const NOW = new Date("2026-12-30T06:00:00.000Z");

function trafficRecord(
  overrides: Partial<TrafficSummaryRecord> = {},
): TrafficSummaryRecord {
  return {
    statDate: "2026-12-29",
    platform: "xiaohongshu",
    contentProjectId: "project-1",
    externalId: null,
    title: "作品一",
    link: null,
    views: 100,
    likes: 5,
    comments: 1,
    shares: 1,
    favorites: 0,
    followerDelta: 2,
    source: "csv",
    syncedAt: "2026-12-29T08:00:00.000Z",
    ...overrides,
  };
}

function trafficSummary(records: TrafficSummaryRecord[]) {
  const dates = records.map((record) => record.statDate).sort();
  return summarizeTraffic(records, {
    startKey: dates[0],
    endKey: dates[dates.length - 1],
  });
}

function insightItem(
  category: "question" | "objection" | "demand" | "topic",
  platform: "xiaohongshu" | "wechat" | "douyin" | "shipinhao",
  count: number,
  title = "《作品》相关洞察",
) {
  return {
    key: `${category}:${platform}:work-1`,
    category,
    title,
    summary: "规则洞察摘要",
    count,
    platform,
    workExternalId: "work-1",
    workTitle: "作品",
    examples: [],
  };
}

function insightSnapshot(
  overrides: Partial<CommentInsightsSnapshot> = {},
): CommentInsightsSnapshot {
  return {
    algorithmVersion: "rules-v1",
    commentCount: 4,
    platforms: ["xiaohongshu"],
    generatedAt: NOW.toISOString(),
    questions: [insightItem("question", "xiaohongshu", 2)],
    objections: [insightItem("objection", "xiaohongshu", 1)],
    demands: [insightItem("demand", "xiaohongshu", 1)],
    topicSuggestions: [insightItem("topic", "xiaohongshu", 4, "围绕《作品》制作答疑或教程")],
    ...overrides,
  };
}

function baseInput(
  overrides: Partial<ProjectReviewBuildInput> = {},
): ProjectReviewBuildInput {
  return {
    project: { id: "project-1", title: "复盘项目", status: "draft" },
    variants: [],
    scheduleEntries: [],
    receipts: [],
    traffic: null,
    comments: [],
    commentInsights: null,
    inspirations: [],
    now: NOW,
    ...overrides,
  };
}

describe("buildProjectReview 确定性复盘纯函数", () => {
  it("无任何数据时 hasAnyData=false、不生成建议、不把流量按 0 计", () => {
    const review = buildProjectReview(baseInput());
    expect(review.hasAnyData).toBe(false);
    expect(review.platforms).toEqual([]);
    expect(review.suggestions).toEqual([]);
    expect(review.summary.join("\n")).toContain("暂无");
    expect(review.notes.join("\n")).toContain("确定性规则生成");
    expect(review.generatedAt).toBe(NOW.toISOString());
    expect(review.dataSources.traffic.recordCount).toBe(0);
  });

  it("仅部分平台有信号时只列出该平台，未同步流量标记为 null 并提示不按 0 计", () => {
    const review = buildProjectReview(
      baseInput({
        receipts: [
          {
            platform: "xiaohongshu",
            status: "pending",
            publishedAt: null,
            link: null,
            source: "manual",
            updatedAt: null,
          },
        ],
        scheduleEntries: [
          { platform: "xiaohongshu", scheduledAt: new Date("2026-12-31T10:00:00.000Z") },
        ],
        commentInsights: null,
      }),
    );
    expect(review.hasAnyData).toBe(true);
    expect(review.platforms.map((platform) => platform.platform)).toEqual(["xiaohongshu"]);
    const xhs = review.platforms[0];
    expect(xhs.traffic).toBeNull();
    expect(xhs.schedule).toMatchObject({ count: 1 });
    expect(xhs.comments.count).toBe(0);
    expect(review.summary.join("\n")).toContain("未同步流量数据（不按 0 计）");
    expect(review.notes.join("\n")).toContain("未同步流量数据");
    expect(review.suggestions.map((item) => item.id)).toContain("xiaohongshu:missing-receipt");
    expect(review.summary.join("\n")).not.toContain("0 播放");
  });

  it("多平台聚合：回执/流量/评论洞察/检查摘要与规则建议有序生成", () => {
    const records = [
      trafficRecord({
        platform: "xiaohongshu",
        contentProjectId: "project-1",
        views: 100,
        likes: 5,
        comments: 1,
        shares: 1,
        favorites: 0,
      }),
      trafficRecord({
        platform: "douyin",
        contentProjectId: "project-1",
        views: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        favorites: 0,
        followerDelta: 0,
      }),
      trafficRecord({
        platform: "shipinhao",
        contentProjectId: "project-1",
        views: 50,
        likes: 0,
        comments: 0,
        shares: 0,
        favorites: 0,
        followerDelta: 0,
      }),
    ];
    const review = buildProjectReview(
      baseInput({
        variants: [
          {
            platform: "wechat",
            selectedTitle: "公众号标题",
            status: "draft",
            batch: 2,
            updatedAt: new Date("2026-12-29T01:00:00.000Z"),
            check: {
              specHardCount: 2,
              specWarningCount: 1,
              complianceHighCount: 1,
              complianceHitCount: 3,
            },
          },
          {
            platform: "douyin",
            selectedTitle: "抖音标题",
            status: "saved",
            batch: 1,
            updatedAt: new Date("2026-12-29T01:00:00.000Z"),
            check: {
              specHardCount: 0,
              specWarningCount: 0,
              complianceHighCount: 0,
              complianceHitCount: 1,
            },
          },
          {
            platform: "shipinhao",
            selectedTitle: "视频号标题",
            status: "saved",
            batch: 1,
            updatedAt: new Date("2026-12-29T01:00:00.000Z"),
            check: {
              specHardCount: 0,
              specWarningCount: 0,
              complianceHighCount: 0,
              complianceHitCount: 0,
            },
          },
        ],
        scheduleEntries: [
          { platform: "wechat", scheduledAt: new Date("2026-12-31T10:00:00.000Z") },
        ],
        receipts: [
          {
            platform: "xiaohongshu",
            status: "published",
            publishedAt: new Date("2026-12-28T10:00:00.000Z"),
            link: "https://www.xiaohongshu.com/explore/work-1",
            source: "manual",
            updatedAt: new Date("2026-12-28T10:05:00.000Z"),
          },
          {
            platform: "douyin",
            status: "pending",
            publishedAt: null,
            link: null,
            source: "manual",
            updatedAt: null,
          },
          {
            platform: "shipinhao",
            status: "published",
            publishedAt: new Date("2026-12-28T11:00:00.000Z"),
            link: null,
            source: "manual",
            updatedAt: new Date("2026-12-28T11:00:00.000Z"),
          },
        ],
        traffic: trafficSummary(records),
        comments: [
          { platform: "xiaohongshu" },
          { platform: "xiaohongshu" },
          { platform: "xiaohongshu" },
          { platform: "xiaohongshu" },
        ],
        commentInsights: insightSnapshot(),
        inspirations: [
          { id: "insp-1", title: "灵感来源一", sourceType: "manual", status: "converted" },
        ],
      }),
    );

    expect(review.hasAnyData).toBe(true);
    expect(review.platforms.map((platform) => platform.platform)).toEqual([
      "xiaohongshu",
      "wechat",
      "douyin",
      "shipinhao",
    ]);
    const xhs = review.platforms.find((item) => item.platform === "xiaohongshu")!;
    expect(xhs.variant).toBeNull();
    expect(xhs.traffic).toMatchObject({
      views: 100,
      interactions: 7,
      followerDelta: 2,
      recordCount: 1,
      latestStatDate: "2026-12-29",
    });
    expect(xhs.comments).toEqual({
      count: 4,
      questionCount: 2,
      objectionCount: 1,
      demandCount: 1,
      topicTitles: ["围绕《作品》制作答疑或教程"],
    });
    const wechat = review.platforms.find((item) => item.platform === "wechat")!;
    expect(wechat.traffic).toBeNull();
    expect(wechat.variant).toMatchObject({
      selectedTitle: "公众号标题",
      specHardCount: 2,
      complianceHighCount: 1,
      complianceHitCount: 3,
    });
    const douyin = review.platforms.find((item) => item.platform === "douyin")!;
    expect(douyin.traffic?.views).toBe(0);
    expect(douyin.traffic?.interactions).toBe(0);
    const shipinhao = review.platforms.find((item) => item.platform === "shipinhao")!;
    expect(shipinhao.traffic).toMatchObject({ views: 50, interactions: 0 });

    const ids = review.suggestions.map((item) => item.id);
    expect(ids).toEqual([
      "xiaohongshu:missing-variant",
      "xiaohongshu:top-performance",
      "xiaohongshu:comments-question",
      "xiaohongshu:comments-objection",
      "xiaohongshu:comments-demand",
      "wechat:spec-hard",
      "wechat:compliance-high",
      "wechat:missing-receipt",
      "douyin:missing-receipt",
      "douyin:traffic-zero",
      "shipinhao:no-interaction",
      "all:status-draft",
    ]);
    const topSuggestion = review.suggestions.find((item) => item.id === "xiaohongshu:top-performance")!;
    expect(topSuggestion.platform).toBe("xiaohongshu");
    expect(topSuggestion.kind).toBe("reuse");
    expect(review.suggestions.find((item) => item.id === "shipinhao:no-interaction")?.kind).toBe(
      "revise",
    );
    expect(review.summary.join("\n")).toContain("小红书");
    expect(review.summary.join("\n")).toContain("流量：未同步流量数据（不按 0 计）");
    expect(review.inspirations).toEqual([
      { id: "insp-1", title: "灵感来源一", sourceType: "manual", status: "converted" },
    ]);
    expect(review.dataSources).toMatchObject({
      traffic: { recordCount: 3, latestStatDate: "2026-12-29" },
      comments: { count: 4, algorithmVersion: "rules-v1" },
      rulesVersion: "review-rules-v1",
    });
  });

  it("全部已发布且有流量时给出整理复盘归档建议，已发布项目不再提示草稿状态", () => {
    const review = buildProjectReview(
      baseInput({
        project: { id: "project-1", title: "已发布项目", status: "published" },
        variants: [
          {
            platform: "xiaohongshu",
            selectedTitle: "标题",
            status: "saved",
            batch: 1,
            updatedAt: new Date("2026-12-29T01:00:00.000Z"),
            check: {
              specHardCount: 0,
              specWarningCount: 0,
              complianceHighCount: 0,
              complianceHitCount: 0,
            },
          },
        ],
        receipts: [
          {
            platform: "xiaohongshu",
            status: "published",
            publishedAt: new Date("2026-12-28T10:00:00.000Z"),
            link: "https://www.xiaohongshu.com/explore/work-1",
            source: "connector",
            updatedAt: new Date("2026-12-28T10:05:00.000Z"),
          },
        ],
        traffic: trafficSummary([trafficRecord({ views: 100, likes: 5 })]),
      }),
    );
    const ids = review.suggestions.map((item) => item.id);
    expect(ids).toContain("all:archive");
    expect(ids).not.toContain("all:status-draft");
    expect(review.suggestions.find((item) => item.id === "all:archive")).toMatchObject({
      platform: "all",
      kind: "archive",
    });
    expect(review.notes.join("\n")).toContain("暂无关联到该项目的评论");
  });
});

describe("getProjectReview 服务聚合与 AI 建议留存", () => {
  let testDb: TestDatabase;

  beforeAll(async () => {
    testDb = await setupTestDatabase("workbench-review-");
  });

  afterAll(async () => {
    await testDb.cleanup();
  });

  beforeEach(async () => {
    const db = await getDb();
    db.delete(projectReviewAdvice).run();
    db.delete(connectorComments).run();
    db.delete(connectorCommentBatches).run();
    db.delete(trafficRecords).run();
    db.delete(connectorSyncBatches).run();
    db.delete(inspirationItems).run();
    db.delete(contentProjects).run();
  });

  async function seedProjectWithData(title = "复盘项目") {
    const project = await createProject({ title, body: "这是项目正文内容。" });
    await initializeVariant({ projectId: project.id, platform: "xiaohongshu", mode: "master" });
    await createCalendarEntry({
      projectId: project.id,
      platform: "xiaohongshu",
      scheduledAt: "2026-12-31T10:00",
    });
    await upsertPublishReceipt({
      projectId: project.id,
      platform: "xiaohongshu",
      status: "published",
      publishedAt: "2026-12-28T10:00",
      link: "https://www.xiaohongshu.com/explore/work-1",
    });
    await importCsvText({
      text: [
        "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题,项目匹配",
        `2026-12-29,小红书,500,10,2,1,3,作品一,${project.id}`,
      ].join("\n"),
      fileName: "review.csv",
      now: new Date("2026-12-29T08:00:00.000Z"),
    });
    const comment = (commentId: string, content: string) => ({
      commentId,
      workExternalId: "work-1",
      workTitle: "作品一",
      authorName: "用户A",
      content,
      likeCount: 1,
      replyCount: 0,
      commentedAt: "2026-12-29T01:00:00.000Z",
      raw: null,
    });
    await ingestConnectorComments({
      batchId: "00000000-0000-4000-8000-000000000010",
      platform: "xiaohongshu",
      adapterVersion: "1.1.0",
      trigger: "manual",
      status: "succeeded",
      startedAt: "2026-12-29T01:00:00.000Z",
      finishedAt: "2026-12-29T01:00:05.000Z",
      errorKind: null,
      errorMessage: null,
      comments: [
        comment("c-1", "请问适合新手吗？"),
        comment("c-2", "不同意，这个价格太贵了"),
        comment("c-3", "希望出续集教程"),
      ],
    });
    return project;
  }

  it("校验项目 ID 并区分参数错误与项目不存在", async () => {
    await expect(getProjectReview("not-a-uuid")).rejects.toBeInstanceOf(
      ReviewValidationError,
    );
    await expect(
      getProjectReview("00000000-0000-4000-8000-000000000000"),
    ).rejects.toBeInstanceOf(ReviewNotFoundError);
  });

  it("聚合真实项目数据：版本检查、排期、回执、关联流量、评论洞察与灵感来源", async () => {
    const project = await seedProjectWithData();
    const variant = (await listVariants(project.id))[0];
    expect(variant?.selectedTitleIndex).toBe(0);

    const review = await getProjectReview(project.id, NOW);
    expect(review.project).toMatchObject({
      id: project.id,
      title: "复盘项目",
      status: "draft",
      statusLabel: "草稿",
    });
    expect(review.hasAnyData).toBe(true);
    const xhs = review.platforms.find((item) => item.platform === "xiaohongshu")!;
    expect(xhs.variant).toMatchObject({
      selectedTitle: "复盘项目",
      batch: 1,
    });
    expect(xhs.variant?.specHardCount).toBeGreaterThanOrEqual(0);
    expect(xhs.variant?.complianceHighCount).toBeGreaterThanOrEqual(0);
    expect(xhs.schedule).toEqual({
      count: 1,
      latestScheduledAt: "2026-12-31T02:00:00.000Z",
    });
    expect(xhs.receipt).toMatchObject({
      status: "published",
      link: "https://www.xiaohongshu.com/explore/work-1",
      source: "manual",
    });
    expect(xhs.traffic).toMatchObject({
      recordCount: 1,
      views: 500,
      likes: 10,
      comments: 2,
      shares: 1,
      interactions: 13,
      followerDelta: 3,
      sources: ["csv"],
      latestStatDate: "2026-12-29",
    });
    expect(xhs.comments).toMatchObject({
      count: 3,
      questionCount: 1,
      objectionCount: 1,
      demandCount: 1,
    });
    expect(xhs.comments.topicTitles.length).toBeGreaterThan(0);
    expect(review.platforms.map((item) => item.platform)).toEqual(["xiaohongshu"]);
    expect(review.suggestions.map((item) => item.id)).toContain("xiaohongshu:top-performance");
    expect(review.suggestions.map((item) => item.id)).toContain("all:status-draft");
    expect(review.dataSources).toMatchObject({
      traffic: { recordCount: 1, latestStatDate: "2026-12-29" },
      comments: { count: 3, algorithmVersion: "rules-v1" },
      rulesVersion: "review-rules-v1",
    });
    expect(review.aiAdvice).toBeNull();

    const db = await getDb();
    const item = createInspirationItem(db, {
      title: "由灵感转出的项目",
      summary: "灵感摘要",
      sourceType: "manual",
    });
    const converted = convertInspirationToProject(db, item.id);
    const convertedReview = await getProjectReview(converted.projectId, NOW);
    expect(convertedReview.hasAnyData).toBe(false);
    expect(convertedReview.inspirations).toEqual([
      {
        id: item.id,
        title: "由灵感转出的项目",
        sourceType: "manual",
        status: "converted",
      },
    ]);
  });

  it("saved AI 建议按项目唯一 upsert，刷新读取时保留且无数据时不再展示旧建议", async () => {
    const project = await seedProjectWithData("AI 建议项目");
    const db = await getDb();
    saveProjectReviewAdvice(db, {
      projectId: project.id,
      narrative: "第一次复盘叙述",
      suggestions: ["第一次建议"],
      model: "fake-model",
      generatedAt: NOW,
    });
    const secondTime = new Date("2026-12-30T07:00:00.000Z");
    saveProjectReviewAdvice(db, {
      projectId: project.id,
      narrative: "第二次复盘叙述",
      suggestions: ["第二次建议一", "第二次建议二"],
      model: "fake-model",
      generatedAt: secondTime,
    });
    expect(db.select().from(projectReviewAdvice).all()).toHaveLength(1);

    const review = await getProjectReview(project.id, NOW);
    expect(review.aiAdvice).toEqual({
      narrative: "第二次复盘叙述",
      suggestions: ["第二次建议一", "第二次建议二"],
      model: "fake-model",
      generatedAt: secondTime.toISOString(),
    });

    db.delete(trafficRecords).run();
    db.delete(connectorComments).run();
    db.delete(contentProjects).run();
    const emptyProject = await createProject({ title: "空项目", body: "正文" });
    saveProjectReviewAdvice(db, {
      projectId: emptyProject.id,
      narrative: "不应展示",
      suggestions: ["不应展示"],
      model: "fake-model",
      generatedAt: NOW,
    });
    const emptyReview = await getProjectReview(emptyProject.id, NOW);
    expect(emptyReview.hasAnyData).toBe(false);
    expect(emptyReview.aiAdvice).toBeNull();
  });
});
