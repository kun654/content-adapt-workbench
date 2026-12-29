import { z } from "zod";
import { PLATFORMS } from "@/lib/content/platforms";
import { isHttpUrl } from "@/lib/shared/links";
import {
  requireSearchConfig,
  loadResearchMaxResults,
  DEFAULT_BRAVE_ENDPOINT,
  DEFAULT_TAVILY_ENDPOINT,
  type ResearchEnv,
} from "./config";
import { ResearchError, redactResearchMessage } from "./errors";
import type { ResearchTrack, SearchLead } from "./types";

const MAX_QUERY_LENGTH = 200;

const tavilyResultSchema = z.object({
  results: z.array(
    z
      .object({
        title: z.string().nullable().optional(),
        url: z.string(),
        content: z.string().nullable().optional(),
        published_date: z.string().nullable().optional(),
      })
      .passthrough(),
  ),
});

const braveResultSchema = z.object({
  web: z
    .object({
      results: z.array(
        z
          .object({
            title: z.string().nullable().optional(),
            url: z.string(),
            description: z.string().nullable().optional(),
            page_age: z.string().nullable().optional(),
          })
          .passthrough(),
      )
      .optional(),
    })
    .optional(),
});

function normalizePublishedAt(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function fakeSearch(query: string, maxResults: number): SearchLead[] {
  const normalized = query.trim();
  const encoded = encodeURIComponent(normalized).slice(0, 80);
  const count = Math.min(3, maxResults);
  const templates = [
    {
      suffix: "热点话题整理",
      snippet: `围绕「${normalized}」的公开讨论与话题方向示例（离线测试数据，不代表真实热点）。`,
    },
    {
      suffix: "创作案例参考",
      snippet: `围绕「${normalized}」的公开内容案例线索示例（离线测试数据，不代表真实互动数据）。`,
    },
    {
      suffix: "用户需求观察",
      snippet: `围绕「${normalized}」的受众问题与选题切入点示例（离线测试数据）。`,
    },
  ];
  return templates.slice(0, count).map((item, index) => ({
    title: `${normalized} · ${item.suffix} #${index + 1}`,
    url: `https://example.com/research/${encoded || "lead"}-${index + 1}`,
    snippet: item.snippet,
    sourceName: "离线测试搜索",
    publishedAt: "2026-12-29T00:00:00.000Z",
    query: normalized,
  }));
}

function timeoutSignal(ms: number): AbortSignal {
  return AbortSignal.timeout(ms);
}

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function validLeads(
  items: Array<{
    title?: string | null;
    url: string;
    snippet?: string | null;
    publishedAt?: string | null;
    sourceName?: string | null;
  }>,
  query: string,
  maxResults: number,
): SearchLead[] {
  const seen = new Set<string>();
  const leads: SearchLead[] = [];
  for (const item of items) {
    const url = item.url.trim();
    if (!isHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);
    let fallbackTitle = url;
    try {
      fallbackTitle = new URL(url).hostname;
    } catch {
      // 已在 isHttpUrl 中校验
    }
    const title = collapse(item.title ?? "") || fallbackTitle;
    leads.push({
      title: title.slice(0, 200),
      url,
      snippet: collapse(item.snippet ?? "").slice(0, 500),
      sourceName: item.sourceName ? collapse(item.sourceName).slice(0, 100) : null,
      publishedAt: normalizePublishedAt(item.publishedAt),
      query,
    });
    if (leads.length >= maxResults) break;
  }
  return leads;
}

export type SearchWebInput = {
  query: string;
  env?: ResearchEnv;
  fetchImpl?: typeof fetch;
};

export type SearchWebResult = {
  provider: "fake" | "tavily" | "brave";
  query: string;
  results: SearchLead[];
};

/**
 * 调用已配置的公开搜索 Provider。错误消息已脱敏，不包含 API Key。
 */
export async function searchWeb(input: SearchWebInput): Promise<SearchWebResult> {
  const query = collapse(input.query ?? "");
  if (!query) {
    throw new ResearchError("validation_error", "搜索关键词不能为空。");
  }
  if (query.length > MAX_QUERY_LENGTH) {
    throw new ResearchError("validation_error", `搜索关键词不能超过 ${MAX_QUERY_LENGTH} 字。`);
  }
  const env = input.env ?? process.env;
  const config = requireSearchConfig(env);
  const fetchImpl = input.fetchImpl ?? fetch;

  if (config.provider === "fake") {
    return {
      provider: "fake",
      query,
      results: fakeSearch(query, config.maxResults),
    };
  }

  const apiKey = config.apiKey!;
  try {
    let response: Response;
    if (config.provider === "tavily") {
      const endpoint = config.endpoint ?? DEFAULT_TAVILY_ENDPOINT;
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query,
          max_results: config.maxResults,
          search_depth: "basic",
        }),
        signal: timeoutSignal(config.timeoutMs),
      });
    } else {
      const endpoint = new URL(config.endpoint ?? DEFAULT_BRAVE_ENDPOINT);
      endpoint.searchParams.set("q", query);
      endpoint.searchParams.set("count", String(config.maxResults));
      response = await fetchImpl(endpoint.toString(), {
        method: "GET",
        headers: {
          Accept: "application/json",
          "X-Subscription-Token": apiKey,
        },
        signal: timeoutSignal(config.timeoutMs),
      });
    }

    if (!response.ok) {
      throw new ResearchError(
        "provider_error",
        redactResearchMessage(`搜索服务调用失败（HTTP ${response.status}）。`, apiKey),
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ResearchError("provider_error", "搜索服务返回了无法解析的数据。");
    }

    if (config.provider === "tavily") {
      const parsed = tavilyResultSchema.safeParse(payload);
      if (!parsed.success) {
        throw new ResearchError("provider_error", "搜索服务返回格式不符合预期。");
      }
      return {
        provider: "tavily",
        query,
        results: validLeads(
          parsed.data.results.map((item) => ({
            title: item.title,
            url: item.url,
            snippet: item.content,
            publishedAt: item.published_date,
          })),
          query,
          config.maxResults,
        ),
      };
    }

    const parsed = braveResultSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ResearchError("provider_error", "搜索服务返回格式不符合预期。");
    }
    return {
      provider: "brave",
      query,
      results: validLeads(
        (parsed.data.web?.results ?? []).map((item) => ({
          title: item.title,
          url: item.url,
          snippet: item.description,
          publishedAt: item.page_age,
        })),
        query,
        config.maxResults,
      ),
    };
  } catch (error) {
    if (error instanceof ResearchError) throw error;
    if (isTimeoutError(error)) {
      throw new ResearchError("provider_error", "搜索服务请求超时，请稍后重试。");
    }
    throw new ResearchError("provider_error", "搜索服务网络请求失败，请检查网络或服务地址。");
  }
}

