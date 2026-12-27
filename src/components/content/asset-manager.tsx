"use client";

import Image from "next/image";
import { useActionState } from "react";
import {
  deleteAssetAction,
  moveAssetAction,
  uploadAssetAction,
  type UploadAssetState,
} from "@/app/actions/content";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AssetListItem = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  sortOrder: number;
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AssetManager({
  projectId,
  assets,
}: {
  projectId: string;
  assets: AssetListItem[];
}) {
  const [uploadState, uploadAction, uploadPending] = useActionState<
    UploadAssetState | undefined,
    FormData
  >(uploadAssetAction, undefined);

  return (
    <div className="flex flex-col gap-4">
      <form
        action={uploadAction}
        className="flex flex-col gap-3 rounded-[18px] border border-dashed border-border bg-[var(--color-surface-muted)]/40 p-4 sm:p-5"
      >
        <input type="hidden" name="projectId" value={projectId} />
        <Label htmlFor="asset-file">上传图片素材</Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            id="asset-file"
            name="file"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sm:flex-1"
          />
          <Button type="submit" disabled={uploadPending}>
            {uploadPending ? "上传中…" : "上传素材"}
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          支持 JPG、PNG、WebP、GIF，单张不超过 10 MB；所有平台版本共用项目素材。
        </p>
        {uploadState?.error ? (
          <p
            role="alert"
            className="motion-capsule-in w-fit rounded-full bg-[var(--color-danger-soft)] px-3 py-1.5 text-sm font-medium text-destructive"
          >
            {uploadState.error}
          </p>
        ) : null}
        {uploadState?.success ? (
          <p
            role="status"
            className="motion-capsule-in w-fit rounded-full bg-[var(--color-success-soft)] px-3 py-1.5 text-sm font-medium text-[var(--color-success)]"
          >
            {uploadState.success}
          </p>
        ) : null}
      </form>

      {assets.length === 0 ? (
        <p className="rounded-[18px] border border-border/60 bg-[var(--color-surface-muted)]/40 px-4 py-6 text-center text-sm text-muted-foreground">
          还没有图片素材。
        </p>
      ) : (
        <ol className="flex flex-col gap-2.5" aria-label="图片素材列表">
          {assets.map((asset, index) => {
            const fileUrl = `/api/projects/${projectId}/assets/${asset.id}/file`;
            return (
              <li
                key={asset.id}
                className="motion-lift motion-fade-in flex flex-col gap-3 rounded-[18px] border border-border/70 bg-card/90 p-3 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Image
                    src={fileUrl}
                    alt={`素材缩略图 ${asset.filename}`}
                    width={64}
                    height={64}
                    unoptimized
                    className="size-16 shrink-0 rounded-[14px] border border-border/60 object-cover ring-1 ring-black/5"
                  />
                  <div className="min-w-0">
                    <p className="break-all text-sm font-medium">{asset.filename}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      第 {index + 1} 张 · {formatFileSize(asset.size)}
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
