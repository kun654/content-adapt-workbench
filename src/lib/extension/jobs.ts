import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, lte, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { publishJobs } from "@/lib/db/schema";
import { listAssets, type AssetRecord } from "@/lib/assets/service";
import { getPlatformConfig, isPlatformId, type PlatformId } from "@/lib/content/platforms";
import { checkVariant } from "@/lib/content/rules/service";
import { getVariant } from "@/lib/content/service";
import { getProject } from "@/lib/projects/service";
import { projectIdSchema } from "@/lib/projects/validation";
import { collectPrefillBlockingReasons } from "@/lib/publish/prefill";
import { getPublishPlatformConfig } from "@/lib/publish/platform-config";
import { updateProjectStatus } from "@/lib/publish/inventory";
import { upsertPublishReceipt } from "@/lib/publish/receipts";
import {
  EXTENSION_PLATFORM_CAPABILITIES,
  PUBLISH_JOB_BLOCKING_STATUSES,
  ExtensionConflictError,
  ExtensionNotFoundError,
  ExtensionValidationError,
  isPublishJobErrorKind,
  isPublishJobMode,
  isPublishJobResultStatus,
  type PublishJobErrorKind,
  type PublishJobMediaKind,
  type PublishJobMode,
  type PublishJobResultStatus,
  type PublishJobSource,
  type PublishJobStatus,
  type PublishJobView,
} from "./types";

export const PUBLISH_JOB_LEASE_MS = 5 * 60 * 1000;
const MAX_JOB_STEPS = 30;

type PublishJobRow = typeof publishJobs.$inferSelect;

const jobColumns = {
  id: publishJobs.id,
  projectId: publishJobs.projectId,
  platform: publishJobs.platform,
  mediaKind: publishJobs.mediaKind,
  mode: publishJobs.mode,
  source: publishJobs.source,
  calendarEntryId: publishJobs.calendarEntryId,
  status: publishJobs.status,
  errorKind: publishJobs.errorKind,
  errorMessage: publishJobs.errorMessage,
  resultUrl: publishJobs.resultUrl,
  externalId: publishJobs.externalId,
  stepsJson: publishJobs.stepsJson,
  deviceId: publishJobs.deviceId,
  createdAt: publishJobs.createdAt,
  updatedAt: publishJobs.updatedAt,
  startedAt: publishJobs.startedAt,
  lastHeartbeatAt: publishJobs.lastHeartbeatAt,
  submittedAt: publishJobs.submittedAt,
  finishedAt: publishJobs.finishedAt,
};

function toJobView(row: PublishJobRow): PublishJobView {
  return {
    id: row.id,
    projectId: row.projectId,
    platform: row.platform,
    mediaKind: row.mediaKind,
    mode: row.mode,
    source: row.source,
    calendarEntryId: row.calendarEntryId,
    status: row.status,
    errorKind: row.errorKind,
    errorMessage: row.errorMessage,
    resultUrl: row.resultUrl,
    externalId: row.externalId,
    steps: Array.isArray(row.stepsJson) ? row.stepsJson : [],
    deviceId: row.deviceId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    startedAt: row.startedAt,
    lastHeartbeatAt: row.lastHeartbeatAt,
    submittedAt: row.submittedAt,
    finishedAt: row.finishedAt,
  };
}

function appendStep(steps: string[], step: string, now: Date): string[] {
  const clean = step.trim().slice(0, 200);
  if (!clean) return steps;
  const next = [...steps, `${now.toISOString()} ${clean}`];
  return next.length > MAX_JOB_STEPS ? next.slice(next.length - MAX_JOB_STEPS) : next;
}

function sanitizeResultUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function resolveMediaAssets(
  projectId: string,
  platform: PlatformId,
): Promise<{ mediaKind: PublishJobMediaKind; assets: AssetRecord[] }> {
  const capability = EXTENSION_PLATFORM_CAPABILITIES[platform];
  const all = await listAssets(projectId);
  const videos = all.filter((asset) => asset.mimeType.startsWith("video/"));
  const images = all.filter((asset) => asset.mimeType.startsWith("image/"));

  if (platform === "wechat") {
    if (videos.length > 0) {
      throw new ExtensionValidationError("公众号暂不支持视频素材，请先移除视频素材。");
    }
    return { mediaKind: "image", assets: [] };
  }
  if (platform === "shipinhao") {
    if (videos.length === 0) {
      throw new ExtensionValidationError("视频号仅支持视频素材，请先上传一个视频。");
    }
    if (videos.length > 1) {
      throw new ExtensionValidationError("视频号一次只能发布一个视频素材，请仅保留一个视频。");
    }
    return { mediaKind: "video", assets: [videos[0]] };
  }
  if (videos.length > 0) {
    if (videos.length > 1) {
      throw new ExtensionValidationError("一次只能发布一个视频素材，请仅保留一个视频或改用纯图片素材。");
    }
    if (!capability.mediaKinds.includes("video")) {
      throw new ExtensionValidationError(`${capability.displayName}不支持视频素材。`);
    }
    return { mediaKind: "video", assets: [videos[0]] };
  }
  if (images.length === 0) {
    throw new ExtensionValidationError("尚未上传图片或视频素材，无法发布。");
  }
  if (!capability.mediaKinds.includes("image")) {
    throw new ExtensionValidationError(`${capability.displayName}不支持图片素材。`);
  }
  return { mediaKind: "image", assets: images };
}

async function validateVariantForJob(projectId: string, platform: PlatformId): Promise<void> {
  const variant = await getVariant(projectId, platform);
  if (!variant) {
    throw new ExtensionValidationError("尚未生成该平台内容，请先保存平台版本后再发布。");
  }
  const config = getPublishPlatformConfig(platform);
  if (!config) {
    throw new ExtensionValidationError("不支持的平台");
  }
  let report;
  try {
    report = await checkVariant(projectId, platform);
  } catch {
    throw new ExtensionValidationError("读取平台规格/合规检查结果失败，请稍后重试。");
  }
  const reasons = collectPrefillBlockingReasons(report, { config, variant });
  if (reasons.length > 0) {
    throw new ExtensionValidationError(`发布前校验未通过：${reasons.join("；")}`);
  }
}

export type CreatePublishJobInput = {
  projectId: string;
  platform: string;
  mode: string;
  source?: PublishJobSource;
  calendarEntryId?: string | null;
};

export type ValidatedPublishJobRequest = {
  projectId: string;
  platform: PlatformId;
  mode: PublishJobMode;
  mediaKind: PublishJobMediaKind;
  source: PublishJobSource;
  calendarEntryId: string | null;
};

export async function validatePublishJobRequest(
  input: CreatePublishJobInput,
): Promise<ValidatedPublishJobRequest> {
  if (!projectIdSchema.safeParse(input.projectId).success) {
    throw new ExtensionValidationError("项目 ID 无效");
  }
  if (!isPlatformId(input.platform)) {
    throw new ExtensionValidationError("不支持的平台");
  }
  if (!isPublishJobMode(input.mode)) {
    throw new ExtensionValidationError("发布模式无效");
  }
  const platform = input.platform;
  const mode = input.mode;
  const capability = EXTENSION_PLATFORM_CAPABILITIES[platform];
  if (mode === "publish" && !capability.autoPublish) {
    throw new ExtensionValidationError(
      `${capability.displayName}仅支持「填好待确认」，不能自动提交发布。`,
    );
  }
  const project = await getProject(input.projectId);
  if (!project) {
    throw new ExtensionNotFoundError("项目不存在");
  }
  await validateVariantForJob(input.projectId, platform);
  const { mediaKind } = await resolveMediaAssets(input.projectId, platform);
  if (!capability.mediaKinds.includes(mediaKind)) {
    throw new ExtensionValidationError(
      `${capability.displayName}不支持${mediaKind === "video" ? "视频" : "图片"}素材。`,
    );
  }
  return {
    projectId: input.projectId,
    platform,
    mode,
    mediaKind,
    source: input.source ?? "manual",
    calendarEntryId: input.calendarEntryId ?? null,
  };
}