export function buildTrackQueries(track: Pick<ResearchTrack, "name" | "keywords" | "platforms">): string[] {
  const platformLabels = track.platforms
    .map((id) => PLATFORMS.find((platform) => platform.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const platformText = platformLabels.join(" ");
  const keywords = track.keywords
    .map((keyword) => keyword.trim())
    .filter(Boolean)
    .slice(0, 4);
  const keywordText = (keywords[0] ? keywords : [track.name]).join(" ").slice(0, 80);
  const base = [track.name.trim(), keywordText].filter(Boolean).join(" ");
  const queries = [
    `${base} 热点 话题 ${platformText}`.trim(),
    `${base} 爆款 作品 案例 ${platformText}`.trim(),
  ];
  return Array.from(new Set(queries.map((query) => collapse(query).slice(0, MAX_QUERY_LENGTH))));
}

export type TrackLeadsResult = {
  provider: SearchWebResult["provider"];
  queries: string[];
  results: SearchLead[];
};

/**
 * 按赛道发现公开话题与内容线索。结果来自搜索 Provider 的公开搜索结果，
 * 不是平台原生热榜，也不包含精确互动数据。
 */
export async function searchTrackLeads(
  track: Pick<ResearchTrack, "name" | "keywords" | "platforms">,
  options: { env?: ResearchEnv; fetchImpl?: typeof fetch } = {},
): Promise<TrackLeadsResult> {
  const env = options.env ?? process.env;
  const queries = buildTrackQueries(track);
  const maxResults = loadResearchMaxResults(env);
  const seen = new Set<string>();
  const results: SearchLead[] = [];
  let provider: SearchWebResult["provider"] = "fake";
  for (const query of queries) {
    const response = await searchWeb({ query, env, fetchImpl: options.fetchImpl });
    provider = response.provider;
    for (const lead of response.results) {
      if (seen.has(lead.url)) continue;
      seen.add(lead.url);
      results.push({ ...lead, query });
      if (results.length >= maxResults) break;
    }
    if (results.length >= maxResults) break;
  }
  return { provider, queries, results };
}
