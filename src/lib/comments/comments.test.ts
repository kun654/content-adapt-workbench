import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  buildCommentInsights,
  classifyComment,
  clearComments,
  convertCommentInsightToInspiration,
  deleteComment,
  generateAndSaveCommentInsights,
  getCommentInsights,
  ingestConnectorComments,
  listCommentBatches,
  listComments,
  type CommentBatchPayload,
  type CommentInput,
} from "@/lib/comments";
import { CommentsError } from "@/lib/comments/errors";
import { ConnectorValidationError } from "@/lib/connector/types";
import {
  commentInsights,
  connectorCommentBatches,
  connectorComments,
  contentProjects,
  inspirationItems,
  publishReceipts,
} from "@/lib/db/schema";
import { listInspirationItems } from "@/lib/research";
import { setupTestDatabase, type TestDatabase } from "@/test/database";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-comments-");
});

afterAll(async () => {
  await testDb.cleanup();
});

beforeEach(() => {
  const db = testDb.db;
  db.delete(commentInsights).run();
  db.delete(connectorComments).run();
  db.delete(connectorCommentBatches).run();
  db.delete(inspirationItems).run();
  db.delete(publishReceipts).run();
  db.delete(contentProjects).run();
});

const START = "2026-12-27T01:00:00.000Z";
const FINISH = "2026-12-27T01:00:05.000Z";

function sampleComment(overrides: Partial<CommentInput> = {}): CommentInput {
  return {
    commentId: "c-1",
    workExternalId: "work-1",
    workTitle: "示例作品一",
    authorName: "用户A",
    content: "请问这个教程适合新手吗？",
    likeCount: 12,
    replyCount: 1,
    commentedAt: "2026-12-21T02:00:00.000Z",
    raw: { fields: { content: "请问这个教程适合新手吗？" } },
    ...overrides,
  };
}

function makePayload(overrides: Partial<CommentBatchPayload> = {}): CommentBatchPayload {
  return {
    batchId: randomUUID(),
    platform: "xiaohongshu",
    adapterVersion: "1.1.0",
    trigger: "manual",
    status: "succeeded",
    startedAt: START,
    finishedAt: FINISH,
    errorKind: null,
    errorMessage: null,
    comments: [sampleComment()],
    ...overrides,
  };
}