export async function createPublishJob(
  input: CreatePublishJobInput,
  now = new Date(),
): Promise<PublishJobView> {
  const validated = await validatePublishJobRequest(input);
  const capability = EXTENSION_PLATFORM_CAPABILITIES[validated.platform];
  const db = await getDb();
  const jobId = randomUUID();
  const inserted = db.transaction((tx) => {
    const blocking = tx
      .select(jobColumns)
      .from(publishJobs)
      .where(
        and(
          eq(publishJobs.projectId, validated.projectId),
          eq(publishJobs.platform, validated.platform),
          inArray(publishJobs.status, [...PUBLISH_JOB_BLOCKING_STATUSES]),
        ),
      )
      .get();
    if (blocking) {
      throw new ExtensionConflictError(
        `该作品在${capability.displayName}已有进行中的发布任务（${blocking.status}），请先处理或取消。`,
        blocking.id,
        blocking.status,
      );
    }
    return tx
      .insert(publishJobs)
      .values({
        id: jobId,
        projectId: validated.projectId,
        platform: validated.platform,
        mediaKind: validated.mediaKind,
        mode: validated.mode,
        source: validated.source,
        calendarEntryId: validated.calendarEntryId,
        status: "queued",
        stepsJson: [],
        createdAt: now,
        updatedAt: now,
      })
      .returning(jobColumns)
      .get();
  });
  return toJobView(inserted);
}

export async function getPublishJob(id: string): Promise<PublishJobView | null> {
  const db = await getDb();
  const row = await db.select(jobColumns).from(publishJobs).where(eq(publishJobs.id, id)).get();
  return row ? toJobView(row) : null;
}

export async function listProjectPublishJobs(
  projectId: string,
  limit = 20,
): Promise<PublishJobView[]> {
  if (!projectIdSchema.safeParse(projectId).success) {
    return [];
  }
  const db = await getDb();
  const rows = await db
    .select(jobColumns)
    .from(publishJobs)
    .where(eq(publishJobs.projectId, projectId))
    .orderBy(desc(publishJobs.createdAt))
    .limit(limit);
  return rows.map(toJobView);
}

export async function listCalendarEntryPublishJobIds(
  calendarEntryIds: string[],
): Promise<Set<string>> {
  if (calendarEntryIds.length === 0) return new Set();
  const db = await getDb();
  const rows = await db
    .select({ calendarEntryId: publishJobs.calendarEntryId })
    .from(publishJobs)
    .where(inArray(publishJobs.calendarEntryId, calendarEntryIds));
  const set = new Set<string>();
  for (const row of rows) {
    if (row.calendarEntryId) set.add(row.calendarEntryId);
  }
  return set;
}

export async function listProjectPublishJobSummaries(): Promise<
  Map<string, { status: PublishJobStatus; platform: string }>
> {
  const db = await getDb();
  const rows = await db
    .select({
      projectId: publishJobs.projectId,
      platform: publishJobs.platform,
      status: publishJobs.status,
      createdAt: publishJobs.createdAt,
    })
    .from(publishJobs)
    .where(inArray(publishJobs.status, [...PUBLISH_JOB_BLOCKING_STATUSES]))
    .orderBy(desc(publishJobs.createdAt));
  const map = new Map<string, { status: PublishJobStatus; platform: string }>();
  for (const row of rows) {
    if (!map.has(row.projectId)) {
      map.set(row.projectId, { status: row.status, platform: row.platform });
    }
  }
  return map;
}

export async function recoverStalePublishJobs(
  now = new Date(),
  leaseMs = PUBLISH_JOB_LEASE_MS,
): Promise<number> {
  const db = await getDb();
  const cutoff = new Date(now.getTime() - leaseMs);
  return db.transaction((tx) => {
    const stale = tx
      .select(jobColumns)
      .from(publishJobs)
      .where(
        and(
          eq(publishJobs.status, "running"),
          or(
            isNull(publishJobs.lastHeartbeatAt),
            lte(publishJobs.lastHeartbeatAt, cutoff),
          ),
        ),
      )
      .all();
    let recovered = 0;
    for (const job of stale) {
      const submitted = job.submittedAt !== null;
      const nextStatus: PublishJobStatus = submitted ? "submission_unknown" : "failed";
      const errorKind: PublishJobErrorKind = submitted ? "submit_unconfirmed" : "timeout";
      const errorMessage = submitted
        ? "扩展在提交后超时未回报，结果可能已发布，请到平台核对后再处理。"
        : "扩展执行超时，尚未确认提交发布。";
      tx.update(publishJobs)
        .set({
          status: nextStatus,
          errorKind,
          errorMessage,
          finishedAt: now,
          updatedAt: now,
          stepsJson: appendStep(job.stepsJson, "扩展心跳超时，任务已停止等待", now),
        })
        .where(eq(publishJobs.id, job.id))
        .run();
      recovered += 1;
    }
    return recovered;
  });
}

