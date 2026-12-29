import { weeklyReportNarrativeSchema } from "@/lib/content/ai-schemas";
import {
  prepareWeeklyReport,
  saveWeeklyReport,
} from "@/lib/report/service";
import type {
  WeeklyReportRecord,
  WeeklyReportSummary,
} from "@/lib/report/types";
import { generateObject } from "@/lib/ai";
import { toWorkbenchAiErrorMessage, type AiCallOptions } from "./errors";

export type EnhancedWeeklyReportResult =
  | {
      status: "ok";
      fallback: false;
      report: WeeklyReportRecord;
    }
  | {
      status: "fallback";
      fallback: true;
      error: string;
      summary: WeeklyReportSummary;
      markdown: string;
    };

const TRAFFIC_METRIC_WORDS = "播放|阅读|浏览量?|点赞|评论|分享|收藏|粉丝|涨粉|互动";
const FABRICATED_TRAFFIC_PATTERN = new RegExp(
  `(?:${TRAFFIC_METRIC_WORDS})[^。；\\n]{0,12}\\d|\\d[^。；\\n]{0,6}(?:${TRAFFIC_METRIC_WORDS})`,
);

export function containsFabricatedTrafficNumbers(
  text: string,
  trafficHasData: boolean,
): boolean {
  return !trafficHasData && FABRICATED_TRAFFIC_PATTERN.test(text);
}

function compactSummaryForPrompt(summary: WeeklyReportSummary) {
  return {
    weekStart: summary.weekStart,
    weekEnd: summary.weekEnd,
    publish: {
      scheduledCount: summary.publish.scheduledCount,
      publishedCount: summary.publish.publishedCount,
      pendingCount: summary.publish.pendingCount,
      entries: summary.publish.entries.map((entry) => ({
        projectTitle: entry.projectTitle,
        platformName: entry.platformName,
        scheduledAt: entry.scheduledAt,
        receiptStatus: entry.receiptStatus,
        receiptLink: entry.receiptLink,
      })),
    },
    receipts: {
      total: summary.receipts.total,
      published: summary.receipts.published,
      partial: summary.receipts.partial,
      pending: summary.receipts.pending,
      items: summary.receipts.items,
    },
    traffic: {
      hasData: summary.traffic.hasData,
      sources: summary.traffic.sources,
      missingPlatforms: summary.missingPlatforms,
      latestStatDate: summary.traffic.latestStatDate,
      totals: summary.traffic.totals,
      byPlatform: summary.traffic.byPlatform.map((platform) => ({
        platform: platform.platform,
        displayName: platform.displayName,
        hasData: platform.hasData,
        views: platform.views,
        likes: platform.likes,
        comments: platform.comments,
        shares: platform.shares,
        favorites: platform.favorites,
        interactions: platform.interactions,
        followerDelta: platform.followerDelta,
        sources: platform.sources,
        latestStatDate: platform.latestStatDate,
      })),
      topContent: summary.traffic.topContent
        ? {
            title: summary.traffic.topContent.title,
            platform: summary.traffic.topContent.platform,
            views: summary.traffic.topContent.views,
            interactions: summary.traffic.topContent.interactions,
          }
        : null,
    },
    notes: summary.notes,
    suggestions: summary.suggestions,
  };
}

function appendAiSection(
  summary: WeeklyReportSummary,
  narrative: string,
  suggestions: string[],
  markdown: string,
): { summary: WeeklyReportSummary; markdown: string } {
  const enhancedSummary: WeeklyReportSummary = {
    ...summary,
    aiNarrative: narrative,
    aiSuggestions: suggestions,
  };
  const headerReplaced = markdown.replace(
    "- 生成方式：确定性汇总（manual），不调用模型；所有数字均来自本地流量记录",
    "- 生成方式：Agent 增强（agent），确定性数字仍来自本地流量记录，AI 仅生成叙述与下周建议",
  );
  const section = [
    "## 六、AI 叙述与下周建议",
    "",
    "> 以下叙述与建议由模型基于上方确定性汇总生成，仅供参考；所有数字以上方汇总为准。",
    "",
    "### 本周叙述",
    "",
    narrative,
    "",
    "### 下周建议",
    "",
    ...suggestions.map((suggestion) => `- ${suggestion}`),
    "",
  ].join("\n");
  return {
    summary: enhancedSummary,
    markdown: `${headerReplaced.trimEnd()}\n\n${section}`,
  };
}

export async function generateWeeklyReportWithAi(
  options: AiCallOptions & { now?: Date; timeZone?: string } = {},
): Promise<EnhancedWeeklyReportResult> {
  const prepared = await prepareWeeklyReport({
    now: options.now,
    timeZone: options.timeZone,
  });
  const summaryPayload = compactSummaryForPrompt(prepared.summary);
  const system = [
    "你是自媒体内容运营工作台的周报助手。只输出符合要求的 JSON。",
    "只能依据给出的确定性汇总数据写本周叙述（narrative）与 1-5 条下周建议（nextWeekSuggestions），不得编造未给出的数字、平台表现或事件。",
    "当 traffic.hasData=false 时，必须明确说明本周无流量数据，不得在叙述或建议中编造任何播放、阅读、点赞、评论、分享、收藏、粉丝或互动数字。",
    "建议要具体、可执行、与本周数据缺口或表现相关，不使用夸大承诺。",
    "输出 JSON 对象 {\"narrative\":string,\"nextWeekSuggestions\":string[]}。",
  ].join("\n");
  const prompt = [
    `## 确定性周报汇总数据（周 ${prepared.summary.weekStart} 至 ${prepared.summary.weekEnd}）`,
    JSON.stringify(summaryPayload),
    "请基于以上数据生成本周叙述与下周建议。",
  ].join("\n\n");
  try {
    const result = await generateObject({
      schema: weeklyReportNarrativeSchema,
      system,
      prompt,
      runtime: options.runtime,
      env: options.env,
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? 30_000,
      temperature: 0.2,
    });
    const { narrative, nextWeekSuggestions } = result.object;
    const trafficHasData = prepared.summary.traffic.hasData;
    const fabricated =
      containsFabricatedTrafficNumbers(narrative, trafficHasData) ||
      nextWeekSuggestions.some((suggestion) =>
        containsFabricatedTrafficNumbers(suggestion, trafficHasData),
      );
    if (fabricated) {
      return {
        status: "fallback",
        fallback: true,
        error: "AI 周报生成失败：无流量数据时模型输出包含具体流量数字，已降级保留确定性周报。",
        summary: prepared.summary,
        markdown: prepared.markdown,
      };
    }
    const combined = appendAiSection(
      prepared.summary,
      narrative,
      nextWeekSuggestions,
      prepared.markdown,
    );
    const report = await saveWeeklyReport({
      summary: combined.summary,
      markdown: combined.markdown,
      generationMethod: "agent",
      createdAt: prepared.now,
    });
    return { status: "ok", fallback: false, report };
  } catch (error) {
    return {
      status: "fallback",
      fallback: true,
      error: `AI 周报生成失败，已保留确定性周报：${toWorkbenchAiErrorMessage(error)}`,
      summary: prepared.summary,
      markdown: prepared.markdown,
    };
  }
}