describe("评论洞察规则分类", () => {
  it("按 异议 > 需求 > 提问 的优先级分类，未命中返回 null", () => {
    expect(classifyComment("不同意，这个价格太贵了，不值")).toBe("objection");
    expect(classifyComment("太贵了，希望降价，可以吗？")).toBe("objection");
    expect(classifyComment("希望出一期详细教程，求更新")).toBe("demand");
    expect(classifyComment("能不能出一期详细教程？")).toBe("demand");
    expect(classifyComment("请问这个教程适合新手吗？")).toBe("question");
    expect(classifyComment("怎么才能做得更好")).toBe("question");
    expect(classifyComment("路过看看，很漂亮")).toBeNull();
  });

  it("按平台和作品聚合，生成稳定 key、计数与选题建议", () => {
    const base = {
      platform: "xiaohongshu",
      workExternalId: "work-1",
      workTitle: "示例作品一",
      authorName: "用户",
      likeCount: 0,
      commentedAt: new Date("2026-12-21T02:00:00.000Z"),
    };
    const snapshot = buildCommentInsights(
      [
        { ...base, commentId: "c-1", content: "请问适合新手吗？" },
        { ...base, commentId: "c-2", content: "怎么报名？" },
        { ...base, commentId: "c-3", content: "不同意，太贵了" },
        { ...base, commentId: "c-4", content: "希望出一期详细教程" },
        { ...base, commentId: "c-5", content: "路过看看" },
        {
          ...base,
          commentId: "c-6",
          platform: "douyin",
          workExternalId: "work-2",
          workTitle: "示例作品二",
          content: "不同意，不靠谱",
        },
        {
          ...base,
          commentId: "c-7",
          platform: "wechat",
          workExternalId: "work-3",
          workTitle: "示例作品三",
          content: "请问怎么参与？",
        },
      ],
      new Date("2026-12-27T01:00:05.000Z"),
    );

    expect(snapshot.algorithmVersion).toBe("rules-v1");
    expect(snapshot.commentCount).toBe(7);
    expect(snapshot.platforms).toEqual(["douyin", "wechat", "xiaohongshu"]);
    expect(snapshot.generatedAt).toBe("2026-12-27T01:00:05.000Z");

    expect(snapshot.questions).toHaveLength(2);
    expect(snapshot.questions[0]).toMatchObject({
      key: "question:xiaohongshu:work-1",
      category: "question",
      title: "《示例作品一》相关提问",
      count: 2,
      platform: "xiaohongshu",
      workExternalId: "work-1",
    });
    expect(snapshot.questions[0].summary).toContain("2 条评论按规则归类为提问");
    expect(snapshot.questions[1]).toMatchObject({
      key: "question:wechat:work-3",
      count: 1,
    });

    expect(snapshot.objections.map((item) => item.key)).toEqual([
      "objection:douyin:work-2",
      "objection:xiaohongshu:work-1",
    ]);
    expect(snapshot.demands).toHaveLength(1);
    expect(snapshot.demands[0]).toMatchObject({
      key: "demand:xiaohongshu:work-1",
      count: 1,
    });

    expect(snapshot.topicSuggestions).toHaveLength(3);
    expect(snapshot.topicSuggestions.map((item) => item.key)).toEqual([
      "topic:xiaohongshu:work-1",
      "topic:douyin:work-2",
      "topic:wechat:work-3",
    ]);
    expect(snapshot.topicSuggestions[0]).toMatchObject({
      category: "topic",
      title: "围绕《示例作品一》制作答疑或教程",
      count: 4,
    });
    expect(snapshot.topicSuggestions[0].summary).toContain("提问 2 条、异议 1 条、需求 1 条");
    expect(snapshot.topicSuggestions[1].title).toBe(
      "为《示例作品二》补充澄清与事实说明",
    );
    expect(snapshot.topicSuggestions[2].title).toBe("为《示例作品三》做一期集中答疑");
  });

  it("示例最多 3 条，按点赞数、评论时间、评论 ID 排序并截断正文", () => {
    const longContent = `请问${"长".repeat(200)}`;
    const base = {
      platform: "xiaohongshu",
      workExternalId: "work-1",
      workTitle: "示例作品一",
      authorName: "用户",
      commentedAt: new Date("2026-12-21T02:00:00.000Z"),
    };
    const snapshot = buildCommentInsights(
      [
        { ...base, commentId: "c-a", content: "请问?", likeCount: 5 },
        { ...base, commentId: "c-b", content: longContent, likeCount: 20 },
        { ...base, commentId: "c-c", content: "请问?", likeCount: 8 },
        { ...base, commentId: "c-d", content: "请问?", likeCount: 8 },
        {
          ...base,
          commentId: "c-e",
          content: "请问?",
          likeCount: 8,
          commentedAt: new Date("2026-12-22T02:00:00.000Z"),
        },
        { ...base, commentId: "c-f", content: "请问?", likeCount: null },
      ],
      new Date("2026-12-27T01:00:05.000Z"),
    );
    const examples = snapshot.questions[0].examples;
    expect(examples).toHaveLength(3);
    expect(examples.map((example) => example.commentId)).toEqual(["c-b", "c-e", "c-c"]);
    expect(examples[0].content).toHaveLength(160);
    expect(examples[0].content.endsWith("…")).toBe(true);
    expect(snapshot.questions[0].count).toBe(6);
  });
});

