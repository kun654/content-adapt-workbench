export const MAX_ASSET_SIZE_BYTES = 10 * 1024 * 1024;

export type AllowedImageType = {
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  extension: "jpg" | "png" | "webp" | "gif";
  matches: (bytes: Uint8Array) => boolean;
};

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

export const ALLOWED_IMAGE_TYPES: readonly AllowedImageType[] = [
  {
    mimeType: "image/png",
    extension: "png",
    matches: (bytes) => bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    mimeType: "image/jpeg",
    extension: "jpg",
    matches: (bytes) => bytesStartWith(bytes, [0xff, 0xd8, 0xff]),
  },
  {
    mimeType: "image/webp",
    extension: "webp",
    matches: (bytes) => bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46]) && asciiAt(bytes, "WEBP", 8),
  },
  {
    mimeType: "image/gif",
    extension: "gif",
    matches: (bytes) => asciiAt(bytes, "GIF87a", 0) || asciiAt(bytes, "GIF89a", 0),
  },
];

export class AssetValidationError extends Error {}

export type ValidatedAsset = {
  filename: string;
  mimeType: AllowedImageType["mimeType"];
  extension: AllowedImageType["extension"];
  size: number;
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
}): ValidatedAsset {
  const { filename, mimeType, bytes } = input;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new AssetValidationError("请选择要上传的图片文件");
  }
  if (bytes.byteLength > MAX_ASSET_SIZE_BYTES) {
    throw new AssetValidationError("单张图片不能超过 10 MB");
  }
  const allowed = ALLOWED_IMAGE_TYPES.find((item) => item.mimeType === mimeType);
  if (!allowed) {
    throw new AssetValidationError("仅支持 JPG、PNG、WebP、GIF 图片");
  }
  if (!allowed.matches(bytes)) {
    throw new AssetValidationError("文件内容不是有效的图片格式");
  }
  return {
    filename: sanitizeDisplayFilename(filename, allowed.extension),
    mimeType: allowed.mimeType,
    extension: allowed.extension,
    size: bytes.byteLength,
    bytes,
  };
}
