"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import type { PlatformId } from "@/lib/content/platforms";
import {
  createManualInspiration,
  createTrack,
  deleteInspirationItem,
  deleteTrack,
  getTrack,
  parseAndSavePublicWork,
  ResearchError,
  saveSearchLead,
  searchTrackLeads,
  searchWeb,
  updateInspirationStatus,
  convertInspirationToProject,
  RESEARCH_PROVIDER_LABELS,
  type InspirationKind,
  type ResearchSearchProvider,
  type SettableInspirationStatus,
  type SearchLead,
} from "@/lib/research";
import { fieldText } from "@/lib/shared/forms";

export type ResearchFormActionState = {
  ok?: boolean;
  message?: string;
};

export type ResearchSearchActionState = ResearchFormActionState & {
  results?: SearchLead[];
  trackId?: string | null;
  query?: string;
  provider?: ResearchSearchProvider;
};

function messageOf(error: unknown): string {
  if (error instanceof ResearchError) return error.message;
  return "操作失败，请稍后重试。";
}

function parseListText(text: string): string[] {
  return text
    .split(/[\n,，、]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function createTrackAction(
  _previousState: ResearchFormActionState | undefined,
  formData: FormData,
): Promise<ResearchFormActionState> {
  const db = await getDb();
  try {
    const platforms = formData
      .getAll("platforms")
      .map((value) => (typeof value === "string" ? value : ""));
    const track = createTrack(db, {
      name: fieldText(formData, "name"),
      keywords: parseListText(fieldText(formData, "keywords")),
      platforms: platforms as PlatformId[],
      description: fieldText(formData, "description"),
    });
    revalidatePath("/research");
    return { ok: true, message: `赛道「${track.name}」已保存。` };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function deleteTrackAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    deleteTrack(db, fieldText(formData, "trackId"));
  } catch (error) {
    if (!(error instanceof ResearchError)) throw error;
  }
  revalidatePath("/research");
}

export async function searchResearchAction(
  _previousState: ResearchSearchActionState | undefined,
  formData: FormData,
): Promise<ResearchSearchActionState> {
  const db = await getDb();
  const mode = fieldText(formData, "mode");
  const trackId = fieldText(formData, "trackId").trim() || null;
  try {
    if (mode === "track") {
      if (!trackId) {
        return { ok: false, message: "请先选择要发现的赛道。" };
      }
      const track = getTrack(db, trackId);
      if (!track) {
        return { ok: false, message: "所选赛道不存在，请刷新页面后重试。" };
      }
      const outcome = await searchTrackLeads(track, { env: process.env });
      return {
        ok: true,
        message:
          outcome.results.length > 0
            ? `按赛道「${track.name}」找到 ${outcome.results.length} 条公开搜索线索（${RESEARCH_PROVIDER_LABELS[outcome.provider]}）；这是公开搜索结果，不代表平台原生热榜或精确互动数据。`
            : "没有找到公开搜索线索，可调整赛道关键词或手动添加。",
        results: outcome.results,
        trackId,
        query: outcome.queries.join(" / "),
        provider: outcome.provider,
      };
    }
    const outcome = await searchWeb({ query: fieldText(formData, "query"), env: process.env });
    return {
      ok: true,
      message:
        outcome.results.length > 0
          ? `找到 ${outcome.results.length} 条公开搜索线索（${RESEARCH_PROVIDER_LABELS[outcome.provider]}）；结果仅作创作参考。`
          : "没有找到结果，可换关键词或手动添加。",
      results: outcome.results,
      trackId,
      query: outcome.query,
      provider: outcome.provider,
    };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function saveSearchLeadAction(
  _previousState: ResearchFormActionState | undefined,
  formData: FormData,
): Promise<ResearchFormActionState> {
  const db = await getDb();
  try {
    const lead: SearchLead = {
      title: fieldText(formData, "title"),
      url: fieldText(formData, "url"),
      snippet: fieldText(formData, "snippet"),
      sourceName: fieldText(formData, "sourceName") || null,
      publishedAt: fieldText(formData, "publishedAt") || null,
      query: fieldText(formData, "query") || undefined,
    };
    const trackId = fieldText(formData, "trackId").trim() || null;
    const provider = fieldText(formData, "provider").trim() || null;
    const kindField = fieldText(formData, "kind");
    const kind: InspirationKind =
      kindField === "work" || kindField === "idea" ? kindField : "topic";
    saveSearchLead(db, { lead, trackId, provider, kind });
    revalidatePath("/research");
    return { ok: true, message: "已收藏到灵感池。" };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function parsePublicWorkAction(
  _previousState: ResearchFormActionState | undefined,
  formData: FormData,
): Promise<ResearchFormActionState> {
  const db = await getDb();
  try {
    const trackId = fieldText(formData, "trackId").trim() || null;
    const item = await parseAndSavePublicWork(db, {
      url: fieldText(formData, "url"),
      trackId,
      env: process.env,
    });
    revalidatePath("/research");
    return { ok: true, message: `已解析并收藏：「${item.title}」。` };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function createInspirationAction(
  _previousState: ResearchFormActionState | undefined,
  formData: FormData,
): Promise<ResearchFormActionState> {
  const db = await getDb();
  try {
    const kindField = fieldText(formData, "kind");
    const platform = fieldText(formData, "platform").trim() || null;
    const item = createManualInspiration(db, {
      title: fieldText(formData, "title"),
      summary: fieldText(formData, "summary"),
      notes: fieldText(formData, "notes"),
      sourceUrl: fieldText(formData, "sourceUrl"),
      kind: kindField === "work" || kindField === "idea" ? kindField : "topic",
      platform: platform as PlatformId | null,
      trackId: fieldText(formData, "trackId").trim() || null,
      tags: parseListText(fieldText(formData, "tags")),
    });
    revalidatePath("/research");
    return { ok: true, message: `已添加到灵感池：「${item.title}」。` };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

export async function updateInspirationStatusAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    updateInspirationStatus(db, {
      itemId: fieldText(formData, "itemId"),
      status: fieldText(formData, "status") as SettableInspirationStatus,
    });
  } catch (error) {
    if (!(error instanceof ResearchError)) throw error;
  }
  revalidatePath("/research");
}

export async function deleteInspirationAction(formData: FormData): Promise<void> {
  const db = await getDb();
  try {
    deleteInspirationItem(db, fieldText(formData, "itemId"));
  } catch (error) {
    if (!(error instanceof ResearchError)) throw error;
  }
  revalidatePath("/research");
}

export async function convertInspirationAction(formData: FormData): Promise<void> {
  const db = await getDb();
  let projectId = "";
  try {
    const result = convertInspirationToProject(db, fieldText(formData, "itemId"));
    projectId = result.projectId;
  } catch (error) {
    const message = messageOf(error);
    redirect(`/research?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/research");
  revalidatePath("/workspace");
  revalidatePath("/");
  redirect(`/projects/${projectId}`);
}
