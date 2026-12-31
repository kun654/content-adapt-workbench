"use client";

export type UploadedAsset = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  durationSeconds: number | null;
  sortOrder: number;
};

export function readVideoDuration(file: File): Promise<number | null> {
  if (!file.type.startsWith("video/")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      finish(duration);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    video.src = url;
  });
}

export async function uploadProjectAsset(
  projectId: string,
  file: File,
  durationSeconds?: number | null,
): Promise<{ ok: true; asset: UploadedAsset } | { ok: false; error: string }> {
  const formData = new FormData();
  formData.set("file", file);
  if (typeof durationSeconds === "number" && Number.isFinite(durationSeconds)) {
    formData.set("durationSeconds", String(durationSeconds));
  }
  try {
    const response = await fetch(`/api/projects/${projectId}/assets`, {
      method: "POST",
      body: formData,
    });
    const payload = (await response.json().catch(() => null)) as
      | { asset?: UploadedAsset; error?: string }
      | null;
    if (!response.ok || !payload?.asset) {
      return { ok: false, error: payload?.error ?? "上传失败，请稍后重试" };
    }
    return { ok: true, asset: payload.asset };
  } catch {
    return { ok: false, error: "上传失败，请稍后重试" };
  }
}
