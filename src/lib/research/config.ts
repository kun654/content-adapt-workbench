import { z } from "zod";
import { isHttpUrl } from "@/lib/shared/links";
import { ResearchError } from "./errors";
import { RESEARCH_PROVIDER_LABELS } from "./labels";
import {
  RESEARCH_SEARCH_PROVIDERS,
  type ResearchSearchProvider,
  type SearchProviderStatus,
} from "./types";

export type ResearchEnv = Record<string, string | undefined>;

export const DEFAULT_RESEARCH_TIMEOUT_MS = 10_000;
export const DEFAULT_RESEARCH_MAX_RESULTS = 8;
export const MAX_RESEARCH_RESULTS = 10;

export const DEFAULT_TAVILY_ENDPOINT = "https://api.tavily.com/search";
export const DEFAULT_BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

export type ResolvedSearchConfig = {
  provider: Exclude<ResearchSearchProvider, "off">;
  apiKey: string | null;
  endpoint: string | null;
  timeoutMs: number;
  maxResults: number;
};

function readValue(env: ResearchEnv, name: string): string | null {
  const raw = env[name]?.trim();
  return raw ? raw : null;
}

function readPositiveInt(env: ResearchEnv, name: string, fallback: number): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) return fallback;
  return value;
}

export function loadResearchMaxResults(env: ResearchEnv = process.env): number {
  return Math.min(
    MAX_RESEARCH_RESULTS,
    readPositiveInt(env, "RESEARCH_MAX_RESULTS", DEFAULT_RESEARCH_MAX_RESULTS),
  );
}

export function getResearchSearchStatus(env: ResearchEnv = process.env): SearchProviderStatus {
  const raw = (readValue(env, "RESEARCH_SEARCH_PROVIDER") ?? "off").toLowerCase();
  if (!RESEARCH_SEARCH_PROVIDERS.includes(raw as ResearchSearchProvider)) {
    return {
      provider: "off",
      configured: false,
      label: "配置错误",
      message: "RESEARCH_SEARCH_PROVIDER 仅支持 off、fake、tavily、brave。",
    };
  }
  const provider = raw as ResearchSearchProvider;
  const label = RESEARCH_PROVIDER_LABELS[provider];
  if (provider === "off") {
    return {
      provider,
      configured: false,
      label,
      message:
        "未配置公开搜索服务：仍可手动添加灵感或解析公开链接；如需联网搜索，请设置 RESEARCH_SEARCH_PROVIDER 与 RESEARCH_SEARCH_API_KEY。",
    };
  }
  if (provider === "fake") {
    return {
      provider,
      configured: true,
      label,
      message: "离线测试模式：返回确定性假搜索结果，不访问外部网络，不代表真实热点。",
    };
  }
  const apiKey = readValue(env, "RESEARCH_SEARCH_API_KEY");
  if (!apiKey) {
    return {
      provider,
      configured: false,
      label,
      message: `已选择 ${label}，但缺少环境变量 RESEARCH_SEARCH_API_KEY。`,
    };
  }
  return {
    provider,
    configured: true,
    label,
    message: `已配置 ${label}；API Key 只在服务端使用，不会回显到页面、错误或日志。`,
  };
}

export function requireSearchConfig(env: ResearchEnv = process.env): ResolvedSearchConfig {
  const status = getResearchSearchStatus(env);
  if (status.provider === "off" || !status.configured) {
    throw new ResearchError("not_configured", status.message);
  }
  const provider = status.provider;
  const apiKey = readValue(env, "RESEARCH_SEARCH_API_KEY");
  if (provider !== "fake" && !apiKey) {
    throw new ResearchError("not_configured", status.message);
  }
  const endpoint = readValue(env, "RESEARCH_SEARCH_ENDPOINT");
  if (endpoint && !isHttpUrl(endpoint)) {
    throw new ResearchError(
      "provider_error",
      "RESEARCH_SEARCH_ENDPOINT 不是合法的 http(s) 地址。",
    );
  }
  return {
    provider,
    apiKey,
    endpoint,
    timeoutMs: readPositiveInt(env, "RESEARCH_TIMEOUT_MS", DEFAULT_RESEARCH_TIMEOUT_MS),
    maxResults: loadResearchMaxResults(env),
  };
}

export const researchConfigSchema = z.object({
  timeoutMs: z.number().int().positive().default(DEFAULT_RESEARCH_TIMEOUT_MS),
  maxResults: z.number().int().min(1).max(MAX_RESEARCH_RESULTS).default(DEFAULT_RESEARCH_MAX_RESULTS),
});
