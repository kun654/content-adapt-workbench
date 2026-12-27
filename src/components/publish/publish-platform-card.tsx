"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { CopyButton } from "@/components/publish/copy-button";
import { buttonVariants } from "@/components/ui/button";
import type { PublishPackPlatform } from "@/lib/content/types";

function formatWholePlatform(platform: PublishPackPlatform): string {
  return [
    `【${platform.platformName}】`,
    `选定标题：${platform.selectedTitle}`,
    `正文：\n${platform.body}`,
    `标签：${platform.tags.join("、")}`,
    `简介：${platform.intro}`,
    `封面文案：${platform.coverText}`,
    `图片素材：${platform.assets.map((asset, index) => `${index + 1}. ${asset.filename}`).join("；") || "无"}`,
  ].join("\n\n");
}

function Field({
  label,
  copyText,
  children,
}: {
  label: string;
  copyText: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-medium tracking-wide text-muted-foreground">{label}</h3>
        <CopyButton label={`复制${label}`} text={copyText} />
      </div>
      <div className="rounded-[16px] border border-border/60 bg-[var(--color-surface-muted)]/55 p-3.5 text-[15px] leading-7">
        {children}
      </div>
    </div>
  );
}

export function PublishPlatformCard({
  projectId,
  platform,
}: {
  projectId: string;
  platform: PublishPackPlatform;
}) {
  const tagsText = platform.tags.join("、");
  const tagsCopy = platform.tags.join(", ");

  return (
    <section
      aria-label={`${platform.platformName} 发布包`}
      className="motion-fade-in flex flex-col gap-5 rounded-xl border border-border/70 bg-card/95 p-5 text-card-foreground shadow-[var(--shadow-card)] sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-primary shadow-[0_0_0_4px_var(--color-brand-soft)]"
          />
          <div>
            <h2 className="text-xl font-bold tracking-tight">{platform.platformName}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{platform.platform}</p>
          </div>
        </div>
        <CopyButton label="复制整版本" text={formatWholePlatform(platform)} />
      </div>

      <Field label="选定标题" copyText={platform.selectedTitle}>
        <p className="font-semibold break-words">{platform.selectedTitle || "（空）"}</p>
      </Field>

      <div className="flex flex-col gap-2">
        <h3 className="text-[13px] font-medium tracking-wide text-muted-foreground">标题候选</h3>
        <ol className="list-decimal space-y-1.5 rounded-[16px] border border-border/60 bg-[var(--color-surface-muted)]/55 p-3.5 pl-7 text-sm">
          {platform.titleCandidates.map((title, index) => (
            <li key={index} className="break-words">
              {title || "（空）"}
              {index === platform.selectedTitleIndex ? (
                <span className="ml-2 rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-brand-ink)]">
                  选定
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <Field label="正文" copyText={platform.body}>
        <p className="whitespace-pre-wrap break-words">{platform.body || "（空）"}</p>
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="标签" copyText={tagsCopy}>
          <p className="break-words">{tagsText || "（无）"}</p>
        </Field>
        <Field label="封面文案" copyText={platform.coverText}>
          <p className="break-words">{platform.coverText || "（空）"}</p>
        </Field>
      </div>

      <Field label="简介" copyText={platform.intro}>
        <p className="break-words">{platform.intro || "（空）"}</p>
      </Field>

      <div className="flex flex-col gap-2">
        <h3 className="text-[13px] font-medium tracking-wide text-muted-foreground">
          图片素材（按发布顺序）
        </h3>
        {platform.assets.length === 0 ? (
          <p className="rounded-[16px] border border-border/60 bg-[var(--color-surface-muted)]/55 p-3.5 text-sm text-muted-foreground">
            （无）
          </p>
        ) : (
          <ol className="flex flex-col gap-2" aria-label={`${platform.platformName} 图片素材清单`}>
            {platform.assets.map((asset, index) => {
              const fileUrl = `/api/projects/${projectId}/assets/${asset.id}/file`;
              return (
                <li
                  key={asset.id}
                  className="flex flex-wrap items-center gap-3 rounded-[16px] border border-border/60 bg-[var(--color-surface-muted)]/55 p-3"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-card text-xs font-medium text-muted-foreground shadow-xs">
                    {index + 1}
                  </span>
                  <Image
                    src={`${fileUrl}?download=0`}
                    alt={`素材缩略图 ${asset.filename}`}
                    width={48}
                    height={48}
                    unoptimized
                    className="size-12 shrink-0 rounded-[12px] border border-border/60 object-cover"
                  />
                  <span className="min-w-0 flex-1 break-all text-sm font-medium">{asset.filename}</span>
                  <a
                    href={`${fileUrl}?download=1`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                    aria-label={`下载 ${asset.filename}`}
                  >
                    下载
                  </a>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
