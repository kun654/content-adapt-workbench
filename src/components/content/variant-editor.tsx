"use client";

import { useState } from "react";
import { saveVariantEditorAction, type SerializedVariant } from "@/app/actions/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";

export function VariantEditor({
  projectId,
  platform,
  platformName,
  variant,
  coverPreview,
  coverKind,
  title,
  onSaved,
  onSaving,
  showSavedMessage = true,
}: {
  projectId: string;
  platform: string;
  platformName: string;
  variant: SerializedVariant;
  coverPreview: string | null;
  coverKind: "video" | "image";
  title: string;
  onSaved: (variant: SerializedVariant, message: string) => void;
  onSaving?: () => void;
  showSavedMessage?: boolean;
}) {
  const [titleValue, setTitleValue] = useState(variant.title);
  const [bodyValue, setBodyValue] = useState(variant.body);
  const [tagsValue, setTagsValue] = useState(variant.tags.join(" "));
  const [introValue, setIntroValue] = useState(variant.intro ?? "");
  const [coverText, setCoverText] = useState(variant.coverText);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const save = async () => {
    setPending(true);
    setError(null);
    setSavedMessage(null);
    onSaving?.();
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("platform", platform);
    formData.set("title", titleValue);
    formData.set("body", bodyValue);
    formData.set(
      "tags",
      tagsValue
        .split(/[\s,，]+/)
        .map((tag) => tag.trim())
        .filter(Boolean)
        .join("\n"),
    );
    formData.set("intro", introValue);
    formData.set("coverText", coverText);
    const result = await saveVariantEditorAction(undefined, formData);
    setPending(false);
    if (!result.ok) {
      setError(result.message ?? "保存失败，请稍后重试。");
      return;
    }
    const nextVariant = result.variant ?? {
      platform,
      title: titleValue,
      body: bodyValue,
      tags: tagsValue
        .split(/[\s,，]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      intro: introValue,
      coverText,
    };
    const message = result.message ?? "已保存";
    setSavedMessage(message);
    onSaved(nextVariant, message);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_200px]">
      <div className="flex min-w-0 flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <Label htmlFor={`editor-title-${platform}`}>标题</Label>
            <span>{titleValue.length} / 30</span>
          </div>
          <Input
            id={`editor-title-${platform}`}
            value={titleValue}
            maxLength={100}
            onChange={(event) => setTitleValue(event.target.value)}
            placeholder="平台标题"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <Label htmlFor={`editor-body-${platform}`}>正文</Label>
            <span>{bodyValue.length} / 1000</span>
          </div>
          <Textarea
            id={`editor-body-${platform}`}
            rows={6}
            value={bodyValue}
            onChange={(event) => setBodyValue(event.target.value)}
            placeholder="平台正文或口播稿"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`editor-tags-${platform}`}>标签</Label>
          <Input
            id={`editor-tags-${platform}`}
            value={tagsValue}
            onChange={(event) => setTagsValue(event.target.value)}
            placeholder="#话题1 #话题2（空格或逗号分隔）"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`editor-intro-${platform}`}>简介</Label>
          <Textarea
            id={`editor-intro-${platform}`}
            rows={2}
            value={introValue}
            onChange={(event) => setIntroValue(event.target.value)}
            placeholder="平台简介（可选）"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`editor-cover-${platform}`}>封面文案</Label>
          <Input
            id={`editor-cover-${platform}`}
            value={coverText}
            onChange={(event) => setCoverText(event.target.value)}
            placeholder="写在封面上的短句"
          />
        </div>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" onClick={() => void save()} disabled={pending}>
            {pending ? "保存中…" : "保存内容"}
          </Button>
          {showSavedMessage && savedMessage ? (
            <span role="status" className="text-xs font-medium text-[var(--color-success)]">
              {savedMessage}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">{platformName}封面</span>
        <div className="aspect-video w-full overflow-hidden rounded-none border border-border bg-[var(--color-surface-muted)]">
          {coverPreview ? (
            coverKind === "video" ? (
              <video src={coverPreview} muted playsInline preload="metadata" className="size-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverPreview} alt={`${title} 封面预览`} className="size-full object-cover" />
            )
          ) : (
            <ProjectThumbnail
              title={title || platformName}
              platform={platform}
              size="md"
              className="!size-full !rounded-none"
            />
          )}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          使用作品第一个素材作为封面预览。
        </p>
      </div>
    </div>
  );
}
