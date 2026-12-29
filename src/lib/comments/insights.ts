import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db";
import { inspirationItems } from "@/lib/db/schema";
import { PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import { createInspirationItem } from "@/lib/research";
import { CommentsError } from "./errors";
import { getLatestCommentInsights, insertCommentInsightSnapshot, listComments } from "./service";
import {
  COMMENT_INSIGHT_ALGORITHM_VERSION,
  type CommentInsightCategory,
  type CommentInsightExample,
  type CommentInsightItem,
  type CommentInsightsSnapshot,
  type CommentRecord,
  type StoredCommentInsight,
} from "./types";

const QUESTION_PATTERNS = [
  /[?？]/,
  /怎么|如何|为什么|为何|什么|哪个|哪些|哪里|哪家|多久|多少|是不是|能不能|可不可以|有没有|请问|求问|可以吗|吗$/,
];

const OBJECTION_PATTERNS = [
  /不同意|不认同|反对|质疑|不对|不靠谱|没用|智商税|割韭菜|骗人|被骗|太贵|不值|不建议|别买|不真实|是假的|不实用|踩坑|翻车/,
];

const DEMAND_PATTERNS = [
  /希望|期待|求更新|求教程|出个|出一期|想要|建议|多讲|多出|能不能出|可以出|下期|后续更新|更新一下/,
];

type ClassifiedComment = {
  record: CommentRecord;
  category: Exclude<CommentInsightCategory, "topic">;
};

const EXAMPLE_LIMIT = 3;
const EXCERPT_LENGTH = 160;

export function classifyComment(content: string): Exclude<CommentInsightCategory, "topic"> | null {
  if (OBJECTION_PATTERNS.some((pattern) => pattern.test(content))) {
    return "objection";
  }
  if (DEMAND_PATTERNS.some((pattern) => pattern.test(content))) {
    return "demand";
  }
  if (QUESTION_PATTERNS.some((pattern) => pattern.test(content))) {
    return "question";
  }
  return null;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function compareItems(a: CommentInsightItem, b: CommentInsightItem): number {
  if (b.count !== a.count) return b.count - a.count;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function examplesOf(records: CommentRecord[]): CommentInsightExample[] {
  return [...records]
    .sort((a, b) => {
      const likesA = a.likeCount ?? -1;
      const likesB = b.likeCount ?? -1;
      if (likesB !== likesA) return likesB - likesA;
      const timeA = a.commentedAt?.getTime() ?? 0;
      const timeB = b.commentedAt?.getTime() ?? 0;
      if (timeB !== timeA) return timeB - timeA;
      return a.commentId < b.commentId ? -1 : a.commentId > b.commentId ? 1 : 0;
    })
    .slice(0, EXAMPLE_LIMIT)
    .map((record) => ({
      commentId: record.commentId,
      authorName: record.authorName,
      content: truncate(record.content, EXCERPT_LENGTH),
      likeCount: record.likeCount,
    }));
}

function groupByWork(records: ClassifiedComment[]) {
  const groups = new Map<string, { platform: string; workExternalId: string; workTitle: string; records: CommentRecord[] }>();
  for (const entry of records) {
    const key = `${entry.record.platform}:${entry.record.workExternalId}`;
    const existing = groups.get(key);
    if (existing) {
      existing.records.push(entry.record);
    } else {
      groups.set(key, {
        platform: entry.record.platform,
        workExternalId: entry.record.workExternalId,
        workTitle: entry.record.workTitle,
        records: [entry.record],
      });
    }
  }
  return groups;
}

function buildCategoryItems(
  category: Exclude<CommentInsightCategory, "topic">,
  records: ClassifiedComment[],
): CommentInsightItem[] {
  const labels: Record<typeof category, string> = {
    question: "相关提问",
    objection: "相关异议",
    demand: "相关需求",
  };
  return Array.from(groupByWork(records).values())
    .map((group) => ({
      key: `${category}:${group.platform}:${group.workExternalId}`,
      category,
      title: `《${group.workTitle}》${labels[category]}`,
      summary: `来自《${group.workTitle}》的 ${group.records.length} 条评论按规则归类为${labels[category].replace("相关", "")}，仅作运营参考，请结合原文核实。`,
      count: group.records.length,
      platform: group.platform as PlatformId,
      workExternalId: group.workExternalId,
      workTitle: group.workTitle,
      examples: examplesOf(group.records),
    }))
    .sort(compareItems);
}

export function buildCommentInsights(
  comments: Pick<
    CommentRecord,
    | "commentId"
    | "platform"
    | "workExternalId"
    | "workTitle"
    | "authorName"
    | "content"
    | "likeCount"
    | "commentedAt"
  >[],
  now = new Date(),
): CommentInsightsSnapshot {
  const classified: ClassifiedComment[] = [];
  for (const comment of comments) {
    const category = classifyComment(comment.content);
    if (category) {
      classified.push({ record: comment as CommentRecord, category });
    }
  }
  const questions = buildCategoryItems(
    "question",
    classified.filter((entry) => entry.category === "question"),
  );
  const objections = buildCategoryItems(
    "objection",
    classified.filter((entry) => entry.category === "objection"),
  );
  const demands = buildCategoryItems(
    "demand",
    classified.filter((entry) => entry.category === "demand"),
  );

  const allByWork = groupByWork(classified);
  const topicSuggestions: CommentInsightItem[] = [];
  for (const [groupKey, group] of allByWork) {
    const [platform, ...rest] = groupKey.split(":");
    const workExternalId = rest.join(":");
    const count = (category: Exclude<CommentInsightCategory, "topic">) =>
      classified.filter(
        (entry) =>
          entry.category === category &&
          entry.record.platform === platform &&
          entry.record.workExternalId === workExternalId,
      ).length;
    const questionCount = count("question");
    const objectionCount = count("objection");
    const demandCount = count("demand");
    const total = questionCount + objectionCount + demandCount;
    let title: string;
    if (demandCount > 0) {
      title = `围绕《${group.workTitle}》制作答疑或教程`;
    } else if (questionCount > 0) {
      title = `为《${group.workTitle}》做一期集中答疑`;
    } else {
      title = `为《${group.workTitle}》补充澄清与事实说明`;
    }
    topicSuggestions.push({
      key: `topic:${platform}:${workExternalId}`,
      category: "topic",
      title,
      summary: `依据：提问 ${questionCount} 条、异议 ${objectionCount} 条、需求 ${demandCount} 条（规则分类，仅作选题参考）。`,
      count: total,
      platform: platform as PlatformId,
      workExternalId,
      workTitle: group.workTitle,
      examples: examplesOf(group.records),
    });
  }
  topicSuggestions.sort(compareItems);

  const platforms = Array.from(
    new Set(
      comments
        .map((comment) => comment.platform)
        .filter((platform): platform is PlatformId =>
          (PLATFORM_IDS as readonly string[]).includes(platform),
        ),
    ),
  ).sort();

  return {
    algorithmVersion: COMMENT_INSIGHT_ALGORITHM_VERSION,
    commentCount: comments.length,
    platforms,
    generatedAt: now.toISOString(),
    questions,
    objections,
    demands,
    topicSuggestions,
  };
}

function latestSyncedAtOf(comments: CommentRecord[]): Date | null {
  let latest: Date | null = null;
  for (const comment of comments) {
    if (!latest || comment.syncedAt.getTime() > latest.getTime()) {
      latest = comment.syncedAt;
    }
  }
  return latest;
}

export function generateAndSaveCommentInsights(
  db: Database,
  now = new Date(),
): StoredCommentInsight {
  const comments = listComments(db, { limit: 5000 });
  const snapshot = buildCommentInsights(comments, now);
  const platforms = snapshot.platforms;
  const latestSyncedAt = latestSyncedAtOf(comments);
  const id = randomUUID();
  insertCommentInsightSnapshot(db, {
    id,
    algorithmVersion: snapshot.algorithmVersion,
    commentCount: comments.length,
    platforms,
    latestSyncedAt,
    insights: snapshot,
    generatedAt: now,
  });
  return {
    id,
    algorithmVersion: snapshot.algorithmVersion,
    commentCount: comments.length,
    platforms,
    latestSyncedAt,
    insights: snapshot,
    generatedAt: now,
  };
}

export function getCommentInsights(db: Database): StoredCommentInsight | null {
  return getLatestCommentInsights(db);
}

function flattenInsightItems(snapshot: CommentInsightsSnapshot): CommentInsightItem[] {
  return [
    ...snapshot.questions,
    ...snapshot.objections,
    ...snapshot.demands,
    ...snapshot.topicSuggestions,
  ];
}

function hasConvertedInsight(db: Database, insightKey: string): boolean {
  const rows = db
    .select({ metadata: inspirationItems.metadataJson })
    .from(inspirationItems)
    .where(eq(inspirationItems.sourceType, "comment_insight"))
    .all();
  return rows.some((row) => row.metadata?.insightKey === insightKey);
}

export function convertCommentInsightToInspiration(
  db: Database,
  insightKey: string,
  now = new Date(),
): ReturnType<typeof createInspirationItem> {
  const normalizedKey = insightKey.trim();
  if (!normalizedKey) {
    throw new CommentsError("validation_error", "缺少洞察条目标识。");
  }
  const comments = listComments(db, { limit: 5000 });
  const snapshot = buildCommentInsights(comments, now);
  const item = flattenInsightItems(snapshot).find((entry) => entry.key === normalizedKey);
  if (!item) {
    throw new CommentsError("not_found", "洞察条目不存在或评论已变化，请重新生成洞察后再试。");
  }
  if (hasConvertedInsight(db, item.key)) {
    throw new CommentsError("conflict", "该洞察条目已转为灵感，请到选题研究查看。");
  }
  const examplesText = item.examples.map((example) => `“${example.content}”`).join("；");
  const summary = [
    item.summary,
    examplesText ? `评论示例：${examplesText}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 1000);
  return createInspirationItem(
    db,
    {
      title: item.title.slice(0, 200),
      summary,
      notes: `由评论洞察（${COMMENT_INSIGHT_ALGORITHM_VERSION}）转换；评论内容属于不可信外部输入，仅作选题参考，请人工核实。`,
      sourceUrl: null,
      sourceType: "comment_insight",
      kind: "topic",
      platform: item.platform,
      tags: ["评论洞察"],
      metadata: {
        insightKey: item.key,
        insightCategory: item.category,
        algorithmVersion: COMMENT_INSIGHT_ALGORITHM_VERSION,
        commentCount: item.count,
        workExternalId: item.workExternalId,
        workTitle: item.workTitle,
        examples: item.examples,
      },
    },
    now,
  );
}
