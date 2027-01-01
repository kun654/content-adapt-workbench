"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ImageIcon, Play, Sparkles, Upload, X } from "lucide-react";
import {
  createProjectDraftAction,
  updateProjectContentAction,
} from "@/app/actions/projects";
import {
  generateSelectedVariantsAction,
  type SerializedVariant,
} from "@/app/actions/content";
import {
  createCalendarEntryAction,
  publishProjectNowAction,
} from "@/app/actions/publish";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PlatformBadge } from "@/components/shared/platform-badge";
import { ProjectThumbnail } from "@/components/shared/project-thumbnail";
import { MAX_PROJECT_ASSETS } from "@/lib/assets/validation";
import { PLATFORMS, type PlatformId } from "@/lib/content/platforms";
import { formatFileSize, formatMediaDuration } from "@/lib/shared/media";
import { readVideoDuration, uploadProjectAsset } from "@/components/content/asset-upload";
import { VariantEditor } from "@/components/content/variant-editor";

type MediaDraft = {
  localId: string;
  file: File;
  previewUrl: string;
  kind: "video" | "image";
  durationSeconds: number | null;
  uploaded: boolean;
};

type StepKey = 1 | 2 | 3;

const STEPS: Array<{ key: StepKey; label: string }> = [
  { key: 1, label: "作品素材" },
  { key: 2, label: "各平台内容" },
  { key: 3, label: "时间与发布" },
];

function todayDateKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function NewProjectWizard() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<StepKey>(1);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [media, setMedia] = useState<MediaDraft[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; body?: string }>({});
  const [busy, setBusy] = useState(false);

  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>(
    PLATFORMS.map((platform) => platform.id),
  );
  const [activePlatform, setActivePlatform] = useState<PlatformId>(PLATFORMS[0].id);
  const [variants, setVariants] = useState<Record<string, SerializedVariant>>({});
  const [generateBusy, setGenerateBusy] = useState(false);
  const [generateMessage, setGenerateMessage] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [publishMode, setPublishMode] = useState<"schedule" | "immediate">("schedule");
  const [date, setDate] = useState(todayDateKey());
  const [time, setTime] = useState("18:30");
  const [autoPublish, setAutoPublish] = useState(true);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const mediaRef = useRef<MediaDraft[]>([]);
  useEffect(() => {
    mediaRef.current = media;
  }, [media]);
  useEffect(() => {
    return () => {
      for (const item of mediaRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (file) => file.type.startsWith("video/") || file.type.startsWith("image/"),
    );
    if (files.length === 0) {
      setStepError("只支持视频或图片文件");
      return;
    }
    const remaining = MAX_PROJECT_ASSETS - media.length;
    if (remaining <= 0) {
      setStepError(`最多添加 ${MAX_PROJECT_ASSETS} 个素材`);
      return;
    }
    const accepted = files.slice(0, remaining);
    setStepError(files.length > remaining ? `最多添加 ${MAX_PROJECT_ASSETS} 个素材` : null);
    const drafts: MediaDraft[] = [];
    for (const file of accepted) {
      const kind = file.type.startsWith("video/") ? "video" : "image";
      const durationSeconds = kind === "video" ? await readVideoDuration(file) : null;
      drafts.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        kind,
        durationSeconds,
        uploaded: false,
      });
    }
    setMedia((current) => [...current, ...drafts]);
  };

  const removeMedia = (localId: string) => {
    setMedia((current) => {
      const target = current.find((item) => item.localId === localId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return current.filter((item) => item.localId !== localId);
    });
  };

  const goToStep2 = async () => {
    setStepError(null);
    const errors: { title?: string; body?: string } = {};
    if (!title.trim()) errors.title = "请填写作品标题";
    if (!body.trim()) errors.body = "请填写作品正文或口播稿";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      let currentProjectId = projectId;
      if (!currentProjectId) {
        const formData = new FormData();
        formData.set("title", title);
        formData.set("body", body);
        const result = await createProjectDraftAction(undefined, formData);
        if (!result.projectId) {
          setFieldErrors(result.errors ?? {});
          setStepError(result.message ?? "保存失败，请稍后重试。");
          return;
        }
        currentProjectId = result.projectId;
        setProjectId(currentProjectId);
      } else {
        const formData = new FormData();
        formData.set("projectId", currentProjectId);
        formData.set("title", title);
        formData.set("body", body);
        const result = await updateProjectContentAction(undefined, formData);
        if (result.errors || result.message === "项目不存在。") {
          setFieldErrors(result.errors ?? {});
          setStepError(result.message ?? "保存失败，请稍后重试。");
          return;
        }
      }
      const uploadedIds = new Set<string>();
      for (const item of media) {
        if (item.uploaded) continue;
        const uploadResult = await uploadProjectAsset(
          currentProjectId,
          item.file,
          item.durationSeconds,
        );
        if (!uploadResult.ok) {
          if (uploadedIds.size > 0) {
            setMedia((current) =>
              current.map((entry) =>
                uploadedIds.has(entry.localId) ? { ...entry, uploaded: true } : entry,
              ),
            );
          }
          setStepError(`素材「${item.file.name}」上传失败：${uploadResult.error}`);
          return;
        }
        uploadedIds.add(item.localId);
      }
      if (uploadedIds.size > 0) {
        setMedia((current) =>
          current.map((entry) =>
            uploadedIds.has(entry.localId) ? { ...entry, uploaded: true } : entry,
          ),
        );
      }
      setStep(2);
    } catch {
      setStepError("保存失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const togglePlatform = (platform: PlatformId) => {
    setSelectedPlatforms((current) => {
      const next = current.includes(platform)
        ? current.filter((item) => item !== platform)
        : [...current, platform];
      if (!next.includes(activePlatform)) setActivePlatform(next[0] ?? PLATFORMS[0].id);
      return next;
    });
    setGenerateMessage(null);
    setGenerateError(null);
  };

  const toggleAllPlatforms = () => {
    if (selectedPlatforms.length === PLATFORMS.length) {
      setSelectedPlatforms([]);
    } else {
      setSelectedPlatforms(PLATFORMS.map((platform) => platform.id));
      setActivePlatform((current) => current || PLATFORMS[0].id);
    }
    setGenerateMessage(null);
    setGenerateError(null);
  };

  const batchGenerate = async (targets: PlatformId[]) => {
    if (!projectId) return;
    if (targets.length === 0) {
      setGenerateError("先在上方勾选要发布的平台");
      return;
    }
    setGenerateBusy(true);
    setGenerateError(null);
    setGenerateMessage(null);
    const formData = new FormData();
    formData.set("projectId", projectId);
    for (const platform of targets) formData.append("platforms", platform);
    const result = await generateSelectedVariantsAction(undefined, formData);
    setGenerateBusy(false);
    if (!result.ok) {
      setGenerateError(result.message ?? "生成失败，请稍后重试。");
      return;
    }
    if (result.variants) {
      setVariants(Object.fromEntries(result.variants.map((variant) => [variant.platform, variant])));
    }
    if (!targets.includes(activePlatform)) setActivePlatform(targets[0]);
    setGenerateMessage(result.message ?? "已生成");
  };

  const goToStep3 = () => {
    if (selectedPlatforms.length === 0) {
      setGenerateError("至少选择一个发布平台");
      return;
    }
    setSubmitError(null);
    setStep(3);
  };

  const missingPlatforms = useMemo(
    () => selectedPlatforms.filter((platform) => !variants[platform]),
    [selectedPlatforms, variants],
  );
  const generatedCount = selectedPlatforms.filter((platform) => variants[platform]).length;
  const activeConfig = PLATFORMS.find((platform) => platform.id === activePlatform) ?? PLATFORMS[0];
  const activeVariant = variants[activePlatform];
  const firstMedia = media[0];
  const mediaType = media.some((item) => item.kind === "video") ? "video" : "image";

  const submit = async () => {
    if (!projectId) return;
    setSubmitError(null);
    setSubmitBusy(true);
    try {
      if (publishMode === "schedule") {
        if (!date || !time) {
          setSubmitError("请填写发布时间");
          return;
        }
        const formData = new FormData();
        formData.set("projectId", projectId);
        formData.set("scheduledAt", `${date}T${time}`);
        formData.set("autoPublish", String(autoPublish));
        for (const platform of selectedPlatforms) formData.append("platforms", platform);
        const result = await createCalendarEntryAction(undefined, formData);
        if (!result.saved) {
          setSubmitError(
            result.errors?.platforms ??
              result.errors?.platform ??
              result.errors?.scheduledAt ??
              result.message ??
              "排期保存失败，请稍后重试。",
          );
          return;
        }
        router.push(`/calendar?date=${date}`);
        return;
      }
      if (missingPlatforms.length > 0) {
        setSubmitError(
          `立即发布前，请先为 ${missingPlatforms
            .map((platform) => PLATFORMS.find((item) => item.id === platform)?.name ?? platform)
            .join("、")} 生成内容`,
        );
        setActivePlatform(missingPlatforms[0]);
        setStep(2);
        return;
      }
      const formData = new FormData();
      formData.set("projectId", projectId);
      for (const platform of selectedPlatforms) formData.append("platforms", platform);
      const result = await publishProjectNowAction(undefined, formData);
      if (!result.saved) {
        setSubmitError(result.errors?.platforms ?? result.message ?? "发布失败，请稍后重试。");
        return;
      }
      router.push(`/projects/${projectId}?step=schedule`);
    } catch {
      setSubmitError("操作失败，请稍后重试。");
    } finally {
      setSubmitBusy(false);
    }
  };

  return (
    <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <Link href="/workspace" className="hover:text-foreground hover:underline">
          内容
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">新建发布</span>
      </div>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">新建发布</h1>
          <p className="mt-2 text-[13px] text-muted-foreground">
            三步完成：作品素材 → 各平台内容 → 时间与发布
          </p>
        </div>
      </header>

      <nav aria-label="新建步骤" className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        {STEPS.map((item, index) => {
          const active = step === item.key;
          const done = step > item.key;
          return (
            <div key={item.key} className="flex items-center gap-2">
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => {
                  if (item.key < step) setStep(item.key);
                  else if (item.key === 2 && projectId) setStep(2);
                  else if (item.key === 3 && projectId) goToStep3();
                }}
                className={`inline-flex min-h-8 items-center gap-2 rounded-none border px-3 text-[13px] font-medium transition-colors ${
                  active
                    ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-canvas)]"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <span
                  className={`flex size-5 items-center justify-center rounded-full text-[11px] font-bold ${
                    active ? "bg-white/15 text-white" : "bg-[var(--color-surface-muted)]"
                  }`}
                >
                  {done ? <Check className="size-3" aria-hidden="true" /> : index + 1}
                </span>
                {item.label}
              </button>
              {index < STEPS.length - 1 ? (
                <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              ) : null}
            </div>
          );
        })}
      </nav>

      {step === 1 ? (
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-3 border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.01em]">作品素材</h2>
              <span className="text-xs text-muted-foreground">
                支持视频或图片，最多 {MAX_PROJECT_ASSETS} 个 · 已添加 {media.length} 个 · 可拖入
              </span>
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="video/*,image/*"
              className="hidden"
              aria-label="选择作品素材"
              onChange={(event) => {
                if (event.target.files) void addFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragActive(false);
                void addFiles(event.dataTransfer.files);
              }}
              className={`flex flex-wrap gap-2.5 rounded-none border border-dashed p-2 transition-colors ${
                dragActive ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]/30" : "border-transparent"
              }`}
            >
              {media.map((item, index) => (
                <div
                  key={item.localId}
                  className="group relative h-[92px] w-[150px] shrink-0 overflow-hidden rounded-none border border-border bg-[var(--color-surface-muted)]"
                >
                  {item.kind === "video" ? (
                    <video src={item.previewUrl} muted playsInline preload="metadata" className="size-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.previewUrl} alt={item.file.name} className="size-full object-cover" />
                  )}
                  {index === 0 ? (
                    <span className="absolute top-1 left-1 rounded-[2px] bg-[var(--color-ink)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-canvas)]">
                      {item.kind === "video" ? "主视频" : "主图"}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`移除素材 ${item.file.name}`}
                    onClick={() => removeMedia(item.localId)}
                    className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-[2px] bg-black/65 text-white transition-colors hover:bg-black"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                  <span className="absolute right-0 bottom-0 left-0 flex items-center justify-between gap-1 bg-black/72 px-1.5 py-1 text-[10px] font-medium text-white">
                    <span className="inline-flex items-center gap-1">
                      {item.kind === "video" ? (
                        <Play className="size-2.5 fill-current" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="size-2.5" aria-hidden="true" />
                      )}
                      {item.kind === "video" && item.durationSeconds != null
                        ? formatMediaDuration(item.durationSeconds)
                        : formatFileSize(item.file.size)}
                    </span>
                    <span className="truncate text-white/75">{item.kind === "video" ? "视频" : "图片"}</span>
                  </span>
                </div>
              ))}
              {media.length < MAX_PROJECT_ASSETS ? (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="flex h-[92px] w-[150px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-none border border-dashed border-border bg-[var(--color-surface)] text-[12px] text-muted-foreground transition-colors hover:border-[var(--color-separator-strong)] hover:text-foreground"
                >
                  <Upload className="size-4" aria-hidden="true" />
                  添加视频 / 图片
                  <span className="text-[11px]">拖入或点此选择</span>
                </button>
              ) : null}
            </div>
            {stepError?.startsWith("素材") || stepError?.startsWith("最多") || stepError?.startsWith("只支持") ? (
              <p role="alert" className="text-sm text-destructive">
                {stepError}
              </p>
            ) : null}
          </section>

          <section className="flex flex-col gap-4 border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.01em]">作品信息</h2>
              <span className="text-xs text-muted-foreground">这段文字会作为生成各平台内容的依据</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <Label htmlFor="wizard-title">作品标题</Label>
                <span>{title.length} / 40</span>
              </div>
              <Input
                id="wizard-title"
                value={title}
                maxLength={100}
                placeholder="给作品起个标题，例如：为什么你的口播留不住人？"
                aria-invalid={fieldErrors.title ? true : undefined}
                onChange={(event) => setTitle(event.target.value)}
                className="h-10 text-[15px]"
              />
              {fieldErrors.title ? <p className="text-sm text-destructive">{fieldErrors.title}</p> : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <Label htmlFor="wizard-body">作品正文或口播稿</Label>
                <span>{body.length} / 1000</span>
              </div>
              <Textarea
                id="wizard-body"
                rows={10}
                value={body}
                placeholder="写下这条作品讲了什么。可以是一段正文、口播稿或要点。"
                aria-invalid={fieldErrors.body ? true : undefined}
                onChange={(event) => setBody(event.target.value)}
              />
              {fieldErrors.body ? <p className="text-sm text-destructive">{fieldErrors.body}</p> : null}
            </div>
            {stepError && !stepError.startsWith("素材") && !stepError.startsWith("最多") && !stepError.startsWith("只支持") ? (
              <Alert variant="destructive">
                <AlertDescription>{stepError}</AlertDescription>
              </Alert>
            ) : null}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <span className="text-xs text-muted-foreground">第一步只填内容，不做发布设置</span>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/workspace" className={buttonVariants({ variant: "ghost" })}>
                取消
              </Link>
              <Button type="button" onClick={() => void goToStep2()} disabled={busy}>
                {busy ? "保存中…" : "下一步：选择平台"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-4 border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold tracking-[-0.01em]">各平台内容</h2>
              <span className="text-xs text-muted-foreground">
                勾选要发布的平台，可一次为多个平台生成，再逐个微调
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">发布平台</span>
              {PLATFORMS.map((platform) => {
                const selected = selectedPlatforms.includes(platform.id);
                return (
                  <button
                    key={platform.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => togglePlatform(platform.id)}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[13px] font-medium transition-colors ${
                      selected
                        ? "border-[var(--color-ink)] bg-[var(--color-ink)] text-[var(--color-canvas)]"
                        : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-3.5 items-center justify-center rounded-[2px] border ${
                        selected ? "border-white/60 bg-white/15" : "border-border"
                      }`}
                    >
                      {selected ? <Check className="size-2.5" aria-hidden="true" /> : null}
                    </span>
                    <PlatformBadge platform={platform.id} size="sm" showName={false} />
                    {platform.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={toggleAllPlatforms}
                className="text-[12.5px] font-medium text-[var(--color-brand-ink)] hover:underline"
              >
                {selectedPlatforms.length === PLATFORMS.length ? "取消全选" : "全选"}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-border py-3">
              <span className="text-[13px] text-muted-foreground">
                {selectedPlatforms.length === 0 ? (
                  "未选择发布平台"
                ) : (
                  <>
                    已选 <b className="text-foreground">{selectedPlatforms.length}</b> 个平台，其中{" "}
                    <b className="text-foreground">{generatedCount}</b> 个已生成
                    {missingPlatforms.length > 0 ? (
                      <>
                        ，<b className="text-foreground">{missingPlatforms.length}</b> 个待生成
                      </>
                    ) : null}
                  </>
                )}
              </span>
              <Button
                type="button"
                size="sm"
                onClick={() => void batchGenerate(selectedPlatforms)}
                disabled={generateBusy || selectedPlatforms.length === 0}
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                {generateBusy
                  ? "生成中…"
                  : missingPlatforms.length === 0 && selectedPlatforms.length > 0
                    ? "重新检查所选内容"
                    : "批量生成所选内容"}
              </Button>
            </div>

            {generateError ? (
              <Alert variant="destructive">
                <AlertDescription>{generateError}</AlertDescription>
              </Alert>
            ) : null}
            {generateMessage ? (
              <p role="status" className="text-xs font-medium text-[var(--color-success)]">
                {generateMessage}
              </p>
            ) : null}

            {selectedPlatforms.length === 0 ? (
              <div className="rounded-none border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                先在上方勾选要发布的平台，可以一次勾选多个。
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div role="tablist" aria-label="平台内容标签" className="flex flex-wrap gap-1.5">
                  {selectedPlatforms.map((platformId) => {
                    const config = PLATFORMS.find((item) => item.id === platformId)!;
                    const hasContent = Boolean(variants[platformId]);
                    const active = activePlatform === platformId;
                    return (
                      <button
                        key={platformId}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActivePlatform(platformId)}
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-[12.5px] font-medium transition-colors ${
                          active
                            ? "border-[var(--color-ink)] bg-[var(--color-surface)] text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`size-1.5 rounded-full ${hasContent ? "bg-[var(--color-success)]" : "bg-[var(--color-warning)]"}`}
                        />
                        <PlatformBadge platform={platformId} size="sm" showName={false} />
                        {config.name}
                        <span className="text-[10.5px] font-normal text-muted-foreground">
                          {hasContent ? "已生成" : "待生成"}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!activeVariant ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-dashed border-border px-4 py-6">
                    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                      <PlatformBadge platform={activePlatform} size="sm" />
                      {activeConfig.name} 还没有内容
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void batchGenerate([activePlatform])}
                      disabled={generateBusy}
                    >
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      为{activeConfig.name}生成内容
                    </Button>
                  </div>
                ) : (
                  <VariantEditor
                    key={activePlatform}
                    projectId={projectId ?? ""}
                    platform={activePlatform}
                    platformName={activeConfig.name}
                    variant={activeVariant}
                    coverPreview={firstMedia?.previewUrl ?? null}
                    coverKind={firstMedia?.kind ?? "image"}
                    title={title}
                    onSaved={(next) =>
                      setVariants((current) => ({ ...current, [activePlatform]: next }))
                    }
                  />
                )}
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStepError(null);
                setStep(1);
              }}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              上一步
            </Button>
            <Button type="button" onClick={goToStep3} disabled={selectedPlatforms.length === 0}>
              下一步：时间与发布
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <section className="border border-border bg-card p-4 sm:p-5">
              <div className="flex items-start gap-4">
                <span className="relative inline-flex shrink-0">
                  {firstMedia ? (
                    firstMedia.kind === "video" ? (
                      <video
                        src={firstMedia.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-[72px] w-32 rounded-[3px] border border-border object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={firstMedia.previewUrl}
                        alt={`${title} 封面`}
                        className="h-[72px] w-32 rounded-[3px] border border-border object-cover"
                      />
                    )
                  ) : (
                    <ProjectThumbnail
                      title={title}
                      platform={selectedPlatforms[0]}
                      size="sm"
                      className="h-[72px] w-32"
                    />
                  )}
                  {firstMedia ? (
                    <span className="absolute right-1 bottom-1 inline-flex items-center gap-1 rounded-[2px] bg-black/72 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {firstMedia.kind === "video" ? (
                        <Play className="size-2.5 fill-current" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="size-2.5" aria-hidden="true" />
                      )}
                      {firstMedia.kind === "video" && firstMedia.durationSeconds != null
                        ? formatMediaDuration(firstMedia.durationSeconds)
                        : `${media.length} 张`}
                    </span>
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[17px] leading-snug font-bold tracking-[-0.01em] break-words">
                    {title || "未命名作品"}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {mediaType === "video" ? "视频" : "图文"} · {media.length} 个素材 · 勾选{" "}
                    {selectedPlatforms.length} 个平台
                  </p>
                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                    {body}
                  </p>
                </div>
              </div>
              <ul aria-label="所选平台生成状态" className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
                {selectedPlatforms.map((platformId) => {
                  const config = PLATFORMS.find((item) => item.id === platformId)!;
                  const ready = Boolean(variants[platformId]);
                  return (
                    <li key={platformId} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="inline-flex items-center gap-2">
                        <PlatformBadge platform={platformId} size="sm" />
                        {config.name}
                      </span>
                      <span
                        className={`text-xs font-medium ${ready ? "text-[var(--color-success)]" : "text-[var(--color-warning)]"}`}
                      >
                        {ready
                          ? "内容已生成"
                          : publishMode === "immediate"
                            ? "需先生成内容"
                            : "待生成内容（仍可先排期）"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            {submitError ? (
              <Alert variant="destructive">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                上一步
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Link href="/workspace" className={buttonVariants({ variant: "ghost" })}>
                  取消
                </Link>
                <Button
                  type="button"
                  data-testid="wizard-submit"
                  onClick={() => void submit()}
                  disabled={submitBusy}
                >
                  {submitBusy
                    ? "处理中…"
                    : publishMode === "immediate"
                      ? "立即发布"
                      : "保存并加入日历"}
                </Button>
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-4 border border-border bg-card p-4 sm:p-5 lg:sticky lg:top-6">
            <h2 className="text-[17px] font-bold tracking-[-0.01em]">发布方式与时间</h2>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">发布方式</span>
              <div
                role="group"
                aria-label="发布方式"
                className="grid grid-cols-2 gap-0.5 border border-border bg-[var(--color-surface)] p-0.5"
              >
                {(
                  [
                    { key: "schedule", label: "定时发布" },
                    { key: "immediate", label: "立即发布" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={publishMode === option.key}
                    onClick={() => setPublishMode(option.key)}
                    className={`min-h-8 rounded-[3px] px-2 text-[13px] font-medium transition-colors ${
                      publishMode === option.key
                        ? "bg-[var(--color-ink)] text-[var(--color-canvas)]"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {publishMode === "schedule" ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    发布时间（所选平台统一）
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="date"
                      aria-label="发布日期"
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                    />
                    <Input
                      type="time"
                      aria-label="发布时间"
                      value={time}
                      onChange={(event) => setTime(event.target.value)}
                    />
                  </div>
                </div>
                <label className="flex items-start justify-between gap-3 border-t border-border pt-3">
                  <span>
                    <span className="block text-[13px] font-semibold">到点自动发布</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      到时间后由浏览器扩展自动发布（需要扩展在线；公众号只填好待确认）。
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={autoPublish}
                    onChange={(event) => setAutoPublish(event.target.checked)}
                    aria-label="到点自动发布"
                    className="mt-1 size-4 accent-[var(--color-brand)]"
                  />
                </label>
              </>
            ) : (
              <div className="border border-border bg-[var(--color-surface)] p-3 text-xs leading-relaxed">
                <b className="block text-[13px] text-foreground">保存后立即发布</b>
                <span className="mt-1 block text-muted-foreground">
                  所选平台都已有内容时，保存后会创建浏览器扩展发布任务并进入作品页查看进度；扩展离线时任务排队等待，公众号只填好待确认。
                </span>
              </div>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              {publishMode === "immediate"
                ? "立即发布由浏览器扩展执行：扩展在线时自动发布，离线时排队等待；可在作品页查看任务状态。"
                : "保存后，这条排期会出现在发布日历；关闭自动发布时会在发布前提醒你手动确认。"}
            </p>
          </aside>
        </div>
      ) : null}
    </main>
  );
}
