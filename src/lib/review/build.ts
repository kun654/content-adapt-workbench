import { getPlatformConfig, PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import type { CommentInsightsSnapshot, CommentRecord } from "@/lib/comments/types";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import {
  projectStatusLabel,
  receiptStatusLabel,
  type ProjectStatus,
  type ReceiptSource,
  type ReceiptStatus,
} from "@/lib/publish/types";
import type {
  InspirationSourceType,
  InspirationStatus,
} from "@/lib/research/types";
import type { TrafficSummary } from "@/lib/traffic/summary";
import {
  PROJECT_REVIEW_RULES_VERSION,
  type ProjectReview,
  type ProjectReviewComments,
  type ProjectReviewPlatform,
  type ProjectReviewSuggestion,
  type ProjectReviewTraffic,
  type ProjectReviewVariant,
} from "./types";

export type ProjectReviewBuildInput = {
  project: {
    id: string;
    title: string;
    status: string;
  };
  variants: ProjectReviewVariant[];
  scheduleEntries: Array<{ platform: string; scheduledAt: Date }>;
  receipts: Array<{
    platform: string;
    status: string;
    publishedAt: Date | null;
    link: string | null;
    source: string;
    updatedAt: Date | null;
  }>;
  traffic: TrafficSummary | null;
  comments: Array<Pick<CommentRecord, "platform">>;
  commentInsights: CommentInsightsSnapshot | null;
  inspirations: Array<{
    id: string;
    title: string;
    sourceType: InspirationSourceType;
    status: InspirationStatus;
  }>;
  now: Date;
};

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function toPlatformTraffic(
  summary: TrafficSummary["byPlatform"][number] | undefined,
): ProjectReviewTraffic | null {
  if (!summary || !summary.hasData) {
    return null;
  }
  return {
    recordCount: summary.recordCount,
    workCount: summary.workCount,
    views: summary.views,
    likes: summary.likes,
    comments: summary.comments,
    shares: summary.shares,
    favorites: summary.favorites,
    interactions: summary.interactions,
    followerDelta: summary.followerDelta,
    sources: summary.sources,
    latestStatDate: summary.latestStatDate,
    latestSyncedAt: summary.latestSyncedAt,
  };
}

function commentsForPlatform(
  platform: PlatformId,
  comments: Array<Pick<CommentRecord, "platform">>,
  insights: CommentInsightsSnapshot | null,
): ProjectReviewComments {
  const filterItems = (
    items: CommentInsightsSnapshot["questions"],
  ) => items.filter((item) => item.platform === platform);
  const sumCount = (items: CommentInsightsSnapshot["questions"]) =>
    filterItems(items).reduce((total, item) => total + item.count, 0);
  return {
    count: comments.filter((comment) => comment.platform === platform).length,
    questionCount: insights ? sumCount(insights.questions) : 0,
    objectionCount: insights ? sumCount(insights.objections) : 0,
    demandCount: insights ? sumCount(insights.demands) : 0,
    topicTitles: insights
      ? insights.topicSuggestions
          .filter((item) => item.platform === platform)
          .map((item) => item.title)
      : [],
  };
}

export function buildProjectReview(input: ProjectReviewBuildInput): ProjectReview {
  const trafficByPlatform = new Map(
    (input.traffic?.byPlatform ?? []).map((summary) => [summary.platform, summary]),
  );
  const platforms: ProjectReviewPlatform[] = [];

  for (const platform of PLATFORM_IDS) {
    const variant = input.variants.find((item) => item.platform === platform);
    const schedules = input.scheduleEntries.filter((entry) => entry.platform === platform);
    const receipt = input.receipts.find((item) => item.platform === platform);
    const traffic = toPlatformTraffic(trafficByPlatform.get(platform));
    const comments = commentsForPlatform(platform, input.comments, input.commentInsights);
    const receiptStatus = (receipt?.status ?? "pending") as ReceiptStatus;
    const receiptSource = (receipt?.source ?? "manual") as ReceiptSource;
    const hasAnySignal =
      Boolean(variant) ||
      schedules.length > 0 ||
      receiptStatus !== "pending" ||
      Boolean(receipt?.updatedAt) ||
      traffic !== null ||
      comments.count > 0;
    if (!hasAnySignal) {
      continue;
    }
    const latestScheduledAt = schedules.reduce<Date | null>(
      (latest, entry) =>
        latest === null || entry.scheduledAt.getTime() > latest.getTime()
          ? entry.scheduledAt
          : latest,
      null,
    );
    platforms.push({
      platform,
      displayName: getPlatformConfig(platform)?.name ?? platform,
      variant: variant
        ? {
            selectedTitle: variant.selectedTitle,
            status: variant.status,
            batch: variant.batch,
            updatedAt: variant.updatedAt.toISOString(),
            specHardCount: variant.check?.specHardCount ?? 0,
            specWarningCount: variant.check?.specWarningCount ?? 0,
            complianceHighCount: variant.check?.complianceHighCount ?? 0,
            complianceHitCount: variant.check?.complianceHitCount ?? 0,
          }
        : null,
      schedule: {
        count: schedules.length,
        latestScheduledAt: iso(latestScheduledAt),
      },
      receipt: {
        status: receiptStatus,
        publishedAt: iso(receipt?.publishedAt ?? null),
        link: receipt?.link ?? null,
        source: receiptSource,
        updatedAt: iso(receipt?.updatedAt ?? null),
      },
      traffic,
      comments,
    });
  }

  const hasAnyData = platforms.length > 0;
  const summary: string[] = [];
  const suggestions: ProjectReviewSuggestion[] = [];
  const notes: string[] = [];

  const status = (input.project.status ?? "draft") as ProjectStatus;
  summary.push(`项目「${input.project.title}」（${projectStatusLabel(status)}）。`);

  if (!hasAnyData) {
    summary.push("暂无各平台内容、排期、发布结果、流量或评论数据，暂无法生成复盘建议。");
    notes.push("补充各平台内容、发布排期或发布结果，并在发布后同步流量数据，再回到这里复盘。");
  } else {
    const topPlatform = platforms.reduce<ProjectReviewPlatform | null>((best, current) => {
      if (!current.traffic || current.traffic.interactions <= 0) {
        return best;
      }
      if (!best?.traffic || current.traffic.interactions > best.traffic.interactions) {
        return current;
      }
      return best;
    }, null);

    for (const platform of platforms) {
      const name = platform.displayName;
      const receiptText =
        `发布结果：${receiptStatusLabel(platform.receipt.status)}` +
        (platform.receipt.publishedAt
          ? `（${platform.receipt.publishedAt.slice(0, 10)}）`
          : "");
      const trafficText = platform.traffic
        ? `流量：${platform.traffic.views} 播放/阅读、${platform.traffic.interactions} 互动（来源：${platform.traffic.sources
            .map((source) => TRAFFIC_SOURCE_LABELS[source])
            .join("、")}；统计至 ${platform.traffic.latestStatDate ?? "未知"}）`
        : "流量：未同步流量数据（不按 0 计）";
      const commentText =
        platform.comments.count > 0
          ? `评论：${platform.comments.count} 条（提问 ${platform.comments.questionCount}、异议 ${platform.comments.objectionCount}、需求 ${platform.comments.demandCount}）`
          : "评论：暂无关联评论";
      const variantText = platform.variant ? "" : "未生成各平台内容；";
      summary.push(
        `${name}：${variantText}${receiptText}；排期 ${platform.schedule.count} 条；${trafficText}；${commentText}。`,
      );

      const idPrefix = platform.platform;
      if (!platform.variant) {
        suggestions.push({
          id: `${idPrefix}:missing-variant`,
          platform: platform.platform,
          kind: "complete",
          title: `${name}：补齐各平台内容`,
          detail: "已有排期、发布结果、流量或评论记录，但还没有该平台的内容；请先创建并保存各平台内容，便于后续检查与发布。",
        });
      }
      if (platform.variant && platform.variant.specHardCount > 0) {
        suggestions.push({
          id: `${idPrefix}:spec-hard`,
          platform: platform.platform,
          kind: "fix_content",
          title: `${name}：修复 ${platform.variant.specHardCount} 项规格硬上限`,
          detail: "各平台内容触发规格硬上限，发布前请先调整到平台限制内。",
        });
      }
      if (platform.variant && platform.variant.complianceHighCount > 0) {
        suggestions.push({
          id: `${idPrefix}:compliance-high`,
          platform: platform.platform,
          kind: "fix_content",
          title: `${name}：处理 ${platform.variant.complianceHighCount} 项高风险合规命中`,
          detail: "合规检查存在高风险命中，发布前请按建议修改或人工确认。",
        });
      }
      if (
        platform.receipt.status === "pending" &&
        (platform.schedule.count > 0 ||
          platform.traffic !== null ||
          (platform.variant !== null && status === "published"))
      ) {
        suggestions.push({
          id: `${idPrefix}:missing-receipt`,
          platform: platform.platform,
          kind: "publish_followup",
          title: `${name}：补录发布结果`,
          detail:
            platform.traffic !== null
              ? "已有流量记录但发布结果仍为待发布；请确认已发布并补录发布结果与链接。"
              : "已加入发布日历但发布结果仍为待发布；发布后请补录发布结果与链接。",
        });
      }
      if (platform.traffic) {
        if (platform.traffic.views === 0) {
          suggestions.push({
            id: `${idPrefix}:traffic-zero`,
            platform: platform.platform,
            kind: "sync_data",
            title: `${name}：播放/阅读为 0，检查发布状态或重新同步数据`,
            detail: "已同步的流量记录播放/阅读为 0；请确认作品已发布且链接/标题能对应到该项目，必要时重新同步。",
          });
        } else if (platform.traffic.interactions === 0) {
          suggestions.push({
            id: `${idPrefix}:no-interaction`,
            platform: platform.platform,
            kind: "revise",
            title: `${name}：有播放但暂无互动，优化标题/封面后再补发`,
            detail: "当前有播放/阅读但没有点赞、评论、分享或收藏；可调整标题结构、封面文案或开头钩子后补发/二次分发。",
          });
        }
        if (topPlatform && topPlatform.platform === platform.platform) {
          suggestions.push({
            id: `${idPrefix}:top-performance`,
            platform: platform.platform,
            kind: "reuse",
            title: `${name}：复用表现最好平台的做法`,
            detail: `互动 ${platform.traffic.interactions} 次、播放/阅读 ${platform.traffic.views}，为当前项目已同步流量中最高；可复用其标题结构、封面文案或选题方向。`,
          });
        }
      }
      if (platform.comments.questionCount > 0) {
        suggestions.push({
          id: `${idPrefix}:comments-question`,
          platform: platform.platform,
          kind: "comment_followup",
          title: `${name}：整理 ${platform.comments.questionCount} 条高频问题`,
          detail: "评论区提问较多，可做集中答疑或在下一篇补充说明（规则分类，仅作参考）。",
        });
      }
      if (platform.comments.objectionCount > 0) {
        suggestions.push({
          id: `${idPrefix}:comments-objection`,
          platform: platform.platform,
          kind: "comment_followup",
          title: `${name}：回应 ${platform.comments.objectionCount} 条反对意见`,
          detail: "存在质疑或反对意见，可准备澄清或事实说明，避免夸大表述（规则分类，仅作参考）。",
        });
      }
      if (platform.comments.demandCount > 0) {
        suggestions.push({
          id: `${idPrefix}:comments-demand`,
          platform: platform.platform,
          kind: "comment_followup",
          title: `${name}：根据 ${platform.comments.demandCount} 条评论需求规划后续内容`,
          detail: "评论中出现明确内容需求，可在选题研究或下一条内容中安排（规则分类，仅作参考）。",
        });
      }
    }

    if (
      status === "draft" &&
      platforms.some(
        (platform) => platform.receipt.status !== "pending" || platform.traffic !== null,
      )
    ) {
      suggestions.push({
        id: "all:status-draft",
        platform: "all",
        kind: "complete",
        title: "项目状态仍为草稿",
        detail: "已有发布结果或流量记录，建议确认发布进度并更新项目状态。",
      });
    }

    const allPublishedWithTraffic =
      platforms.length > 0 &&
      platforms.every(
        (platform) =>
          platform.receipt.status === "published" && platform.traffic !== null,
      );
    if (allPublishedWithTraffic) {
      suggestions.push({
        id: "all:archive",
        platform: "all",
        kind: "archive",
        title: "已发布且有数据：整理复盘结论",
        detail: "所有已记录平台均已发布并已同步流量；可将复盘结论沉淀到选题研究，或归档该内容项目。",
      });
    }

    if (!platforms.some((platform) => platform.traffic !== null)) {
      notes.push("未同步流量数据，相关指标不按 0 计；可通过连接器同步或 CSV 导入后再复盘。");
    }
    if (!platforms.some((platform) => platform.comments.count > 0)) {
      notes.push("暂无关联到该项目的评论；评论洞察来自连接器只读同步的评论，未同步不按 0 计。");
    }
  }
  notes.push("复盘摘要与建议由确定性规则生成，仅作参考，不会修改项目内容或自动发布。");

  return {
    version: PROJECT_REVIEW_RULES_VERSION,
    generatedAt: input.now.toISOString(),
    project: {
      id: input.project.id,
      title: input.project.title,
      status,
      statusLabel: projectStatusLabel(status),
    },
    hasAnyData,
    platforms,
    summary,
    suggestions,
    notes,
    inspirations: input.inspirations.map((item) => ({
      id: item.id,
      title: item.title,
      sourceType: item.sourceType,
      status: item.status,
    })),
    dataSources: {
      traffic: {
        recordCount: input.traffic?.recordCount ?? 0,
        latestSyncedAt: input.traffic?.latestSyncedAt ?? null,
        latestStatDate: input.traffic?.latestStatDate ?? null,
      },
      comments: {
        count: input.comments.length,
        algorithmVersion: input.commentInsights?.algorithmVersion ?? null,
      },
      rulesVersion: PROJECT_REVIEW_RULES_VERSION,
    },
    aiAdvice: null,
  };
}
