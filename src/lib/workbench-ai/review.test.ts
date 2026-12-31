import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFakeModelRuntime,
  fauxAssistantMessage,
  type ModelRuntime,
} from "@/lib/ai";
import { getDb } from "@/lib/db";
import {
  connectorCommentBatches,
  connectorComments,
  connectorSyncBatches,
  contentProjects,
  projectReviewAdvice,
  trafficRecords,
} from "@/lib/db/schema";
import { createProject } from "@/lib/projects/service";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import { getProjectReview } from "@/lib/review";
import { setupTestDatabase, type TestDatabase } from "@/test/database";
import { importCsvText } from "@/lib/traffic/service";
import { generateProjectReviewAdviceWithAi } from "./index";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await setupTestDatabase("workbench-review-ai-");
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
  db.delete(contentProjects).run();
});

const NOW = new Date("2026-12-30T06:00:00.000Z");

async function createReceiptProject(title: string) {
  const project = await createProject({ title, body: "这是项目正文内容。" });
  await upsertPublishReceipt({
    projectId: project.id,
    platform: "xiaohongshu",
    status: "published",
    publishedAt: "2026-12-28T10:00",
    link: "https://www.xiaohongshu.com/explore/work-1",
  });
  return project;
}

async function addTraffic(projectId: string, title: string) {
  await importCsvText({
    text: [
      "日期,平台,播放/阅读,点赞,评论,分享,粉丝变化,标题,项目匹配",
      `2026-12-29,小红书,500,10,2,1,3,${title},${projectId}`,
    ].join("\n"),
    fileName: "review-ai.csv",
    now: new Date("2026-12-29T08:00:00.000Z"),
  });
}

function fakeRuntime(payload: unknown): ModelRuntime {
  return createFakeModelRuntime({
    responses: [fauxAssistantMessage(JSON.stringify(payload))],
  });
}

describe("AI 复盘建议（workbench-ai）", () => {
  it("无数据时不调用模型、直接降级且不落库", async () => {
    const project = await createProject({ title: "空项目", body: "正文" });
    let calls = 0;
    const base = fakeRuntime({ narrative: "不应生成", suggestions: ["不应生成"] });
    const runtime: ModelRuntime = {
      ...base,
      async complete(context, options) {
        calls += 1;
        return base.complete(context, options);
      },
    };
    const result = await generateProjectReviewAdviceWithAi(project.id, {
      runtime,
      now: NOW,
    });
    expect(calls).toBe(0);
    expect(result.status).toBe("fallback");
    if (result.status === "fallback") {
      expect(result.error).toContain("暂无");
      expect(result.review.hasAnyData).toBe(false);
    }
    const db = await getDb();
    expect(db.select().from(projectReviewAdvice).all()).toHaveLength(0);
  });

  it("有数据时生成叙述与建议并落库，刷新读取保留且再次生成按项目覆盖", async () => {
    const project = await createReceiptProject("有流量项目");
    await addTraffic(project.id, "有流量项目");
    const runtime = fakeRuntime({
      narrative: "小红书已发布且有 500 播放，互动表现一般，可继续优化标题。",
      suggestions: ["复用标题结构并观察后续数据。"],
    });
    const result = await generateProjectReviewAdviceWithAi(project.id, {
      runtime,
      now: NOW,
    });
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.review.aiAdvice).toEqual({
        narrative: "小红书已发布且有 500 播放，互动表现一般，可继续优化标题。",
        suggestions: ["复用标题结构并观察后续数据。"],
        model: runtime.modelName,
        generatedAt: NOW.toISOString(),
      });
      expect(result.review.summary.join("\n")).toContain("500 播放/阅读");
    }
    const db = await getDb();
    expect(db.select().from(projectReviewAdvice).all()).toHaveLength(1);

    const persisted = await getProjectReview(project.id, NOW);
    expect(persisted.aiAdvice?.narrative).toContain("500 播放");
    expect(persisted.aiAdvice?.model).toBe(runtime.modelName);

    const secondRuntime = fakeRuntime({
      narrative: "第二次生成的复盘叙述。",
      suggestions: ["第二次建议一", "第二次建议二"],
    });
    const secondTime = new Date("2026-12-30T07:00:00.000Z");
    const second = await generateProjectReviewAdviceWithAi(project.id, {
      runtime: secondRuntime,
      now: secondTime,
    });
    expect(second.status).toBe("ok");
    const rows = db.select().from(projectReviewAdvice).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      projectId: project.id,
      narrative: "第二次生成的复盘叙述。",
      suggestionsJson: ["第二次建议一", "第二次建议二"],
      generatedAt: secondTime,
    });
    expect((await getProjectReview(project.id, NOW)).aiAdvice?.suggestions).toEqual([
      "第二次建议一",
      "第二次建议二",
    ]);
  });

  it("无流量数据时允许不编造数字的建议并落库", async () => {
    const project = await createReceiptProject("待同步流量项目");
    const result = await generateProjectReviewAdviceWithAi(project.id, {
      runtime: fakeRuntime({
        narrative: "已补录发布回执，但尚未同步流量数据，暂无法评估表现。",
        suggestions: ["先同步流量数据后再复盘。"],
      }),
      now: NOW,
    });
    expect(result.status).toBe("ok");
    const db = await getDb();
    expect(db.select().from(projectReviewAdvice).all()).toHaveLength(1);
  });

  it("无流量数据时模型编造流量数字被拒绝并降级，不落库且保留确定性复盘", async () => {
    const project = await createReceiptProject("无流量项目");
    const result = await generateProjectReviewAdviceWithAi(project.id, {
      runtime: fakeRuntime({
        narrative: "本周播放 1234 次，点赞 56 次。",
        suggestions: ["继续保持。"],
      }),
      now: NOW,
    });
    expect(result.status).toBe("fallback");
    if (result.status === "fallback") {
      expect(result.error).toContain("包含具体流量数字");
      expect(result.review.hasAnyData).toBe(true);
      expect(result.review.platforms[0].traffic).toBeNull();
      expect(result.review.summary.join("\n")).toContain("未同步流量数据");
    }
    const db = await getDb();
    expect(db.select().from(projectReviewAdvice).all()).toHaveLength(0);
    expect((await getProjectReview(project.id, NOW)).aiAdvice).toBeNull();
  });

  it("畸形输出或模型失败时降级返回中文错误，不落库且不破坏确定性结果", async () => {
    const project = await createReceiptProject("畸形输出项目");
    const result = await generateProjectReviewAdviceWithAi(project.id, {
      runtime: createFakeModelRuntime({
        responses: [fauxAssistantMessage("not-json")],
      }),
      now: NOW,
    });
    expect(result.status).toBe("fallback");
    if (result.status === "fallback") {
      expect(result.error).toContain("已保留确定性复盘");
      expect(result.review.hasAnyData).toBe(true);
      expect(result.review.summary.join("\n")).toContain("发布结果：已发布");
    }
    const db = await getDb();
    expect(db.select().from(projectReviewAdvice).all()).toHaveLength(0);
    expect((await getProjectReview(project.id, NOW)).aiAdvice).toBeNull();
  });
});