describe("评论入库与查询", () => {
  it("首次同步写入评论和批次，自动保存洞察快照", async () => {
    const payload = makePayload();
    const result = await ingestConnectorComments(payload);
    expect(result).toEqual({
      batchId: payload.batchId,
      status: "succeeded",
      commentCount: 1,
      duplicate: false,
    });

    const comments = listComments(testDb.db);
    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({
      commentKey: "xiaohongshu:c-1",
      platform: "xiaohongshu",
      workExternalId: "work-1",
      workTitle: "示例作品一",
      commentId: "c-1",
      authorName: "用户A",
      content: "请问这个教程适合新手吗？",
      likeCount: 12,
      replyCount: 1,
      contentProjectId: null,
      batchId: payload.batchId,
    });
    expect(comments[0].commentedAt?.toISOString()).toBe("2026-12-21T02:00:00.000Z");
    expect(comments[0].syncedAt.toISOString()).toBe(FINISH);

    const batches = listCommentBatches(testDb.db);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      id: payload.batchId,
      platform: "xiaohongshu",
      adapterVersion: "1.1.0",
      status: "succeeded",
      trigger: "manual",
      commentCount: 1,
      errorKind: null,
      errorMessage: null,
    });

    const snapshot = getCommentInsights(testDb.db);
    expect(snapshot).not.toBeNull();
    expect(snapshot).toMatchObject({
      algorithmVersion: "rules-v1",
      commentCount: 1,
      platforms: ["xiaohongshu"],
    });
    expect(snapshot!.latestSyncedAt?.toISOString()).toBe(FINISH);
    expect(snapshot!.generatedAt.toISOString()).toBe(FINISH);
    expect(snapshot!.insights.questions[0].key).toBe("question:xiaohongshu:work-1");
  });

  it("重复批次幂等，不重复写评论也不重复生成洞察", async () => {
    const payload = makePayload();
    await ingestConnectorComments(payload);
    const again = await ingestConnectorComments(payload);
    expect(again).toEqual({
      batchId: payload.batchId,
      status: "succeeded",
      commentCount: 1,
      duplicate: true,
    });
    expect(listComments(testDb.db)).toHaveLength(1);
    expect(listCommentBatches(testDb.db)).toHaveLength(1);
    expect(testDb.db.select().from(commentInsights).all()).toHaveLength(1);
  });

  it("同一评论跨批次按 commentKey upsert 更新且保留其他旧评论，同批次重复评论去重", async () => {
    const first = makePayload({
      comments: [
        sampleComment({ commentId: "c-1", content: "请问第一次内容？", likeCount: 1 }),
        sampleComment({
          commentId: "c-2",
          content: "希望保留旧评论",
          workExternalId: "work-2",
          workTitle: "示例作品二",
        }),
      ],
    });
    await ingestConnectorComments(first);

    const second = makePayload({
      startedAt: "2026-12-28T01:00:00.000Z",
      finishedAt: "2026-12-28T01:00:05.000Z",
      comments: [
        sampleComment({ commentId: "c-1", content: "请问更新后的内容？", likeCount: 99 }),
        sampleComment({ commentId: "c-1", content: "请问同批次最后一条？", likeCount: 100 }),
      ],
    });
    const result = await ingestConnectorComments(second);
    expect(result.commentCount).toBe(1);

    const comments = listComments(testDb.db);
    expect(comments).toHaveLength(2);
    const c1 = comments.find((row) => row.commentId === "c-1")!;
    const c2 = comments.find((row) => row.commentId === "c-2")!;
    expect(c1).toMatchObject({
      content: "请问同批次最后一条？",
      likeCount: 100,
      batchId: second.batchId,
    });
    expect(c1.syncedAt.toISOString()).toBe("2026-12-28T01:00:05.000Z");
    expect(c2).toMatchObject({ content: "希望保留旧评论", batchId: first.batchId });
    expect(c2.syncedAt.toISOString()).toBe(FINISH);

    const snapshot = getCommentInsights(testDb.db)!;
    expect(snapshot.commentCount).toBe(2);
    expect(snapshot.insights.questions).toHaveLength(1);
    expect(snapshot.insights.demands).toHaveLength(1);
    expect(snapshot.latestSyncedAt?.toISOString()).toBe("2026-12-28T01:00:05.000Z");
  });

  it("失败批次只记录批次与错误，不改已有评论和洞察快照", async () => {
    await ingestConnectorComments(makePayload());
    const before = getCommentInsights(testDb.db)!;

    const failed = makePayload({
      status: "login_required",
      errorKind: "login_required",
      errorMessage: "平台登录已过期，请重新登录。",
      comments: [],
      finishedAt: "2026-12-28T01:00:05.000Z",
    });
    const result = await ingestConnectorComments(failed);
    expect(result).toEqual({
      batchId: failed.batchId,
      status: "login_required",
      commentCount: 0,
      duplicate: false,
    });

    expect(listComments(testDb.db)).toHaveLength(1);
    const after = getCommentInsights(testDb.db)!;
    expect(after.id).toBe(before.id);
    expect(testDb.db.select().from(commentInsights).all()).toHaveLength(1);

    const batches = listCommentBatches(testDb.db);
    expect(batches[0]).toMatchObject({
      id: failed.batchId,
      status: "login_required",
      commentCount: 0,
      errorKind: "login_required",
      errorMessage: "平台登录已过期，请重新登录。",
    });
  });

  it("拒绝非法批次与失败批次夹带评论", async () => {
    await expect(
      ingestConnectorComments({ ...makePayload(), platform: "kuaishou" }),
    ).rejects.toBeInstanceOf(ConnectorValidationError);
    await expect(
      ingestConnectorComments({ ...makePayload(), platform: "kuaishou" }),
    ).rejects.toThrow(/不支持的平台/);

    await expect(
      ingestConnectorComments(
        makePayload({
          status: "failed",
          errorKind: "network",
          errorMessage: "网络失败",
          comments: [sampleComment()],
        }),
      ),
    ).rejects.toThrow(/失败批次不能包含评论记录/);

    await expect(
      ingestConnectorComments(
        makePayload({ finishedAt: "2026-12-27T00:59:59.000Z" }),
      ),
    ).rejects.toThrow(/结束时间不能早于开始时间/);

    await expect(
      ingestConnectorComments(makePayload({ comments: [sampleComment({ content: "  " })] })),
    ).rejects.toThrow(/评论正文不能为空/);

    expect(listCommentBatches(testDb.db)).toHaveLength(0);
    expect(listComments(testDb.db)).toHaveLength(0);
  });

  it("按平台与作品外部 ID 唯一匹配发布回执关联项目，歧义时不关联", async () => {
    const projectId = await testDb.createTestProject("关联内容项目");
    testDb.db
      .insert(publishReceipts)
      .values({
        id: randomUUID(),
        projectId,
        platform: "xiaohongshu",
        status: "published",
        link: "https://www.xiaohongshu.com/explore/work-1",
      })
      .run();

    await ingestConnectorComments(
      makePayload({
        comments: [
          sampleComment({ commentId: "c-1", workExternalId: "work-1" }),
          sampleComment({ commentId: "c-2", workExternalId: "work-unknown" }),
        ],
      }),
    );
    const comments = listComments(testDb.db);
    const matched = comments.find((row) => row.commentId === "c-1")!;
    const unmatched = comments.find((row) => row.commentId === "c-2")!;
    expect(matched.contentProjectId).toBe(projectId);
    expect(matched.projectTitle).toBe("关联内容项目");
    expect(unmatched.contentProjectId).toBeNull();
    expect(unmatched.projectTitle).toBeNull();

    testDb.db.delete(publishReceipts).run();
    const otherProjectId = await testDb.createTestProject("第二个项目");
    for (const link of [
      "https://www.xiaohongshu.com/explore/work-ambiguous",
      "https://www.xiaohongshu.com/discovery/item/work-ambiguous",
    ]) {
      const pid = link.includes("explore") ? projectId : otherProjectId;
      testDb.db
        .insert(publishReceipts)
        .values({
          id: randomUUID(),
          projectId: pid,
          platform: "xiaohongshu",
          status: "published",
          link,
        })
        .run();
    }
    await ingestConnectorComments(
      makePayload({
        comments: [
          sampleComment({
            commentId: "c-3",
            workExternalId: "work-ambiguous",
            workTitle: "歧义作品",
          }),
        ],
      }),
    );
    const ambiguous = listComments(testDb.db).find((row) => row.commentId === "c-3")!;
    expect(ambiguous.contentProjectId).toBeNull();
  });

  it("支持平台、作品、关键词筛选（LIKE 通配符按字面匹配）并转义", async () => {
    await ingestConnectorComments(
      makePayload({
        platform: "xiaohongshu",
        comments: [
          sampleComment({
            commentId: "c-1",
            content: "请问 100% 适合新手吗？",
            authorName: "Alpha",
            workTitle: "作品甲",
          }),
          sampleComment({
            commentId: "c-2",
            content: "普通评论",
            authorName: "Beta",
            workExternalId: "work-2",
            workTitle: "作品乙",
          }),
        ],
      }),
    );
    await ingestConnectorComments(
      makePayload({
        platform: "douyin",
        comments: [
          sampleComment({
            commentId: "c-3",
            workExternalId: "work-3",
            workTitle: "抖音作品",
            content: "希望出教程",
          }),
        ],
      }),
    );

    expect(listComments(testDb.db, { platform: "douyin" }).map((row) => row.commentId)).toEqual([
      "c-3",
    ]);
    expect(
      listComments(testDb.db, { platform: "xiaohongshu", workExternalId: "work-2" }).map(
        (row) => row.commentId,
      ),
    ).toEqual(["c-2"]);
    expect(listComments(testDb.db, { keyword: "Alpha" }).map((row) => row.commentId)).toEqual([
      "c-1",
    ]);
    expect(listComments(testDb.db, { keyword: "抖音作品" }).map((row) => row.commentId)).toEqual([
      "c-3",
    ]);
    expect(listComments(testDb.db, { keyword: "100%" }).map((row) => row.commentId)).toEqual([
      "c-1",
    ]);
    expect(listComments(testDb.db, { keyword: "100_" }).map((row) => row.commentId)).toEqual([]);
    expect(listComments(testDb.db, { limit: 1 })).toHaveLength(1);
    expect(listComments(testDb.db, { limit: 0 })).toHaveLength(1);
  });
});

