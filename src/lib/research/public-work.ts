import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ResearchError } from "./errors";
import type { ResearchEnv } from "./config";
import type { PublicWorkMetadata } from "./types";

export const MAX_PUBLIC_URL_LENGTH = 2048;
export const MAX_PUBLIC_HTML_BYTES = 512 * 1024;
export const MAX_REDIRECTS = 3;
export const DEFAULT_PUBLIC_FETCH_TIMEOUT_MS = 10_000;
export const MAX_EXCERPT_LENGTH = 1200;

export type DnsLookup = (hostname: string) => Promise<string[]>;

async function defaultLookup(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const parts = address.split(".").map(Number);
    if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a >= 224) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && parts[2] === 100) return true;
    if (a === 203 && b === 0 && parts[2] === 113) return true;
    return false;
  }
  if (version === 6) {
    const normalized = address.toLowerCase().split("%")[0];
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (/^fe[89ab]/.test(normalized)) return true;
    if (normalized.startsWith("ff")) return true;
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice("::ffff:".length);
      if (isIP(mapped) === 4) return isPrivateAddress(mapped);
      const hex = mapped.split(":");
      if (hex.length === 2) {
        const high = Number.parseInt(hex[0], 16);
        const low = Number.parseInt(hex[1], 16);
        if (Number.isInteger(high) && Number.isInteger(low)) {
          const ipv4 = `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
          return isPrivateAddress(ipv4);
        }
      }
    }
    return false;
  }
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  );
}

export async function assertPublicHttpUrl(
  raw: string,
  options: { lookup?: DnsLookup } = {},
): Promise<URL> {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    throw new ResearchError("validation_error", "请填写公开作品链接。");
  }
  if (trimmed.length > MAX_PUBLIC_URL_LENGTH) {
    throw new ResearchError("validation_error", "链接过长。");
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new ResearchError("validation_error", "链接格式不合法。");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ResearchError("validation_error", "仅支持 http 或 https 链接。");
  }
  if (url.username || url.password) {
    throw new ResearchError("validation_error", "链接不能包含账号或密码信息。");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname || isBlockedHostname(hostname)) {
    throw new ResearchError("validation_error", "不支持解析本机或内网地址。");
  }
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new ResearchError("validation_error", "不支持解析本机或内网地址。");
    }
    return url;
  }
  const resolver = options.lookup ?? defaultLookup;
  let addresses: string[];
  try {
    addresses = await resolver(hostname);
  } catch {
    throw new ResearchError("fetch_error", "无法解析链接域名，请检查链接是否正确。");
  }
  if (addresses.length === 0) {
    throw new ResearchError("fetch_error", "无法解析链接域名，请检查链接是否正确。");
  }
  if (addresses.some((address) => isPrivateAddress(address))) {
    throw new ResearchError("validation_error", "不支持解析指向内网或本机地址的链接。");
  }
  return url;
}

export type PublicFetchOptions = {
  env?: ResearchEnv;
  fetchImpl?: typeof fetch;
  lookup?: DnsLookup;
  timeoutMs?: number;
};

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function fakeMetadata(url: URL): PublicWorkMetadata {
  const host = url.hostname;
  const pathName = decodeURIComponent(url.pathname).replace(/\/+$/, "");
  const title = `公开作品参考：${host}${pathName}`.slice(0, 200);
  return {
    url: url.toString(),
    title,
    description: "离线测试解析结果：用于验证公开链接解析与灵感收藏流程，不代表真实页面内容。",
    excerpt:
      "这是离线测试模式返回的公开作品摘要示例，仅用于自动化测试公开链接解析、收藏和转项目流程。",
    siteName: host,
    author: "示例作者",
    publishedAt: "2026-12-29T00:00:00.000Z",
    coverUrl: null,
    tags: ["离线测试"],
  };
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get("content-length");
  if (contentLength) {
    const length = Number(contentLength);
    if (Number.isFinite(length) && length > maxBytes) {
      throw new ResearchError("fetch_error", "公开页面内容过大，已停止解析。");
    }
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new ResearchError("fetch_error", "公开页面内容过大，已停止解析。");
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ResearchError("fetch_error", "公开页面内容过大，已停止解析。");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

async function fetchPublicHtml(
  initialUrl: URL,
  options: Required<Pick<PublicFetchOptions, "fetchImpl" | "lookup" | "timeoutMs">>,
): Promise<{ html: string; finalUrl: URL }> {
  let current = initialUrl;
  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    current = await assertPublicHttpUrl(current.toString(), { lookup: options.lookup });
    let response: Response;
    try {
      response = await options.fetchImpl(current.toString(), {
        method: "GET",
        redirect: "manual",
        headers: {
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "User-Agent": "content-workbench-public-parser/1.0",
        },
        signal: AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error) {
      if (isTimeoutError(error)) {
        throw new ResearchError("fetch_error", "公开页面抓取超时，请稍后重试。");
      }
      throw new ResearchError("fetch_error", "公开页面抓取失败，请检查链接是否可公开访问。");
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new ResearchError("fetch_error", "公开页面返回了无效重定向。");
      }
      if (redirectCount === MAX_REDIRECTS) {
        throw new ResearchError("fetch_error", "重定向次数过多，已停止解析。");
      }
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        throw new ResearchError("fetch_error", "公开页面返回了无效重定向。");
      }
      current = next;
      continue;
    }

    if (!response.ok) {
      throw new ResearchError("fetch_error", `公开页面抓取失败（HTTP ${response.status}）。`);
    }

    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new ResearchError("fetch_error", "仅支持解析公开 HTML 页面。");
    }

    try {
      const html = await readLimitedText(response, MAX_PUBLIC_HTML_BYTES);
      return { html, finalUrl: current };
    } catch (error) {
      if (error instanceof ResearchError) throw error;
      if (isTimeoutError(error)) {
        throw new ResearchError("fetch_error", "公开页面抓取超时，请稍后重试。");
      }
      throw new ResearchError("fetch_error", "公开页面读取失败，请稍后重试。");
    }
  }
  throw new ResearchError("fetch_error", "重定向次数过多，已停止解析。");
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#(\d+);/g, (_, decimal: string) => {
      const code = Number.parseInt(decimal, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function collapseText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").replace(/\s+/g, " ").trim();
}

function stripTags(html: string): string {
  return collapseText(decodeHtmlEntities(html.replace(/<[^>]*>/g, " ")));
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = decodeHtmlEntities(value);
  }
  return attrs;
}

function collectMetaMap(html: string): Record<string, string> {
  const map: Record<string, string> = {};
  const metaPattern = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaPattern.exec(html)) !== null) {
    const attrs = parseAttributes(match[0]);
    const key = (attrs.property || attrs.name || attrs.itemprop || "").toLowerCase();
    const content = attrs.content;
    if (key && content !== undefined && map[key] === undefined) {
      map[key] = content;
    }
  }
  return map;
}

type JsonLdInfo = {
  title: string | null;
  description: string | null;
  author: string | null;
  publishedAt: string | null;
  coverUrl: string | null;
  siteName: string | null;
  tags: string[];
};

function asString(value: unknown): string | null {
  if (typeof value === "string") return collapseText(value) || null;
  if (typeof value === "number") return String(value);
  return null;
}

function extractImage(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const candidate = extractImage(item);
      if (candidate) return candidate;
    }
    return null;
  }
  if (value && typeof value === "object" && "url" in value) {
    return asString((value as { url?: unknown }).url);
  }
  return null;
}

function extractAuthor(value: unknown): string | null {
  if (typeof value === "string") return collapseText(value) || null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const candidate = extractAuthor(item);
      if (candidate) return candidate;
    }
    return null;
  }
  if (value && typeof value === "object" && "name" in value) {
    return asString((value as { name?: unknown }).name);
  }
  return null;
}

function extractTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => asString(item))
      .filter((item): item is string => Boolean(item))
      .slice(0, 10);
  }
  if (typeof value === "string") {
    return value
      .split(/[,，]/)
      .map((item) => collapseText(item))
      .filter(Boolean)
      .slice(0, 10);
  }
  return [];
}

function typeMatches(value: unknown): boolean {
  const types = Array.isArray(value) ? value : [value];
  const targets = new Set([
    "Article",
    "NewsArticle",
    "BlogPosting",
    "SocialMediaPosting",
    "VideoObject",
    "CreativeWork",
  ]);
  return types.some((type) => typeof type === "string" && targets.has(type));
}

function extractJsonLdInfo(html: string): JsonLdInfo {
  const info: JsonLdInfo = {
    title: null,
    description: null,
    author: null,
    publishedAt: null,
    coverUrl: null,
    siteName: null,
    tags: [],
  };
  const scriptPattern =
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptPattern.exec(html)) !== null) {
    const raw = match[1].trim();
    if (!raw || raw.length > 200_000) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || typeof current !== "object") continue;
      if (Array.isArray(current)) {
        queue.push(...current);
        continue;
      }
      const record = current as Record<string, unknown>;
      if (record["@graph"]) queue.push(record["@graph"]);
      if (!typeMatches(record["@type"])) continue;
      info.title ??= asString(record.headline) ?? asString(record.name);
      info.description ??= asString(record.description);
      info.author ??= extractAuthor(record.author);
      info.publishedAt ??= asString(record.datePublished);
      info.coverUrl ??= extractImage(record.image);
      info.siteName ??= extractAuthor(record.publisher);
      if (info.tags.length === 0) info.tags = extractTags(record.keywords);
    }
  }
  return info;
}

function resolveHttpUrl(value: string | null, baseUrl: URL): string | null {
  if (!value) return null;
  try {
    const resolved = new URL(value, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

function normalizeIsoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function extractExcerpt(html: string): string {
  const withoutNoise = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const article =
    withoutNoise.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ??
    withoutNoise.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ??
    withoutNoise.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ??
    withoutNoise;
  return stripTags(article).slice(0, MAX_EXCERPT_LENGTH);
}

export function extractPublicWorkMetadata(html: string, baseUrl: string): PublicWorkMetadata {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new ResearchError("validation_error", "链接格式不合法。");
  }
  const meta = collectMetaMap(html);
  const jsonLd = extractJsonLdInfo(html);
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title =
    collapseText(meta["og:title"] ?? "") ||
    collapseText(meta["twitter:title"] ?? "") ||
    jsonLd.title ||
    stripTags(titleTag ?? "") ||
    base.hostname;
  const description =
    collapseText(meta["og:description"] ?? "") ||
    collapseText(meta["description"] ?? "") ||
    jsonLd.description ||
    "";
  const excerpt = extractExcerpt(html) || description;
  const author =
    collapseText(meta["author"] ?? "") ||
    jsonLd.author ||
    collapseText(meta["article:author"] ?? "") ||
    null;
  const publishedRaw =
    meta["article:published_time"] ??
    meta["og:published_time"] ??
    meta["date"] ??
    jsonLd.publishedAt ??
    null;
  const coverRaw =
    meta["og:image"] ??
    meta["twitter:image"] ??
    jsonLd.coverUrl ??
    null;
  const keywords = extractTags(meta["keywords"] ?? "");
  const tags = keywords.length > 0 ? keywords : jsonLd.tags;
  const siteName =
    collapseText(meta["og:site_name"] ?? "") ||
    jsonLd.siteName ||
    base.hostname;

  return {
    url: base.toString(),
    title: title.slice(0, 200),
    description: description.slice(0, 500),
    excerpt: excerpt.slice(0, MAX_EXCERPT_LENGTH),
    siteName: siteName.slice(0, 100),
    author: author ? author.slice(0, 80) : null,
    publishedAt: normalizeIsoDate(publishedRaw),
    coverUrl: resolveHttpUrl(coverRaw, base),
    tags: tags.slice(0, 10),
  };
}

export async function parsePublicWorkUrl(
  rawUrl: string,
  options: PublicFetchOptions = {},
): Promise<PublicWorkMetadata> {
  const env = options.env ?? process.env;
  const lookupImpl = options.lookup ?? defaultLookup;
  const fakeMode = env.RESEARCH_PUBLIC_FETCH_MODE?.trim().toLowerCase() === "fake";
  const initialUrl = await assertPublicHttpUrl(rawUrl, {
    lookup: fakeMode ? async () => ["93.184.216.34"] : lookupImpl,
  });

  if (fakeMode) {
    return fakeMetadata(initialUrl);
  }

  const timeoutMs =
    options.timeoutMs && options.timeoutMs > 0
      ? options.timeoutMs
      : Number(env.RESEARCH_TIMEOUT_MS) > 0
        ? Number(env.RESEARCH_TIMEOUT_MS)
        : DEFAULT_PUBLIC_FETCH_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const { html, finalUrl } = await fetchPublicHtml(initialUrl, {
    fetchImpl,
    lookup: lookupImpl,
    timeoutMs,
  });
  const metadata = extractPublicWorkMetadata(html, finalUrl.toString());
  if (
    metadata.title === finalUrl.hostname &&
    !metadata.description &&
    !metadata.excerpt
  ) {
    throw new ResearchError(
      "fetch_error",
      "未能从页面解析到公开作品信息（可能需要登录或页面为动态渲染），请手动添加。",
    );
  }
  return metadata;
}
