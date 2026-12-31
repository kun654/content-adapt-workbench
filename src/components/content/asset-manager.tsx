"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import {
  deleteAssetAction,
  moveAssetAction,
} from "@/app/actions/content";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MAX_PROJECT_ASSETS } from "@/lib/assets/validation";
import { formatFileSize, formatMediaDuration, isVideoMime } from "@/lib/shared/media";
import { readVideoDuration, uploadProjectAsset } from "./asset-upload";

export type AssetListItem = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  durationSeconds: number | null;
  sortOrder: number;
};

export function AssetManager({
  projectId,
  assets,
}: {
  projectId: string;
  assets: AssetListItem[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [, startTransition] = useTransition();

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const invalid = files.find(
      (file) => !file.type.startsWith("image/") && !file.type.startsWith("video/"),
    );
    if (invalid) {
      setUploadError("只支持视频或图片文件");
      setUploadSuccess(null);
      return;
    }
    const remaining = MAX_PROJECT_ASSETS - assets.length;
    if (remaining <= 0) {
      setUploadError(`最多添加 ${MAX_PROJECT_ASSETS} 个素材`);
      setUploadSuccess(null);
      return;
    }
    const accepted = files.slice(0, remaining);
    const overLimit = files.length > remaining;
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    let uploadedCount = 0;
    let lastFilename = "";
    for (const file of accepted) {
      const duration = isVideoMime(file.type) ? await readVideoDuration(file) : null;
      const result = await uploadProjectAsset(projectId, file, duration);
      if (!result.ok) {
        setUploadError(result.error);
        break;
      }
      uploadedCount += 1;
      lastFilename = result.asset.filename;
    }
    setUploading(false);
    if (uploadedCount > 0) {
      setUploadSuccess(
        uploadedCount === 1 ? `已上传 ${lastFilename}` : `已上传 ${uploadedCount} 个素材`,
      );
      if (overLimit) setUploadError(`最多添加 ${MAX_PROJECT_ASSETS} 个素材`);
      startTransition(() => router.refresh());
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          void handleFiles(event.dataTransfer.files);
        }}
        className={`flex flex-col gap-3 rounded-none border border-dashed p-4 transition-colors sm:p-5 ${
          dragActive
            ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]/40"
            : "border-border bg-[var(--color-surface-muted)]/40"
        }`}
      >
        <Label htmlFor="asset-file">上传图片或视频素材</Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            ref={inputRef}
            id="asset-file"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files) void handleFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            <Upload className="size-4" aria-hidden="true" />
            {uploading ? "上传中…" : "选择文件"}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            支持视频或图片，最多 {MAX_PROJECT_ASSETS} 个 · 已添加 {assets.length} 个 · 可拖入；图片单张不超过
            10 MB，视频不超过 200 MB。
          </p>
        </div>
        {uploadError ? (
          <p
            role="alert"
            className="motion-capsule-in w-fit rounded-[3px] bg-[var(--color-danger-soft)] px-3 py-1.5 text-sm font-medium text-destructive"
          >
            {uploadError}
          </p>
        ) : null}
        {uploadSuccess ? (
          <p
            role="status"
            className="motion-capsule-in w-fit rounded-[3px] bg-[var(--color-success-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-success)]"
          >
            {uploadSuccess}
          </p>
        ) : null}
      </div>

      {assets.length === 0 ? (
        <p className="rounded-none border border-border bg-[var(--color-surface-muted)]/40 px-4 py-6 text-center text-sm text-muted-foreground">
          还没有素材。
        </p>
      ) : (
        <ol className="flex flex-col gap-2.5" aria-label="素材列表">
          {assets.map((asset, index) => {
            const fileUrl = `/api/projects/${projectId}/assets/${asset.id}/file`;
            const isVideo = isVideoMime(asset.mimeType);
            const durationLabel =
              isVideo && asset.durationSeconds != null
                ? ` · ${formatMediaDuration(asset.durationSeconds)}`
                : "";
            return (
              <li
                key={asset.id}
                className="motion-lift motion-fade-in flex flex-col gap-3 rounded-none border border-border bg-card/90 p-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {isVideo ? (
                    <video
                      src={fileUrl}
                      muted
                      playsInline
                      preload="metadata"
                      aria-label={`素材预览 ${asset.filename}`}
                      className="h-14 w-24 shrink-0 rounded-[3px] border border-border bg-black object-cover"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fileUrl}
                      alt={`素材缩略图 ${asset.filename}`}
                      className="h-14 w-24 shrink-0 rounded-[3px] border border-border object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="break-all text-sm font-medium">{asset.filename}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      第 {index + 1} 个 · {isVideo ? "视频" : "图片"}
                      {durationLabel} · {formatFileSize(asset.size)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={moveAssetAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="assetId" value={asset.id} />
                    <input type="hidden" name="direction" value="up" />
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={index === 0}
                      aria-label={`上移 ${asset.filename}`}
                    >
                      上移
                    </Button>
                  </form>
                  <form action={moveAssetAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="assetId" value={asset.id} />
                    <input type="hidden" name="direction" value="down" />
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={index === assets.length - 1}
                      aria-label={`下移 ${asset.filename}`}
                    >
                      下移
                    </Button>
                  </form>
                  <a
                    href={`${fileUrl}?download=1`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                    aria-label={`下载 ${asset.filename}`}
                  >
                    下载
                  </a>
                  <form action={deleteAssetAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="assetId" value={asset.id} />
                    <Button
                      type="submit"
                      variant="destructive"
                      size="sm"
                      aria-label={`删除 ${asset.filename}`}
                    >
                      删除
                    </Button>
                  </form>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