export async function claimNextPublishJob(
  deviceId: string,
  now = new Date(),
): Promise<PublishJobView | null> {
  await recoverStalePublishJobs(now);
  const db = await getDb();
  const claimed = db.transaction((tx) => {
    const next = tx
      .select(jobColumns)
      .from(publishJobs)
      .where(eq(publishJobs.status, "queued"))
      .orderBy(asc(publishJobs.createdAt))
      .limit(1)
      .get();
    if (!next) return null;
    return tx
      .update(publishJobs)
      .set({
        status: "running",
        deviceId,
        startedAt: now,
        lastHeartbeatAt: now,
        updatedAt: now,
        stepsJson: appendStep(next.stepsJson, "扩展已领取任务", now),
      })
      .where(eq(publishJobs.id, next.id))
      .returning(jobColumns)
      .get();
  });
  return claimed ? toJobView(claimed) : null;
}

export type PublishJobPayload = {
  jobId: string;
  projectId: string;
  platform: PlatformId;
  mode: PublishJobMode;
  mediaKind: PublishJobMediaKind;
  fields: {
    title: string;
    body: string;
    tags: string[];
    intro: string;
    coverText: string;
  };
  assets: {
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    downloadUrl: string;
  }[];
};

export async function buildPublishJobPayload(
  job: PublishJobView,
): Promise<PublishJobPayload> {
  const platform = job.platform;
  if (!isPlatformId(platform)) {
    throw new ExtensionValidationError("任务平台无效");
  }
  const variant = await getVariant(job.projectId, platform);
  if (!variant) {
    throw new ExtensionValidationError("平台内容已不存在");
  }
  const capability = EXTENSION_PLATFORM_CAPABILITIES[platform];
  const media = await resolveMediaAssets(job.projectId, platform);
  const assets = capability.uploadsMedia ? media.assets : [];
  return {
    jobId: job.id,
    projectId: job.projectId,
    platform,
    mode: job.mode,
    mediaKind: job.mediaKind,
    fields: {
      title: variant.titleCandidates[variant.selectedTitleIndex] ?? variant.titleCandidates[0] ?? "",
      body: variant.body,
      tags: variant.tags,
      intro: variant.intro,
      coverText: variant.coverText,
    },
    assets: assets.map((asset) => ({
      id: asset.id,
      filename: asset.filename,
      mimeType: asset.mimeType,
      size: asset.size,
      downloadUrl: `/api/extension/jobs/${job.id}/assets/${asset.id}`,
    })),
  };
}

function assertOwnedRunningJob(
  job: PublishJobRow | undefined,
  deviceId: string,
  action: string,
): PublishJobRow {
  if (!job || job.deviceId !== deviceId) {
    throw new ExtensionNotFoundError("发布任务不存在");
  }
  if (job.status !== "running") {
    throw new ExtensionConflictError(
      `任务当前状态为 ${job.status}，不能${action}`,
      job.id,
      job.status,
    );
  }
  return job;
}

