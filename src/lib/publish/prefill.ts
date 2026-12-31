import { listAssets } from "@/lib/assets/service";
import { getVariant, type PlatformVariant } from "@/lib/content/service";
import { isPlatformId } from "@/lib/content/platforms";
import { getHardLimitViolations } from "@/lib/content/rules/spec-check";
import type { VariantCheckReport } from "@/lib/content/rules/types";
import {
  ConnectorRequestError,
  fetchConnectorStatus,
  requestConnectorDetectReceipt,
  requestConnectorPrefill,
} from "@/lib/connector/client";
import { isConnectorTokenActive } from "@/lib/connector/pairing";
import type {
  ConnectorPrefillRequest,
  ConnectorPrefillResult,
  ConnectorReceiptDetectionOutcome,
  PrefillFieldResult,
} from "@/lib/connector/types";
import { checkVariant } from "@/lib/content/rules/service";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { listProjectCalendarEntries } from "./schedule";
import { listProjectReceipts } from "./receipts";
import {
  getPublishPlatformConfig,
  type PlatformPublishConfig,
} from "./platform-config";

export type PublishPrefillOutcome = {
  ok: boolean;
  platform: string;
  message: string;
  fallbackToAssistA: boolean;
  adapterVersion: string | null;
  verifiedAt: string | null;
  fields: PrefillFieldResult[];
  manualFields: string[];
};

export type PrefillBlockingContext = {
  config: PlatformPublishConfig;
  variant: Pick<
    PlatformVariant,
    "titleCandidates" | "selectedTitleIndex" | "body"
  >;
};

export function collectPrefillBlockingReasons(
  report: VariantCheckReport,
  context: PrefillBlockingContext,
): string[] {
  const reasons: string[] = [];
  for (const violation of getHardLimitViolations(report.spec)) {
    reasons.push(
      `${violation.label}超出硬性上限（当前 ${violation.current} / 上限 ${violation.limit}）`,
    );
  }
  const seenHits = new Set<string>();
  for (const hit of report.compliance.hits) {
    if (hit.riskLevel !== "high" && hit.category !== "contact") {
      continue;
    }
    const dedupeKey = `${hit.ruleTitle}:${hit.fieldLabel}:${hit.matchedText}`;
    if (seenHits.has(dedupeKey)) {
      continue;
    }
    seenHits.add(dedupeKey);
    reasons.push(
      `${hit.ruleTitle}命中「${hit.matchedText}」（${hit.fieldLabel}）：${hit.suggestion}`,
    );
  }
  const selectedTitle =
    context.variant.titleCandidates[context.variant.selectedTitleIndex] ?? "";
  if (context.config.requiredFields.includes("title") && !selectedTitle.trim()) {
    reasons.push("必需字段「选定标题」为空");
  }
  if (context.config.requiredFields.includes("body") && !context.variant.body.trim()) {
    reasons.push("必需字段「正文/口播稿」为空");
  }
  return reasons;
}

async function connectorPublishBlocker(): Promise<string | null> {
  const status = await fetchConnectorStatus();
  if (!status.reachable) {
    return "连接器未运行，请先在本机终端执行 npm run connector，或使用发布辅助 A 手动复制发布。";
  }
  if (!status.status.riskAccepted) {
    return "连接器尚未确认风险告知，请先在连接器终端确认后再使用发布预填，或使用发布辅助 A。";
  }
  if (!status.status.paired) {
    return "连接器尚未配对，请先在「设置 → 连接设置」生成配对码并完成配对，或使用发布辅助 A。";
  }
  if (status.status.tokenId && !(await isConnectorTokenActive(status.status.tokenId))) {
    return "连接器令牌已撤销或失效，请重新配对后再使用发布预填，或使用发布辅助 A。";
  }
  return null;
}

function failureOutcome(
  platform: string,
  message: string,
  manualFields: string[],
): PublishPrefillOutcome {
  return {
    ok: false,
    platform,
    message,
    fallbackToAssistA: true,
    adapterVersion: null,
    verifiedAt: null,
    fields: [],
    manualFields,
  };
}

function toOutcome(
  platform: string,
  result: ConnectorPrefillResult,
): PublishPrefillOutcome {
  return {
    ok: result.ok,
    platform,
    message: result.message,
    fallbackToAssistA: result.fallbackToAssistA || !result.ok,
    adapterVersion: result.adapterVersion,
    verifiedAt: result.verifiedAt,
    fields: result.fields,
    manualFields: result.manualFields,
  };
}