describe("评论洞察保存与转为灵感", () => {
  it("手动重新生成会新增快照并返回最新记录", async () => {
    await ingestConnectorComments(
      makePayload({
        comments: [
          sampleComment({ commentId: "c-1", content: "请问适合新手吗？" }),
          sampleComment({ commentId: "c-2", content: "希望出教程" }),
        ],
      }),
    );
    const generated = generateAndSaveCommentInsights(
      testDb.db,
      new Date("2026-12-28T00:00:00.000Z"),
    );
    expect(generated.generatedAt.toISOString()).toBe("2026-12-28T00:00:00.000Z");
    expect(generated.commentCount).toBe(2);
    expect(testDb.db.select().from(commentInsights).all()).toHaveLength(2);

    const latest = getCommentInsights(testDb.db)!;
    expect(latest.id).toBe(generated.id);
    expect(latest.generatedAt.toISOString()).toBe("2026-12-28T00:00:00.000Z");
    expect(latest.insights.demands[0].key).toBe("demand:xiaohongshu:work-1");
  });

  it("把洞察条目转为灵感并记录来源与元数据，重复转换被拒绝", async () => {
    await ingestConnectorComments(
      makePayload({
        comments: [
          sampleComment({ commentId: "c-1", content: "请问适合新手吗？", likeCount: 9 }),
        ],
      }),
    );
    const now = new Date("2026-12-28T00:00:00.000Z");
    const item = convertCommentInsightToInspiration(
      testDb.db,
      "question:xiaohongshu:work-1",
      now,
    );
    expect(item).toMatchObject({
      title: "《示例作品一》相关提问",
      sourceType: "comment_insight",
      kind: "topic",
      platform: "xiaohongshu",
      sourceUrl: null,
      tags: ["评论洞察"],
      status: "inbox",
    });
    expect(item.summary).toContain("按规则归类为提问");
    expect(item.notes).toContain("不可信外部输入");
    expect(item.metadata).toMatchObject({
      insightKey: "question:xiaohongshu:work-1",
      insightCategory: "question",
      algorithmVersion: "rules-v1",
      commentCount: 1,
      workExternalId: "work-1",
      workTitle: "示例作品一",
      examples: [
        {
          commentId: "c-1",
          authorName: "用户A",
          content: "请问适合新手吗？",
          likeCount: 9,
        },
      ],
    });
    expect(listInspirationItems(testDb.db)).toHaveLength(1);

    const captureError = (fn: () => unknown): unknown => {
      try {
        fn();
      } catch (error) {
        return error;
      }
      throw new Error("Expected CommentsError");
    };
    expect(
      captureError(() =>
        convertCommentInsightToInspiration(testDb.db, "question:xiaohongshu:work-1", now),
      ),
    ).toMatchObject({ code: "conflict" });
    expect(
      convertCommentInsightToInspiration(testDb.db, "topic:xiaohongshu:work-1", now),
    ).toMatchObject({ sourceType: "comment_insight", kind: "topic" });
    expect(
      captureError(() =>
        convertCommentInsightToInspiration(testDb.db, "missing:key", now),
      ),
    ).toMatchObject({ code: "not_found" });
    expect(
      captureError(() => convertCommentInsightToInspiration(testDb.db, "  ", now)),
    ).toMatchObject({ code: "validation_error" });
  });

  it("删除单条评论与清空评论/洞察", async () => {
    await ingestConnectorComments(
      makePayload({
        comments: [
          sampleComment({ commentId: "c-1" }),
          sampleComment({ commentId: "c-2", content: "普通评论" }),
        ],
      }),
    );
    const beforeDelete = listComments(testDb.db);
    const first = beforeDelete.find((row) => row.commentId === "c-1")!;
    const second = beforeDelete.find((row) => row.commentId === "c-2")!;
    deleteComment(testDb.db, first.id);
    expect(listComments(testDb.db).map((row) => row.commentId)).toEqual(["c-2"]);
    expect(() => deleteComment(testDb.db, first.id)).toThrow(CommentsError);
    try {
      deleteComment(testDb.db, second.id);
      deleteComment(testDb.db, second.id);
    } catch (error) {
      expect((error as CommentsError).code).toBe("not_found");
    }

    await ingestConnectorComments(makePayload());
    clearComments(testDb.db);
    expect(listComments(testDb.db)).toHaveLength(0);
    expect(getCommentInsights(testDb.db)).toBeNull();
  });
});
