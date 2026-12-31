export const MAX_ASSET_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_SIZE_BYTES = MAX_ASSET_SIZE_BYTES;
export const MAX_VIDEO_SIZE_BYTES = 200 * 1024 * 1024;
export const MAX_PROJECT_ASSETS = 9;

export type AllowedAssetType = {
  kind: "image" | "video";
  mimeType:
    | "image/jpeg"
    | "image/png"
    | "image/webp"
    | "image/gif"
    | "video/mp4"
    | "video/webm"
    | "video/quicktime";
  extension: "jpg" | "png" | "webp" | "gif" | "mp4" | "webm" | "mov";
  matches: (bytes: Uint8Array) => boolean;
};

export type AllowedImageType = AllowedAssetType;

function bytesStartWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) {
    return false;
  }
  return signature.every((value, index) => bytes[offset + index] === value);
}

function asciiAt(bytes: Uint8Array, text: string, offset: number): boolean {
  if (bytes.length < offset + text.length) {
    return false;
  }
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) {
      return false;
    }
  }
  return true;
}

export const ALLOWED_IMAGE_TYPES: readonly AllowedAssetType[] = [
  {
    kind: "image",
    mimeType: "image/png",
    extension: "png",
    matches: (bytes) => bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    kind: "image",
    mimeType: "image/jpeg",
    extension: "jpg",
    matches: (bytes) => bytesStartWith(bytes, [0xff, 0xd8, 0xff]),
  },
  {
    kind: "image",
    mimeType: "image/webp",
    extension: "webp",
    matches: (bytes) => bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46]) && asciiAt(bytes, "WEBP", 8),
  },
  {
    kind: "image",
    mimeType: "image/gif",
    extension: "gif",
    matches: (bytes) => asciiAt(bytes, "GIF87a", 0) || asciiAt(bytes, "GIF89a", 0),
  },
];

function isIsoBaseMedia(bytes: Uint8Array): boolean {
  return asciiAt(bytes, "ftyp", 4);
}

function isQuickTime(bytes: Uint8Array): boolean {
  return isIsoBaseMedia(bytes) && asciiAt(bytes, "qt  ", 8);
}

export const ALLOWED_VIDEO_TYPES: readonly AllowedAssetType[] = [
  {
    kind: "video",
    mimeType: "video/mp4",
    extension: "mp4",
    matches: (bytes) => isIsoBaseMedia(bytes) && !isQuickTime(bytes),
  },
  {
    kind: "video",
    mimeType: "video/quicktime",
    extension: "mov",
    matches: isQuickTime,
  },
  {
    kind: "video",
    mimeType: "video/webm",
    extension: "webm",
    matches: (bytes) => bytesStartWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]),
  },
];

export const ALLOWED_ASSET_TYPES: readonly AllowedAssetType[] = [
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
];

export class AssetValidationError extends Error {}

export type ValidatedAsset = {
  filename: string;
  kind: "image" | "video";
  mimeType: AllowedAssetType["mimeType"];
  extension: AllowedAssetType["extension"];
  size: number;
  durationSeconds: number | null;
  bytes: Uint8Array;
};

function sanitizeDisplayFilename(rawName: string, fallbackExtension: string): string {
  const baseName = rawName.replace(/\\/g, "/").split("/").pop() ?? "";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 120);
  return cleaned || `image.${fallbackExtension}`;
}

export function validateAssetUpload(input: {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  durationSeconds?: number | null;
}): ValidatedAsset {
  const { filename, mimeType, bytes } = input;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new AssetValidationError("请选择要上传的文件");
  }
  const isVideoMime = mimeType.startsWith("video/");
  const maxSize = isVideoMime ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;
  if (bytes.byteLength > maxSize) {
    throw new AssetValidationError(
      isVideoMime ? "单个视频不能超过 200 MB" : "单张图片不能超过 10 MB",
    );
  }
  const allowed = ALLOWED_ASSET_TYPES.find((item) => item.mimeType === mimeType);
  if (!allowed) {
    throw new AssetValidationError("仅支持 JPG、PNG、WebP、GIF 图片或 MP4、WebM、MOV 视频");
  }
  if (!allowed.matches(bytes)) {
    throw new AssetValidationError(
      allowed.kind === "video" ? "文件内容不是有效的视频格式" : "文件内容不是有效的图片格式",
    );
  }
  const rawDuration = input.durationSeconds;
  const durationSeconds =
    allowed.kind === "video" &&
    typeof rawDuration === "number" &&
    Number.isFinite(rawDuration) &&
    rawDuration >= 0 &&
    rawDuration <= 24 * 60 * 60
      ? Math.round(rawDuration)
      : null;
  return {
    filename: sanitizeDisplayFilename(filename, allowed.extension),
    kind: allowed.kind,
    mimeType: allowed.mimeType,
    extension: allowed.extension,
    size: bytes.byteLength,
    durationSeconds,
    bytes,
  };
}