export async function prefillVariantForPublish(
  projectId: string,
  platform: string,
): Promise<PublishPrefillOutcome> {
  const config = getPublishPlatformConfig(platform);
  if (!projectIdSchema.safeParse(projectId).success || !isPlatformId(platform) || !config) {
    return failureOutcome(platform, "项目或平台参数无效，无法预填。", []);
  }
  const manualFields = config.manualFields;
  const project = await getProject(projectId);
  if (!project) {
    return failureOutcome(platform, "项目不存在，无法预填。", manualFields);
  }
  const variant = await getVariant(projectId, platform);
  if (!variant) {
    return failureOutcome(
      platform,
      "尚未生成该平台内容，请先到「各平台内容」保存版本后再预填，或使用发布辅助 A。",
      manualFields,
    );
  }

  let report: VariantCheckReport;
  try {
    report = await checkVariant(projectId, platform);
  } catch {
    return failureOutcome(
      platform,
      "读取平台规格/合规检查结果失败，已回退发布辅助 A。",
      manualFields,
    );
  }
  const blockingReasons = collectPrefillBlockingReasons(report, { config, variant });
  if (blockingReasons.length > 0) {
    return failureOutcome(
      platform,
      `预填前校验未通过：${blockingReasons.join("；")}。请修改各平台内容后重试，或使用发布辅助 A 手动复制发布。`,
      manualFields,
    );
  }

  const blocker = await connectorPublishBlocker();
  if (blocker) {
    return failureOutcome(platform, blocker, manualFields);
  }

  const assets = await listAssets(projectId);
  const payload: ConnectorPrefillRequest = {
    platform,
    projectId,
    fields: {
      title: variant.titleCandidates[variant.selectedTitleIndex] ?? "",
      body: variant.body,
      tags: variant.tags,
      intro: variant.intro,
      coverText: variant.coverText,
    },
    assets: assets.map((asset) => ({
      filename: asset.filename,
      mimeType: asset.mimeType,
      storagePath: asset.storagePath,
    })),
  };

  try {
    const result = await requestConnectorPrefill(payload);
    return toOutcome(platform, result);
  } catch (error) {
    if (error instanceof ConnectorRequestError) {
      return failureOutcome(
        platform,
        `预填失败：${error.message} 已回退发布辅助 A，请使用复制引导手动发布。`,
        manualFields,
      );
    }
    return failureOutcome(
      platform,
      "预填失败：连接器请求异常，已回退发布辅助 A，请使用复制引导手动发布。",
      manualFields,
    );
  }
}

export function computeReceiptMatchWindow(input: {
  now: Date;
  receiptPublishedAt: Date | null;
  scheduledAt: Date | null;
}): { windowStart: string; windowEnd: string } {
  const DAY_MS = 24 * 60 * 60 * 1000;
  if (input.receiptPublishedAt) {
    return {
      windowStart: new Date(input.receiptPublishedAt.getTime() - DAY_MS).toISOString(),
      windowEnd: new Date(input.receiptPublishedAt.getTime() + DAY_MS).toISOString(),
    };
  }
  if (input.scheduledAt) {
    return {
      windowStart: new Date(input.scheduledAt.getTime() - DAY_MS).toISOString(),
      windowEnd: new Date(input.scheduledAt.getTime() + DAY_MS).toISOString(),
    };
  }
  return {
    windowStart: new Date(input.now.getTime() - 30 * DAY_MS).toISOString(),
    windowEnd: new Date(input.now.getTime() + DAY_MS).toISOString(),
  };
}

export async function detectPublishReceiptForVariant(
  projectId: string,
  platform: string,
  now: Date = new Date(),
): Promise<ConnectorReceiptDetectionOutcome> {
  const fail = (message: string): ConnectorReceiptDetectionOutcome => ({
    ok: false,
    platform: platform as ConnectorReceiptDetectionOutcome["platform"],
    status: "failed",
    message,
    errorKind: null,
    errorMessage: message,
    adapterVersion: "",
    verifiedAt: null,
    candidateCount: 0,
    receipt: null,
  });
  if (!projectIdSchema.safeParse(projectId).success || !isPlatformId(platform)) {
    return fail("项目或平台参数无效，无法检测发布结果。");
  }
  const project = await getProject(projectId);
  if (!project) {
    return fail("项目不存在，无法检测发布结果。");
  }
  const variant = await getVariant(projectId, platform);
  if (!variant) {
    return fail("尚未生成该平台内容，无法检测发布结果，请手动填写发布结果。");
  }
  const title = (variant.titleCandidates[variant.selectedTitleIndex] ?? "").trim();
  if (!title) {
    return fail("该平台内容尚未选定标题，无法匹配发布结果，请手动填写发布结果。");
  }
  const blocker = await connectorPublishBlocker();
  if (blocker) {
    return fail(blocker);
  }

  const [receipts, entries] = await Promise.all([
    listProjectReceipts(projectId),
    listProjectCalendarEntries(projectId),
  ]);
  const receipt = receipts.find((item) => item.platform === platform);
  const platformEntries = entries
    .filter((entry) => entry.platform === platform)
    .sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime());
  const window = computeReceiptMatchWindow({
    now,
    receiptPublishedAt: receipt?.publishedAt ?? null,
    scheduledAt: platformEntries[0]?.scheduledAt ?? null,
  });

  try {
    return await requestConnectorDetectReceipt({
      projectId,
      platform,
      title,
      link: receipt?.link ?? null,
      windowStart: window.windowStart,
      windowEnd: window.windowEnd,
    });
  } catch (error) {
    if (error instanceof ConnectorRequestError) {
      return fail(`检测发布结果失败：${error.message}`);
    }
    return fail("检测发布结果失败：连接器请求异常，请手动填写发布结果。");
  }
}