export async function recordPublishJobEvent(
  deviceId: string,
  jobId: string,
  input: { step?: unknown; message?: unknown; heartbeat?: unknown },
  now = new Date(),
): Promise<PublishJobView> {
  const db = await getDb();
  const existing = db.select(jobColumns).from(publishJobs).where(eq(publishJobs.id, jobId)).get();
  if (input.heartbeat === true) {
    const job = assertOwnedRunningJob(existing, deviceId, "更新心跳");
    await db
      .update(publishJobs)
      .set({ lastHeartbeatAt: now, updatedAt: now })
      .where(eq(publishJobs.id, jobId));
    return toJobView(job);
  }
  const step = typeof input.step === "string" ? input.step.trim() : "";
  if (!step) {
    throw new ExtensionValidationError("缺少进度步骤");
  }
  const detail = typeof input.message === "string" ? input.message.trim().slice(0, 500) : "";
  const text = detail ? `${step}：${detail}` : step;
  const job = assertOwnedRunningJob(existing, deviceId, "更新进度");
  const isSubmitStep = /submit|publish[-_ ]?button|click[-_ ]?publish|提交|发布按钮/i.test(step);
  const [row] = await db
    .update(publishJobs)
    .set({
      stepsJson: appendStep(job.stepsJson, text, now),
      lastHeartbeatAt: now,
      updatedAt: now,
      submittedAt: job.submittedAt ?? (isSubmitStep ? now : null),
    })
    .where(eq(publishJobs.id, jobId))
    .returning(jobColumns);
  return toJobView(row);
}

export type FinishPublishJobInput = {
  status: unknown;
  errorKind?: unknown;
  errorMessage?: unknown;
  resultUrl?: unknown;
  externalId?: unknown;
};

async function applyPublishedSideEffects(
  job: PublishJobView,
  resultUrl: string | null,
  now = new Date(),
): Promise<void> {
  await upsertPublishReceipt({
    projectId: job.projectId,
    platform: job.platform,
    status: "published",
    publishedAt: now.toISOString(),
    link: resultUrl ?? "",
    source: "extension",
  });
  await updateProjectStatus({ projectId: job.projectId, status: "published" }).catch(() => undefined);
}

export async function finishPublishJob(
  deviceId: string,
  jobId: string,
  input: FinishPublishJobInput,
  now = new Date(),
): Promise<PublishJobView> {
  const statusRaw = typeof input.status === "string" ? input.status : "";
  if (!isPublishJobResultStatus(statusRaw)) {
    throw new ExtensionValidationError("任务结果状态无效");
  }
  const status: PublishJobResultStatus = statusRaw;
  const errorKindRaw = typeof input.errorKind === "string" ? input.errorKind : "";
  const errorKind: PublishJobErrorKind | null = isPublishJobErrorKind(errorKindRaw)
    ? errorKindRaw
    : status === "failed"
      ? "extension_error"
      : status === "submission_unknown"
        ? "submit_unconfirmed"
        : status === "needs_user"
          ? null
          : null;
  const errorMessage =
    typeof input.errorMessage === "string" ? input.errorMessage.trim().slice(0, 1000) || null : null;
  const resultUrl = sanitizeResultUrl(input.resultUrl);
  const externalId =
    typeof input.externalId === "string" ? input.externalId.trim().slice(0, 200) || null : null;
  const db = await getDb();

  const updated = db.transaction((tx) => {
    const job = tx.select(jobColumns).from(publishJobs).where(eq(publishJobs.id, jobId)).get();
    if (!job || job.deviceId !== deviceId) {
      throw new ExtensionNotFoundError("发布任务不存在");
    }
    if (job.status === status) {
      return job;
    }
    if (job.status === "published") {
      throw new ExtensionConflictError("任务已发布，不能改写结果", job.id, job.status);
    }
    if (job.status === "cancelled" && status !== "published") {
      throw new ExtensionConflictError("任务已取消", job.id, job.status);
    }
    if (job.status !== "running" && job.status !== "submission_unknown" && job.status !== "cancelled") {
      throw new ExtensionConflictError(
        `任务当前状态为 ${job.status}，不能回报结果`,
        job.id,
        job.status,
      );
    }
    const stepLabel =
      status === "published"
        ? "扩展回报：已发布"
        : status === "filled"
          ? "扩展回报：已填好，停在发布前"
          : status === "needs_user"
            ? "扩展回报：需要人工处理"
            : status === "submission_unknown"
              ? "扩展回报：提交结果不确定"
              : "扩展回报：失败";
    return tx
      .update(publishJobs)
      .set({
        status,
        errorKind,
        errorMessage: errorMessage ?? (status === "needs_user" ? "请在浏览器标签页中完成登录、验证或手动发布" : null),
        resultUrl: resultUrl ?? job.resultUrl,
        externalId: externalId ?? job.externalId,
        stepsJson: appendStep(job.stepsJson, stepLabel, now),
        lastHeartbeatAt: now,
        updatedAt: now,
        finishedAt: now,
      })
      .where(eq(publishJobs.id, jobId))
      .returning(jobColumns)
      .get();
  });
  const view = toJobView(updated);
  if (status === "published" && updated.status === "published") {
    await applyPublishedSideEffects(view, resultUrl ?? view.resultUrl, now);
  }
  return view;
}

