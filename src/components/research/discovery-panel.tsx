"use client";

import { useActionState, useId } from "react";
import {
  saveSearchLeadAction,
  searchResearchAction,
  type ResearchFormActionState,
  type ResearchSearchActionState,
} from "@/app/actions/research";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RESEARCH_PROVIDER_LABELS } from "@/lib/research/labels";
import type { ResearchSearchProvider, SearchLead } from "@/lib/research/types";
import { SELECT_CLASS, TrackSelect, type TrackOption } from "./form-controls";

function SaveLeadButton({
  lead,
  trackId,
  provider,
  query,
}: {
  lead: SearchLead;
  trackId?: string | null;
  provider?: string;
  query?: string;
}) {
  const [state, action, pending] = useActionState<ResearchFormActionState | undefined, FormData>(
    saveSearchLeadAction,
    undefined,
  );

  return (
    <form data-testid="save-lead-form" action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="title" value={lead.title} />
      <input type="hidden" name="url" value={lead.url} />
      <input type="hidden" name="snippet" value={lead.snippet} />
      <input type="hidden" name="sourceName" value={lead.sourceName ?? ""} />
      <input type="hidden" name="publishedAt" value={lead.publishedAt ?? ""} />
      <input type="hidden" name="query" value={lead.query ?? query ?? ""} />
      <input type="hidden" name="provider" value={provider ?? ""} />
      <input type="hidden" name="trackId" value={trackId ?? ""} />
      <Button type="submit" variant="outline" size="sm" disabled={pending || state?.ok === true}>
        {state?.ok ? "已收藏" : pending ? "收藏中…" : "收藏到灵感池"}
      </Button>
      {state?.message ? (
        <span
          role="status"
          className={
            state.ok
              ? "text-xs text-[var(--color-success)]"
              : "text-xs text-[var(--color-danger)]"
          }
        >
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

export function ResearchDiscoveryPanel({
  tracks,
  configured,
  provider,
}: {
  tracks: TrackOption[];
  configured: boolean;
  provider: ResearchSearchProvider;
}) {
  const [state, action, pending] = useActionState<
    ResearchSearchActionState | undefined,
    FormData
  >(searchResearchAction, undefined);
  const searchId = useId();
  const trackId = useId();

  return (
    <div className="flex flex-col gap-4">
      {!configured ? (
        <Alert>
          <AlertDescription>
            当前未配置可用的公开搜索 Provider；仍可使用手动添加与公开链接解析。配置
            RESEARCH_SEARCH_PROVIDER 与 RESEARCH_SEARCH_API_KEY 后可使用联网搜索。
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          data-testid="research-search-form"
          action={action}
          noValidate
          className="flex flex-col gap-3 rounded-[18px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
        >
          <input type="hidden" name="mode" value="query" />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={searchId}>搜索关键词（热点 / 话题 / 参考方向）</Label>
            <Input
              id={searchId}
              name="query"
              placeholder="例如：职场面试 选题"
              maxLength={200}
            />
          </div>
          <TrackSelect
            id={trackId}
            tracks={tracks}
            label="关联赛道（可选）"
            emptyLabel="不关联赛道"
          />
          <div>
            <Button type="submit" disabled={pending || !configured}>
              {pending ? "搜索中…" : "搜索热点线索"}
            </Button>
          </div>
        </form>

        <form
          data-testid="track-discover-form"
          action={action}
          noValidate
          className="flex flex-col gap-3 rounded-[18px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
        >
          <input type="hidden" name="mode" value="track" />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${trackId}-discover`}>按赛道发现同赛道话题与内容线索</Label>
            <select
              id={`${trackId}-discover`}
              name="trackId"
              defaultValue={tracks[0]?.id ?? ""}
              disabled={tracks.length === 0}
              className={SELECT_CLASS}
            >
              {tracks.length === 0 ? (
                <option value="">请先创建赛道</option>
              ) : (
                tracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            按赛道关键词与目标平台生成查询，结果是公开搜索线索，不是平台原生热榜或精确互动数据。
          </p>
          <div>
            <Button type="submit" disabled={pending || !configured || tracks.length === 0}>
              {pending ? "发现中…" : "发现同赛道线索"}
            </Button>
          </div>
        </form>
      </div>

      {state?.message ? (
        <Alert
          data-testid="research-search-message"
          variant={state.ok ? "default" : "destructive"}
        >
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      {state?.results && state.results.length > 0 ? (
        <ul className="flex flex-col gap-3" aria-label="搜索线索结果">
          {state.results.map((lead) => (
            <li
              key={lead.url}
              data-testid="search-lead-item"
              className="flex flex-wrap items-start justify-between gap-3 rounded-[16px] border border-border/70 bg-card/80 p-3.5"
            >
              <div className="min-w-0 flex-1">
                <a
                  href={lead.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-words text-sm font-medium text-[var(--color-brand-ink)] hover:underline"
                >
                  {lead.title}
                </a>
                {lead.snippet ? (
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {lead.snippet}
                  </p>
                ) : null}
                <p className="mt-1.5 break-all text-xs text-muted-foreground">
                  {lead.sourceName ? `${lead.sourceName} · ` : ""}
                  {lead.query ? `查询：${lead.query} · ` : ""}
                  {lead.url}
                </p>
              </div>
              <SaveLeadButton
                lead={lead}
                trackId={state.trackId}
                provider={state.provider}
                query={state.query}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {provider === "fake" && configured ? (
        <p className="text-xs text-muted-foreground">
          当前为 {RESEARCH_PROVIDER_LABELS[provider]}：结果仅用于离线演示与测试。
        </p>
      ) : null}
    </div>
  );
}
