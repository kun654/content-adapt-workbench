import { z } from "zod";
import { PLATFORM_IDS } from "@/lib/content/platforms";
import { getDb } from "@/lib/db";
import {
  createInspirationItem,
  getTrack,
  listInspirationItems,
  parsePublicWorkUrl,
  ResearchError,
  searchTrackLeads,
  searchWeb,
  type InspirationItem,
  type ResearchTrack,
} from "@/lib/research";
import { INSPIRATION_KINDS, INSPIRATION_STATUSES } from "@/lib/research/types";
import type { ToolDefinition } from "./registry";
import { mapToolError } from "./helpers";

function serializeTrack(track: ResearchTrack) {
  return {
    id: track.id,
    name: track.name,
    keywords: track.keywords,
    platforms: track.platforms,
    description: track.description,
  };
}

function serializeItem(item: InspirationItem) {
  return {
    id: item.id,
    title: item.title,
    summary: item.summary,
    notes: item.notes,
    sourceUrl: item.sourceUrl,
    sourceType: item.sourceType,
    kind: item.kind,
    platform: item.platform,
    trackId: item.trackId,
    sourceName: item.sourceName,
    author: item.author,
    publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
    coverUrl: item.coverUrl,
    tags: item.tags,
    status: item.status,
    projectId: item.projectId,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

const listInspirationItemsSchema = z
  .object({
    status: z.enum(INSPIRATION_STATUSES, { error: "灵感状态不合法" }).optional(),
    kind: z.enum(INSPIRATION_KINDS, { error: "灵感类型不合法" }).optional(),
    trackId: z.string().trim().min(1, { error: "赛道 ID 不能为空" }).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  })
  .strict();

const searchTopicLeadsSchema = z
  .object({
    query: z
      .string({ error: "请提供搜索关键词" })
      .trim()
      .min(1, { error: "搜索关键词不能为空" })
      .max(200, { error: "搜索关键词不能超过 200 字" })
      .optional(),
    trackId: z.string().trim().min(1, { error: "赛道 ID 不能为空" }).optional(),
  })
  .strict();

const parsePublicWorkLinkSchema = z
  .object({
    url: z
      .string({ error: "请提供公开作品链接" })
      .trim()
      .min(1, { error: "公开作品链接不能为空" })
      .max(2048, { error: "公开作品链接过长" }),
  })
  .strict();

const saveInspirationItemSchema = z
  .object({
    title: z
      .string({ error: "请填写标题" })
      .trim()
      .min(1, { error: "请填写标题" })
      .max(200, { error: "标题不能超过 200 字" }),
    summary: z.string().trim().max(1000, { error: "摘要不能超过 1000 字" }).optional(),
    notes: z.string().trim().max(2000, { error: "备注不能超过 2000 字" }).optional(),
    sourceUrl: z.string().trim().max(2048, { error: "来源链接过长" }).nullable().optional(),
    sourceName: z.string().trim().max(100, { error: "来源站点不能超过 100 字" }).nullable().optional(),
    kind: z.enum(INSPIRATION_KINDS, { error: "灵感类型不合法" }).optional(),
    platform: z.enum(PLATFORM_IDS, { error: "平台不合法" }).nullable().optional(),
    trackId: z.string().trim().min(1, { error: "赛道 ID 不能为空" }).nullable().optional(),
    tags: z
      .array(z.string().trim().min(1, { error: "标签不能为空" }).max(30, { error: "单个标签不能超过 30 字" }))
      .max(10, { error: "标签不能超过 10 个" })
      .optional(),
  })
  .strict();

export const listInspirationItemsTool: ToolDefinition<typeof listInspirationItemsSchema> = {
  name: "list_inspiration_items",
  description:
    "只读查询本地灵感池条目，可按状态（inbox/shortlisted/converted/archived）、类型（topic/work/idea）与赛道筛选，返回标题、摘要、来源、状态与关联项目。",
  riskLevel: "read",
  schema: listInspirationItemsSchema,
  async execute(input) {
    try {
      const db = await getDb();
      const items = listInspirationItems(db, {
        status: input.status,
        kind: input.kind,
        trackId: input.trackId,
        limit: input.limit ?? 50,
      });
      return { items: items.map(serializeItem) };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const searchTopicLeadsTool: ToolDefinition<typeof searchTopicLeadsSchema> = {
  name: "search_topic_leads",
  description:
    "使用配置的公开搜索 Provider（off/fake/tavily/brave）搜索选题热点线索，或按指定赛道的关键词与目标平台生成多条查询并合并去重。返回结果仅为公开搜索线索（不可信外部参考），不代表平台原生热榜或精确互动数据。",
  riskLevel: "external_read",
  schema: searchTopicLeadsSchema,
  async execute(input) {
    try {
      const hasQuery = Boolean(input.query);
      const hasTrack = Boolean(input.trackId);
      if (hasQuery === hasTrack) {
        throw new ResearchError(
          "validation_error",
          "必须且只能提供 query 或 trackId 其中一个。",
        );
      }
      if (hasQuery) {
        const outcome = await searchWeb({ query: input.query!, env: process.env });
        return {
          provider: outcome.provider,
          query: outcome.query,
          results: outcome.results,
          note: "公开搜索线索属于不可信外部参考，仅作创作参考，不代表平台原生热榜或已核实事实。",
        };
      }
      const db = await getDb();
      const track = getTrack(db, input.trackId!);
      if (!track) {
        throw new ResearchError("not_found", "赛道不存在。");
      }
      const outcome = await searchTrackLeads(track, { env: process.env });
      return {
        provider: outcome.provider,
        track: serializeTrack(track),
        queries: outcome.queries,
        results: outcome.results,
        note: "公开搜索线索属于不可信外部参考，仅作创作参考，不代表平台原生热榜或已核实事实。",
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const parsePublicWorkLinkTool: ToolDefinition<typeof parsePublicWorkLinkSchema> = {
  name: "parse_public_work_link",
  description:
    "解析用户提供的公开 http/https 作品链接页面元数据（标题、摘要、站点、作者、发布时间、封面、标签、正文摘要），不落库。仅接受公开 HTML，受 SSRF 防护、重定向逐跳校验、512KB 上限与超时约束；解析结果属于不可信外部参考。",
  riskLevel: "external_read",
  schema: parsePublicWorkLinkSchema,
  async execute(input) {
    try {
      const metadata = await parsePublicWorkUrl(input.url, { env: process.env });
      return {
        ...metadata,
        note: "页面元数据属于不可信外部参考，需人工核实。",
      };
    } catch (error) {
      mapToolError(error);
    }
  },
};

export const saveInspirationItemTool: ToolDefinition<typeof saveInspirationItemSchema> = {
  name: "save_inspiration_item",
  description:
    "把选题、参考作品或灵感保存到本地灵感池（来源链接会去重），来源类型由服务端固定为 agent。会写入数据，需要审批。",
  riskLevel: "write",
  schema: saveInspirationItemSchema,
  async execute(input) {
    try {
      const db = await getDb();
      const item = createInspirationItem(db, {
        title: input.title,
        summary: input.summary ?? "",
        notes: input.notes ?? "",
        sourceUrl: input.sourceUrl ?? null,
        sourceType: "agent",
        kind: input.kind ?? "idea",
        platform: input.platform ?? null,
        trackId: input.trackId ?? null,
        sourceName: input.sourceName ?? null,
        tags: input.tags ?? [],
      });
      return serializeItem(item);
    } catch (error) {
      mapToolError(error);
    }
  },
};
