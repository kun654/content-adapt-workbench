"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  cancelPublishJobAction,
  completePublishJobManuallyAction,
  createPublishJobAction,
  retryPublishJobAction,
} from "@/app/actions/extension";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/shared/format";
import type { ExtensionJobJson } from "@/lib/extension/serialize";
import {
  EXTENSION_PLATFORM_CAPABILITIES,
  PUBLISH_JOB_ERROR_LABELS,
  PUBLISH_JOB_STATUS_LABELS,
  isPublishJobBlockingStatus,
  type ExtensionPlatformCapability,
} from "@/lib/extension/types";
import type { PlatformId } from "@/lib/content/platforms";

export type ExtensionPlatformOption = {
  platform: PlatformId;
  hasVariant: boolean;
  variantHref: string;
};

export type ExtensionPanelStatus = {
  online: boolean;
  activeDevices: number;
  lastSeenAt: string | null;
};

type Notice = { ok: boolean; message: string };

function readiness(
  option: ExtensionPlatformOption,
  media: { imageCount: number; videoCount: number },
): { mediaKind: "image" | "video" | null; ready: boolean; reason: string; summary: string } {
  const capability = EXTENSION_PLATFORM_CAPABILITIES[option.platform];
  if (!option.hasVariant) {
    return { mediaKind: null, ready: false, reason: "尚未生成该平台内容", summary: "" };
  }
  const { imageCount, videoCount } = media;
  if (option.platform === "wechat") {
    if (videoCount > 0) {
      return {
        mediaKind: null,
        ready: false,
        reason: "公众号暂不支持视频素材，请移除视频后重试",
        summary: "",
      };
    }
    return {
      mediaKind: "image",
      ready: true,
      reason: "",
      summary: "仅填写标题与正文；图片、封面与管理员确认由你手动完成",
    };
  }
  if (option.platform === "shipinhao") {
    if (videoCount === 0) {
      return { mediaKind: null, ready: false, reason: "视频号仅支持视频素材，请先上传 1 个视频", summary: "" };
    }
    if (videoCount > 1) {
      return { mediaKind: null, ready: false, reason: "视频号一次只能发布 1 个视频素材", summary: "" };
    }
    return { mediaKind: "video", ready: true, reason: "", summary: "将上传 1 个视频" };
  }
  if (videoCount > 0) {
    if (videoCount > 1) {
      return { mediaKind: null, ready: false, reason: "一次只能发布 1 个视频素材", summary: "" };
    }
    return { mediaKind: "video", ready: true, reason: "", summary: "将上传 1 个视频" };
  }
  if (imageCount === 0) {
    return { mediaKind: null, ready: false, reason: "尚未上传图片或视频素材", summary: "" };
  }
  if (!capability.mediaKinds.includes("image")) {
    return { mediaKind: null, ready: false, reason: "该平台不支持图片素材", summary: "" };
  }
  return { mediaKind: "image", ready: true, reason: "", summary: `将上传 ${imageCount} 张图片` };
}

function formatTime(value: string | null): string {
  if (!value) return "";
  try {
    return formatDateTime(new Date(value));
  } catch {
    return value;
  }
}

