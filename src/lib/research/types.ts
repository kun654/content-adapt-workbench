import type { PlatformId } from "@/lib/content/platforms";

export const RESEARCH_SEARCH_PROVIDERS = ["off", "fake", "tavily", "brave"] as const;

export type ResearchSearchProvider = (typeof RESEARCH_SEARCH_PROVIDERS)[number];

export const INSPIRATION_KINDS = ["topic", "work", "idea"] as const;

export type InspirationKind = (typeof INSPIRATION_KINDS)[number];

export const INSPIRATION_SOURCE_TYPES = [
  "manual",
  "search",
  "public_parse",
  "agent",
  "comment_insight",
] as const;

export type InspirationSourceType = (typeof INSPIRATION_SOURCE_TYPES)[number];

export const INSPIRATION_STATUSES = [
  "inbox",
  "shortlisted",
  "converted",
  "archived",
] as const;

export type InspirationStatus = (typeof INSPIRATION_STATUSES)[number];

export type ResearchTrack = {
  id: string;
  name: string;
  keywords: string[];
  platforms: PlatformId[];
  description: string;
  createdAt: Date;
  updatedAt: Date;
};

export type InspirationItem = {
  id: string;
  title: string;
  summary: string;
  notes: string;
  sourceUrl: string | null;
  sourceType: InspirationSourceType;
  kind: InspirationKind;
  platform: PlatformId | null;
  trackId: string | null;
  sourceName: string | null;
  author: string | null;
  publishedAt: Date | null;
  coverUrl: string | null;
  tags: string[];
  status: InspirationStatus;
  projectId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
};

export type SearchLead = {
  title: string;
  url: string;
  snippet: string;
  sourceName: string | null;
  publishedAt: string | null;
  query?: string;
};

export type SearchProviderStatus = {
  provider: ResearchSearchProvider;
  configured: boolean;
  label: string;
  message: string;
};

export type PublicWorkMetadata = {
  url: string;
  title: string;
  description: string;
  excerpt: string;
  siteName: string | null;
  author: string | null;
  publishedAt: string | null;
  coverUrl: string | null;
  tags: string[];
};