export async function cancelPublishJob(
  jobId: string,
  now = new Date(),
): Promise<PublishJobView> {
  const db = await getDb();
  const job = db.select(jobColumns).from(publishJobs).where(eq(publishJobs.id, jobId)).get();
  if (!job) {
    throw new ExtensionNotFoundError("发布任务不存在");
  }
  if (job.status === "cancelled") return toJobView(job);
  if (job.status === "published") {
    throw new ExtensionConflictError("已发布的任务不能取消", job.id, job.status);
  }
  if (job.status === "running") {
    throw new ExtensionConflictError(
      "任务正在浏览器中执行，请等待回报或在浏览器标签页处理后重试",
      job.id,
      job.status,
    );
  }
  const [row] = await db
    .update(publishJobs)
    .set({
      status: "cancelled",
      finishedAt: now,
      updatedAt: now,
      stepsJson: appendStep(job.stepsJson, "用户取消任务", now),
    })
    .where(eq(publishJobs.id, jobId))
    .returning(jobColumns);
  return toJobView(row);
}

export async function completePublishJobManually(
  jobId: string,
  input: { link?: string | null } = {},
  now = new Date(),
): Promise<PublishJobView> {
  const db = await getDb();
  const job = db.select(jobColumns).from(publishJobs).where(eq(publishJobs.id, jobId)).get();
  if (!job) {
    throw new ExtensionNotFoundError("发布任务不存在");
  }
  if (job.status === "published") {
    return toJobView(job);
  }
  if (!["filled", "needs_user", "submission_unknown"].includes(job.status)) {
    throw new ExtensionConflictError(
      `任务当前状态为 ${job.status}，不能手动标记已发布`,
      job.id,
      job.status,
    );
  }
  const link = sanitizeResultUrl(input.link) ?? job.resultUrl;
  const [row] = await db
    .update(publishJobs)
    .set({
      status: "published",
      resultUrl: link,
      errorKind: null,
      errorMessage: null,
      finishedAt: now,
      updatedAt: now,
      stepsJson: appendStep(job.stepsJson, "用户确认已在平台发布", now),
    })
    .where(eq(publishJobs.id, jobId))
    .returning(jobColumns);
  const view = toJobView(row);
  await applyPublishedSideEffects(view, link, now);
  return view;
}

export async function retryPublishJob(
  jobId: string,
  input: { confirmNotPublished?: boolean } = {},
  now = new Date(),
): Promise<PublishJobView> {
  const db = await getDb();
  const old = await getPublishJob(jobId);
  if (!old) {
    throw new ExtensionNotFoundError("发布任务不存在");
  }
  if (old.status === "failed") {
    // 失败任务不阻塞新任务，保留历史记录。
  } else if (old.status === "submission_unknown") {
    if (!input.confirmNotPublished) {
      throw new ExtensionValidationError("结果不确定的任务需要先确认未发布，才能重试。");
    }
    await db
      .update(publishJobs)
      .set({
        status: "cancelled",
        finishedAt: now,
        updatedAt: now,
        errorMessage: "用户确认未发布并重新创建任务",
        stepsJson: appendStep(old.steps, "用户确认未发布，任务取消后重试", now),
      })
      .where(eq(publishJobs.id, old.id));
  } else {
    throw new ExtensionConflictError(
      `任务当前状态为 ${old.status}，不需要重试`,
      old.id,
      old.status,
    );
  }
  return createPublishJob(
    {
      projectId: old.projectId,
      platform: old.platform,
      mode: old.mode,
      source: "retry",
      calendarEntryId: old.calendarEntryId,
    },
    now,
  );
}

export function getJobPlatformName(platform: string): string {
  return isPlatformId(platform) ? getPlatformConfig(platform)?.name ?? platform : platform;
}
