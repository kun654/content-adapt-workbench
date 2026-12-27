import { getPlatformConfig, isPlatformId, PLATFORM_IDS, type PlatformId } from "@/lib/content/platforms";
import {
  RECEIPT_STATUS_LABELS,
  receiptStatusLabel,
  type ReceiptStatus,
} from "@/lib/publish/types";
import { DEFAULT_TIME_ZONE, toDateKey } from "@/lib/shared/time";
import { formatDateTime, formatWeekRangeLabel } from "@/lib/shared/format";
import { TRAFFIC_SOURCE_LABELS } from "@/lib/connector/types";
import { summarizeTraffic, type TrafficWorkSummary } from "@/lib/traffic/summary";
import type { TrafficSource, TrafficSummaryRecord } from "@/lib/traffic/types";
import type {
  WeeklyReportEntryInput,
  WeeklyReportPublishItem,
  WeeklyReportReceiptInput,
  WeeklyReportReceiptItem,
  WeeklyReportSummary,
} from "./types";

const MAX_MARKDOWN_WORKS = 10;

const PLATFORM_ORDER = new Map(PLATFORM_IDS.map((platform, index) => [platform, index]));

function timeOf(value: Date | string | null): number | null {
  if (value === null) return null;
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function toIso(value: Date | string): string {
  const time = timeOf(value);
  return new Date(time ?? 0).toISOString();
}

function toReceiptStatus(value: string): ReceiptStatus {
  return value === "published" || value === "partial" || value === "pending"
    ? value
    : "pending";
}

function platformName(platform: string): string {
  return getPlatformConfig(platform)?.name ?? platform;
}

function platformSortKey(platform: PlatformId): number {
  return PLATFORM_ORDER.get(platform) ?? Number.MAX_SAFE_INTEGER;
}

function signed(value: number | null): string {
  if (value === null) {
    return "—";
  }
  return value > 0 ? `+${value}` : String(value);
}

function sourceLabel(sources: readonly TrafficSource[]): string {
  if (sources.length === 0) return "—";
  return sources.map((source) => TRAFFIC_SOURCE_LABELS[source]).join("、");
}

function mdCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function formatLocal(value: Date | string | null, timeZone: string): string {
  if (!value) return "—";
  const time = timeOf(value);
  if (time === null) return "—";
  return formatDateTime(new Date(time), timeZone);
}

function workRow(work: TrafficWorkSummary): string {
  return `| ${mdCell(work.title)} | ${platformName(work.platform)} | ${work.statDate} | ${work.views} | ${work.likes} | ${work.comments} | ${work.shares} | ${work.favorites} | ${work.interactions} | ${TRAFFIC_SOURCE_LABELS[work.source]} |`;
}

export function buildWeeklyReport(input: {
  weekStart: string;
  weekEnd: string;
  entries: WeeklyReportEntryInput[];
  receipts: WeeklyReportReceiptInput[];
  trafficRecords: TrafficSummaryRecord[];
  timeZone?: string;
}): { summary: WeeklyReportSummary; markdown: string } {
  const timeZone = input.timeZone ?? DEFAULT_TIME_ZONE;
  const { weekStart, weekEnd } = input;

  const inWeek = (value: Date | string | null): boolean => {
    const time = timeOf(value);
    if (time === null) return false;
    const key = toDateKey(new Date(time), timeZone);
    return key >= weekStart && key <= weekEnd;
  };

  const entries: WeeklyReportPublishItem[] = input.entries
    .filter((entry) => isPlatformId(entry.platform) && inWeek(entry.scheduledAt))
    .map((entry) => ({
      entryId: entry.id,
      projectId: entry.projectId,
      projectTitle: entry.projectTitle,
      platform: entry.platform as PlatformId,
      platformName: platformName(entry.platform),
      scheduledAt: toIso(entry.scheduledAt),
      receiptStatus: toReceiptStatus(entry.receiptStatus),
      receiptPublishedAt: entry.receiptPublishedAt ? toIso(entry.receiptPublishedAt) : null,
      receiptLink: entry.receiptLink,
    }))
    .sort((a, b) => {
      const timeDiff = Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt);
      if (timeDiff !== 0) return timeDiff;
      const platformDiff = platformSortKey(a.platform) - platformSortKey(b.platform);
      if (platformDiff !== 0) return platformDiff;
      const titleDiff = a.projectTitle.localeCompare(b.projectTitle);
      if (titleDiff !== 0) return titleDiff;
      return a.entryId < b.entryId ? -1 : a.entryId > b.entryId ? 1 : 0;
    });

  const receipts: WeeklyReportReceiptItem[] = input.receipts
    .filter(
      (receipt) =>
        isPlatformId(receipt.platform) &&
        receipt.publishedAt !== null &&
        inWeek(receipt.publishedAt),
    )
    .map((receipt) => ({
      projectId: receipt.projectId,
      projectTitle: receipt.projectTitle,
      platform: receipt.platform as PlatformId,
      platformName: platformName(receipt.platform),
      status: toReceiptStatus(receipt.status),
      publishedAt: receipt.publishedAt ? toIso(receipt.publishedAt) : null,
      link: receipt.link,
    }))
    .sort((a, b) => {
      const timeDiff = Date.parse(a.publishedAt ?? "") - Date.parse(b.publishedAt ?? "");
      if (timeDiff !== 0) return timeDiff;
      const platformDiff = platformSortKey(a.platform) - platformSortKey(b.platform);
      if (platformDiff !== 0) return platformDiff;
      const titleDiff = a.projectTitle.localeCompare(b.projectTitle);
      if (titleDiff !== 0) return titleDiff;
      return a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0;
    });

  const traffic = summarizeTraffic(input.trafficRecords, {
    startKey: weekStart,
    endKey: weekEnd,
    timeZone,
  });

  const publishedCount = entries.filter((entry) => entry.receiptStatus === "published").length;
  const pendingCount = entries.length - publishedCount;

  const notes: string[] = [];
  const missingNames = traffic.missingPlatforms.map((platform) => platformName(platform));
  if (!traffic.hasData) {
    notes.push(
      `本周（${weekStart} 至 ${weekEnd}）四个平台均无流量数据：未同步连接器、未导入 CSV，也未加载演示数据。`,
    );
  } else if (missingNames.length > 0) {
    notes.push(`缺少本周流量数据的平台：${missingNames.join("、")}（尚未同步或本周无记录）。`);
  }
  if (
    traffic.hasData &&
    traffic.latestStatDate !== null &&
    traffic.latestStatDate < weekEnd
  ) {
    notes.push(
      `流量数据的最新统计日期为 ${traffic.latestStatDate}，尚未覆盖到本周结束（${weekEnd}）。`,
    );
  }
  if (traffic.sources.includes("demo")) {
    notes.push("当前流量包含演示数据（source=demo），仅用于体验功能，不代表真实平台表现。");
  }
  if (traffic.sources.includes("csv")) {
    notes.push("当前流量包含 CSV 兜底导入数据（source=csv）。");
  }

  const suggestions: string[] = [];
  if (missingNames.length > 0) {
    suggestions.push(
      `到「数据」页为缺少数据的平台补充流量：${missingNames.join("、")}（同步连接器、导入 CSV 或加载演示数据）。`,
    );
  }
  if (traffic.sources.includes("demo")) {
    suggestions.push("当前含演示数据，建议用连接器同步或 CSV 导入真实数据替换演示数据。");
  }
  if (pendingCount > 0) {
    suggestions.push(`核对 ${pendingCount} 条尚未标记已发布的排期回执，发布后补录回执链接。`);
  }
  const missingLinks = receipts.filter(
    (receipt) => receipt.status !== "pending" && !receipt.link,
  ).length;
  if (missingLinks > 0) {
    suggestions.push(`为 ${missingLinks} 条已发布回执补全发布链接。`);
  }
  if (entries.length === 0 && receipts.length === 0) {
    suggestions.push("本周暂无发布排期或回执；可在发布日历为内容项目安排排期。");
  }
  if (traffic.topContent) {
    const topTitle = traffic.topContent.title.replace(/\s+/g, " ").trim();
    suggestions.push(
      `复盘本周表现最好的内容《${topTitle}》（${platformName(traffic.topContent.platform)}，播放/阅读 ${traffic.topContent.views}、互动 ${traffic.topContent.interactions}），沉淀可复用的选题或标题。`,
    );
  }
  if (suggestions.length === 0) {
    suggestions.push("保持每周同步流量与复核发布排期的节奏。");
  }

  const summary: WeeklyReportSummary = {
    weekStart,
    weekEnd,
    publish: {
      scheduledCount: entries.length,
      publishedCount,
      pendingCount,
      entries,
    },
    receipts: {
      total: receipts.length,
      published: receipts.filter((receipt) => receipt.status === "published").length,
      partial: receipts.filter((receipt) => receipt.status === "partial").length,
      pending: receipts.filter((receipt) => receipt.status === "pending").length,
      items: receipts,
    },
    traffic,
    missingPlatforms: traffic.missingPlatforms,
    notes,
    suggestions,
  };

  const lines: string[] = [];
  lines.push(`# 周报：${weekStart} 至 ${weekEnd}`);
  lines.push("");
  lines.push(`- 周期：${formatWeekRangeLabel(weekStart, weekEnd)}（周一至周日，${timeZone}）`);
  lines.push("- 生成方式：确定性汇总（manual），不调用模型；所有数字均来自本地流量记录");
  lines.push("");

  lines.push("## 一、本周发布与回执");
  lines.push("");
  lines.push(`- 排期总数：${entries.length}；已发布：${publishedCount}；待发布：${pendingCount}`);
  lines.push("");
  if (entries.length === 0) {
    lines.push("本周没有发布排期。");
  } else {
    lines.push("| 项目 | 平台 | 计划时间 | 回执状态 | 发布时间 | 链接 |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const entry of entries) {
      lines.push(
        `| ${mdCell(entry.projectTitle)} | ${entry.platformName} | ${formatLocal(entry.scheduledAt, timeZone)} | ${receiptStatusLabel(entry.receiptStatus)} | ${formatLocal(entry.receiptPublishedAt, timeZone)} | ${entry.receiptLink ? mdCell(entry.receiptLink) : "—"} |`,
      );
    }
  }
  lines.push("");
  lines.push("### 本周发布回执");
  lines.push("");
  lines.push(
    `- 回执总数：${summary.receipts.total}；已发布：${summary.receipts.published}；部分发布：${summary.receipts.partial}`,
  );
  lines.push("");
  if (receipts.length === 0) {
    lines.push("本周没有发布时间落在本周期内的回执。");
  } else {
    lines.push("| 项目 | 平台 | 回执状态 | 发布时间 | 链接 |");
    lines.push("| --- | --- | --- | --- | --- |");
    for (const receipt of receipts) {
      lines.push(
        `| ${mdCell(receipt.projectTitle)} | ${receipt.platformName} | ${RECEIPT_STATUS_LABELS[receipt.status]} | ${formatLocal(receipt.publishedAt, timeZone)} | ${receipt.link ? mdCell(receipt.link) : "—"} |`,
      );
    }
  }
  lines.push("");

  lines.push("## 二、流量汇总");
  lines.push("");
  if (!traffic.hasData) {
    lines.push("本周四个平台均无流量数据，无法给出播放、互动与涨粉数字。");
  } else {
    lines.push(`- 数据来源：${sourceLabel(traffic.sources)}`);
    lines.push(
      `- 覆盖平台：${traffic.platforms.length - traffic.missingPlatforms.length} / ${traffic.platforms.length}`,
    );
    lines.push(
      `- 合计：播放/阅读 ${traffic.totals.views}；点赞 ${traffic.totals.likes}；评论 ${traffic.totals.comments}；分享 ${traffic.totals.shares}；收藏 ${traffic.totals.favorites}；互动合计 ${traffic.totals.interactions}；粉丝变化 ${signed(traffic.totals.followerDelta)}`,
    );
  }
  lines.push("");
  lines.push("### 按平台汇总");
  lines.push("");
  lines.push("| 平台 | 播放/阅读 | 点赞 | 评论 | 分享 | 收藏 | 互动合计 | 粉丝变化 | 数据来源 | 最新数据日期 |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const platform of traffic.byPlatform) {
    if (!platform.hasData) {
      lines.push(`| ${platform.displayName} | — | — | — | — | — | — | — | — | — |`);
    } else {
      lines.push(
        `| ${platform.displayName} | ${platform.views} | ${platform.likes} | ${platform.comments} | ${platform.shares} | ${platform.favorites} | ${platform.interactions} | ${signed(platform.followerDelta)} | ${sourceLabel(platform.sources)} | ${platform.latestStatDate ?? "—"} |`,
      );
    }
  }
  lines.push("");
  lines.push("### 按内容汇总");
  lines.push("");
  if (traffic.works.length === 0) {
    lines.push("本周暂无内容流量记录。");
  } else {
    lines.push("| 标题 | 平台 | 统计日期 | 播放/阅读 | 点赞 | 评论 | 分享 | 收藏 | 互动合计 | 数据来源 |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const work of traffic.works.slice(0, MAX_MARKDOWN_WORKS)) {
      lines.push(workRow(work));
    }
    if (traffic.works.length > MAX_MARKDOWN_WORKS) {
      lines.push("");
      lines.push(
        `仅展示播放/阅读前 ${MAX_MARKDOWN_WORKS} 条内容，共 ${traffic.works.length} 条；完整数据保存在 summary_json。`,
      );
    }
  }
  lines.push("");

  lines.push("## 三、表现最好的内容");
  lines.push("");
  if (!traffic.topContent) {
    lines.push("本周暂无流量数据，无法评选表现最好的内容。");
  } else {
    const top = traffic.topContent;
    const topTitle = top.title.replace(/\s+/g, " ").trim();
    lines.push(`本周表现最好的内容：**《${topTitle}》**`);
    lines.push("");
    lines.push(`- 平台：${platformName(top.platform)}`);
    lines.push(`- 统计日期：${top.statDate}`);
    lines.push(
      `- 播放/阅读：${top.views}；点赞：${top.likes}；评论：${top.comments}；分享：${top.shares}；收藏：${top.favorites}；互动合计：${top.interactions}；粉丝变化：${signed(top.followerDelta)}`,
    );
    lines.push(`- 数据来源：${TRAFFIC_SOURCE_LABELS[top.source]}`);
  }
  lines.push("");

  lines.push("## 四、数据缺失与未同步平台提示");
  lines.push("");
  if (notes.length === 0) {
    lines.push("四个平台均有本周流量数据，且数据已覆盖到周期结束。");
  } else {
    for (const note of notes) {
      lines.push(`- ${note}`);
    }
  }
  lines.push("");

  lines.push("## 五、基础待办建议");
  lines.push("");
  for (const suggestion of suggestions) {
    lines.push(`- ${suggestion}`);
  }
  lines.push("");

  return { summary, markdown: lines.join("\n") };
}