export function ExtensionPublishPanel({
  projectId,
  platforms,
  media,
  initialJobs,
  initialExtension,
}: {
  projectId: string;
  platforms: ExtensionPlatformOption[];
  media: { imageCount: number; videoCount: number };
  initialJobs: ExtensionJobJson[];
  initialExtension: ExtensionPanelStatus;
}) {
  const [jobs, setJobs] = useState<ExtensionJobJson[]>(initialJobs);
  const [extension, setExtension] = useState<ExtensionPanelStatus>(initialExtension);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const refreshJobs = useCallback(async () => {
    try {
      const res = await fetch(`/api/extension/jobs?projectId=${encodeURIComponent(projectId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        jobs: ExtensionJobJson[];
        extension: ExtensionPanelStatus;
      };
      setJobs(data.jobs);
      setExtension(data.extension);
    } catch {
      // 轮询失败时保持现有状态，下次重试
    }
  }, [projectId]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refreshJobs();
    }, 3000);
    return () => clearInterval(timer);
  }, [refreshJobs]);

  const latestByPlatform = useMemo(() => {
    const map = new Map<string, ExtensionJobJson>();
    for (const job of jobs) {
      if (!map.has(job.platform)) map.set(job.platform, job);
    }
    return map;
  }, [jobs]);

  const run = async (key: string, action: () => Promise<{ ok?: boolean; message?: string }>) => {
    setPendingKey(key);
    setNotice(null);
    try {
      const result = await action();
      setNotice({ ok: result.ok !== false, message: result.message ?? "" });
      await refreshJobs();
    } catch {
      setNotice({ ok: false, message: "操作失败，请稍后重试。" });
    } finally {
      setPendingKey(null);
    }
  };

  const extensionText = !extension.activeDevices
    ? "尚未检测到浏览器扩展"
    : extension.online
      ? "浏览器扩展在线"
      : "浏览器扩展离线";

  return (
    <section
      aria-label="浏览器扩展发布"
      data-testid="extension-publish-panel"
      className="flex flex-col gap-4 rounded-none border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-tight">浏览器扩展发布</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            使用你日常浏览器已登录的平台会话：默认填好内容并停在发布前，只有你显式选择「自动发布」或排期开启自动发布时，扩展才会点击平台发布按钮。
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <span
            data-testid="extension-connection-status"
            className={`rounded-[3px] border px-2 py-1 text-[11px] font-medium ${
              extension.online
                ? "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]"
                : "border-border bg-[var(--color-surface-muted)] text-muted-foreground"
            }`}
          >
            {extensionText}
          </span>
          <Link
            href="/settings/connections"
            className="text-[11px] text-[var(--color-brand-ink)] hover:underline"
          >
            {!extension.activeDevices ? "查看扩展安装说明" : "扩展与设备设置"}
          </Link>
        </div>
      </div>

      {extension.activeDevices > 0 && !extension.online ? (
        <p className="rounded-none border border-border bg-[var(--color-surface-muted)]/50 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          扩展当前离线：现在创建的任务会进入队列，等你打开浏览器并启动扩展后自动执行。
          {extension.lastSeenAt ? ` 最近在线：${formatTime(extension.lastSeenAt)}。` : ""}
        </p>
      ) : null}
      {extension.activeDevices === 0 ? (
        <p className="rounded-none border border-dashed border-border bg-[var(--color-surface-muted)]/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          还没有检测到扩展：在浏览器扩展页加载项目根目录下的 <code>extension/</code> 即可自动连接，无需配对码；未连接时任务会排队等待。
        </p>
      ) : null}

      <p className="rounded-none border border-border bg-[var(--color-surface-muted)]/40 px-3 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
        平台页面适配为可配置通用策略，尚未在真实账号页面逐一实测（适配状态：未实测）。页面改版、登录失效或出现验证时会停在对应步骤并交给你处理，不会绕过风控。
      </p>

      {notice?.message ? (
        <p
          role={notice.ok ? "status" : "alert"}
          data-testid="extension-action-message"
          className={
            notice.ok
              ? "rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-xs text-[var(--color-success)]"
              : "rounded-[4px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-xs text-destructive"
          }
        >
          {notice.message}
        </p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {platforms.map((option) => {
          const capability: ExtensionPlatformCapability =
            EXTENSION_PLATFORM_CAPABILITIES[option.platform];
          const ready = readiness(option, media);
          const job = latestByPlatform.get(option.platform);
          const blocking = job ? isPublishJobBlockingStatus(job.status) : false;
          const keyBase = `${option.platform}`;
          const canCreate = ready.ready && !blocking;
          return (
            <li
              key={option.platform}
              data-testid={`extension-platform-${option.platform}`}
              className="flex flex-col gap-3 rounded-none border border-border bg-[var(--color-surface-muted)]/30 p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold">{capability.displayName}</h4>
                    <span className="rounded-[3px] border border-border bg-card px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                      {capability.autoPublish ? "支持填好待确认 / 自动发布" : "仅填好待确认"}
                    </span>
                    <span className="rounded-[3px] border border-border bg-card px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                      适配未实测
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                    {capability.note}
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed">
                    {!option.hasVariant ? (
                      <>
                        <span className="text-muted-foreground">尚未生成该平台内容，</span>
                        <Link
                          href={option.variantHref}
                          className="text-[var(--color-brand-ink)] hover:underline"
                        >
                          去各平台内容保存
                        </Link>
                      </>
                    ) : ready.ready ? (
                      <span className="text-muted-foreground">{ready.summary}</span>
                    ) : (
                      <span className="text-destructive">{ready.reason}</span>
                    )}
                  </p>
                </div>
              </div>

              {job ? (
                <div
                  data-testid={`extension-job-${option.platform}`}
                  data-job-id={job.id}
                  data-job-status={job.status}
                  className="flex flex-col gap-1.5 rounded-none border border-border bg-card p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12.5px] font-semibold">
                      {PUBLISH_JOB_STATUS_LABELS[job.status]}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {job.mode === "fill" ? "填好待确认" : "自动发布"} ·{" "}
                      {job.source === "schedule"
                        ? "排期自动"
                        : job.source === "retry"
                          ? "重试"
                          : "手动"}
                      {job.createdAt ? ` · ${formatTime(job.createdAt)}` : ""}
                    </span>
                  </div>
                  {job.errorKind || job.errorMessage ? (
                    <p className="text-[11.5px] leading-relaxed text-destructive">
                      {job.errorKind
                        ? `${PUBLISH_JOB_ERROR_LABELS[job.errorKind] ?? job.errorKind}：`
                        : ""}
                      {job.errorMessage ?? ""}
                    </p>
                  ) : null}
                  {job.resultUrl && job.status === "published" ? (
                    <p className="break-all text-[11.5px] leading-relaxed">
                      <a
                        href={job.resultUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--color-brand-ink)] hover:underline"
                      >
                        {job.resultUrl}
                      </a>
                    </p>
                  ) : null}
                  {job.steps.length > 0 ? (
                    <details className="text-[11px] text-muted-foreground">
                      <summary className="cursor-pointer select-none">执行步骤（{job.steps.length}）</summary>
                      <ul className="mt-1.5 flex flex-col gap-1">
                        {job.steps.slice(-8).map((step, index) => (
                          <li key={`${index}-${step}`} className="break-words">
                            {step}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <div className="mt-1 flex flex-wrap gap-2">
                    {job.status === "queued" ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={pendingKey !== null}
                        data-testid={`extension-cancel-${option.platform}`}
                        onClick={() =>
                          run(`${keyBase}:cancel`, () => cancelPublishJobAction({ jobId: job.id }))
                        }
                      >
                        取消排队
                      </Button>
                    ) : null}
                    {job.status === "filled" || job.status === "needs_user" ? (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          disabled={pendingKey !== null}
                          data-testid={`extension-complete-${option.platform}`}
                          onClick={() =>
                            run(`${keyBase}:complete`, () =>
                              completePublishJobManuallyAction({ jobId: job.id }),
                            )
                          }
                        >
                          已在浏览器发布
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={pendingKey !== null}
                          onClick={() =>
                            run(`${keyBase}:cancel`, () => cancelPublishJobAction({ jobId: job.id }))
                          }
                        >
                          取消任务
                        </Button>
                      </>
                    ) : null}
                    {job.status === "submission_unknown" ? (
                      <>
                        <Button
                          type="button"
                          size="xs"
                          disabled={pendingKey !== null}
                          data-testid={`extension-complete-${option.platform}`}
                          onClick={() =>
                            run(`${keyBase}:complete`, () =>
                              completePublishJobManuallyAction({ jobId: job.id }),
                            )
                          }
                        >
                          核对后标记已发布
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={pendingKey !== null}
                          data-testid={`extension-retry-confirm-${option.platform}`}
                          onClick={() =>
                            run(`${keyBase}:retry-confirm`, () =>
                              retryPublishJobAction({ jobId: job.id, confirmNotPublished: true }),
                            )
                          }
                        >
                          确认未发布并重试
                        </Button>
                      </>
                    ) : null}
                    {job.status === "failed" ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={pendingKey !== null}
                        data-testid={`extension-retry-${option.platform}`}
                        onClick={() =>
                          run(`${keyBase}:retry`, () => retryPublishJobAction({ jobId: job.id }))
                        }
                      >
                        重试
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={!canCreate || pendingKey !== null}
                  data-testid={`extension-fill-${option.platform}`}
                  onClick={() =>
                    run(`${keyBase}:fill`, () =>
                      createPublishJobAction({
                        projectId,
                        platform: option.platform,
                        mode: "fill",
                      }),
                    )
                  }
                >
                  填好待确认
                </Button>
                {capability.autoPublish ? (
                  <Button
                    type="button"
                    size="xs"
                    disabled={!canCreate || pendingKey !== null}
                    data-testid={`extension-publish-${option.platform}`}
                    onClick={() =>
                      run(`${keyBase}:publish`, () =>
                        createPublishJobAction({
                          projectId,
                          platform: option.platform,
                          mode: "publish",
                        }),
                      )
                    }
                  >
                    自动发布
                  </Button>
                ) : null}
                {!blocking && job?.status === "failed" ? (
                  <span className="text-[11px] text-muted-foreground">
                    也可直接重新选择上方操作
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        说明：浏览器扩展发布与「连接器预填」是两条独立通道。扩展使用你当前浏览器的登录会话；连接器预填仍只填写、不点击发布，作为备用方式保留。
      </p>
    </section>
  );
}
