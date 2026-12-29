import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { SectionTabs } from "@/components/layout/section-tabs";
import { SETTINGS_TABS } from "@/components/layout/nav";

import Link from "next/link";
import { forgetMemoryEntryAction } from "@/app/actions/memory";
import {
  MemoryCreateForm,
  MemoryEditForm,
} from "@/components/memory/memory-forms";
import { StylePreferencesForm } from "@/components/memory/style-preferences-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  listMemoryEntries,
  listMemoryVersions,
} from "@/lib/memory/entries";
import {
  formatMemoryKindLabel,
  formatMemorySourceLabel,
  memoryScopeLabel,
  memoryVersionActionLabel,
} from "@/lib/memory/labels";
import { getStylePreferences } from "@/lib/memory/preferences";
import {
  MEMORY_KINDS,
  MEMORY_SCOPES,
  MEMORY_SOURCES,
  type MemoryKind,
  type MemoryScope,
  type MemorySource,
} from "@/lib/memory/types";
import { listProjects } from "@/lib/projects/service";
import { formatDateTime } from "@/lib/shared/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "风格偏好与记忆 · 创作工作台",
};

const selectClassName =
  "h-10 w-full min-w-0 rounded-[14px] border border-input bg-card/75 px-3 py-2 text-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-[var(--motion-duration-fast)] focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20";

type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(params: SearchParams, key: string): string {
  const value = params[key];
  return typeof value === "string" ? value : "";
}

function asEnum<T extends string>(values: readonly T[], value: string): T | undefined {
  return values.includes(value as T) ? (value as T) : undefined;
}

function structuredEntries(
  structured: Record<string, unknown> | null,
): Array<[string, string]> {
  if (!structured) return [];
  return Object.entries(structured).map(([key, value]) => [
    key,
    typeof value === "string" ? value : JSON.stringify(value),
  ]);
}

export default async function MemorySettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const scope = asEnum(MEMORY_SCOPES, firstParam(params, "scope"));
  const kind = asEnum(MEMORY_KINDS, firstParam(params, "kind"));
  const source = asEnum(MEMORY_SOURCES, firstParam(params, "source"));

  const now = new Date();
  const [preferences, projects, entries] = await Promise.all([
    getStylePreferences({ now }),
    listProjects(),
    listMemoryEntries(
      {
        scope: scope as MemoryScope | undefined,
        kind: kind as MemoryKind | undefined,
        source: source as MemorySource | undefined,
        includeExpired: true,
        includeDeleted: true,
        now,
      },
    ),
  ]);
  const activeEntries = entries.filter((entry) => entry.deletedAt === null);
  const deletedEntries = entries.filter((entry) => entry.deletedAt !== null);
  const versionsByEntry = new Map(
    await Promise.all(
      entries.map(async (entry) => [entry.id, await listMemoryVersions(entry.id, { limit: 10 })] as const),
    ),
  );
  const projectTitleById = new Map(projects.map((project) => [project.id, project.title]));

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[32px] sm:leading-[38px]">
            风格偏好与长期记忆
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            显式风格偏好永远是强约束；记忆条目按来源溯源并保留版本历史。编辑学习与自动抽取只写入记忆条目，不会修改显式偏好。
          </p>
        </div>

        <SectionTabs items={SETTINGS_TABS} ariaLabel="设置导航" />

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>风格偏好</h2>
            </CardTitle>
            <CardDescription>
              保存后 revision 递增；遇到并发更新时会保留你的输入并展示服务端最新版本，确认后以新 revision 重新提交。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StylePreferencesForm preferences={preferences} />
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>新建记忆</h2>
            </CardTitle>
            <CardDescription>
              手动记忆来源固定记录为 manual。可设置重要度、置信度与可选有效期；过期条目不参与检索。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MemoryCreateForm
              projects={projects.map((project) => ({
                id: project.id,
                title: project.title,
              }))}
              idempotencyKey={`manual:${randomUUID()}`}
            />
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>记忆管理</h2>
            </CardTitle>
            <CardDescription>
              共 {activeEntries.length} 条未删除记忆{deletedEntries.length > 0 ? `（另有 ${deletedEntries.length} 条已删除，可在下方查看删除记录）` : ""}；可按 scope / kind / source 筛选，查看结构化字段、证据原文、来源运行与版本历史。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form method="get" className="grid gap-3 rounded-[16px] border border-border/70 bg-[var(--color-surface-muted)]/40 p-3.5 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor="filter-scope" className="text-xs font-medium text-muted-foreground">
                  scope
                </label>
                <select id="filter-scope" name="scope" defaultValue={scope ?? ""} className={selectClassName}>
                  <option value="">全部</option>
                  {MEMORY_SCOPES.map((value) => (
                    <option key={value} value={value}>
                      {memoryScopeLabel(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor="filter-kind" className="text-xs font-medium text-muted-foreground">
                  kind
                </label>
                <select id="filter-kind" name="kind" defaultValue={kind ?? ""} className={selectClassName}>
                  <option value="">全部</option>
                  {MEMORY_KINDS.map((value) => (
                    <option key={value} value={value}>
                      {formatMemoryKindLabel(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor="filter-source" className="text-xs font-medium text-muted-foreground">
                  source
                </label>
                <select id="filter-source" name="source" defaultValue={source ?? ""} className={selectClassName}>
                  <option value="">全部</option>
                  {MEMORY_SOURCES.map((value) => (
                    <option key={value} value={value}>
                      {formatMemorySourceLabel(value)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <Button type="submit" size="sm">
                  筛选
                </Button>
                <Link href="/settings/memory" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  重置
                </Link>
              </div>
            </form>

            {activeEntries.length === 0 ? (
              <Alert>
                <AlertDescription>暂无符合条件的记忆条目。</AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col gap-4" aria-label="记忆条目列表">
                {activeEntries.map((entry) => {
                  const expired =
                    entry.expiresAt !== null && entry.expiresAt.getTime() <= now.getTime();
                  const versions = versionsByEntry.get(entry.id) ?? [];
                  const projectTitle = entry.projectId
                    ? projectTitleById.get(entry.projectId)
                    : undefined;
                  const editKey = `manual:${randomUUID()}`;
                  const deleteKey = `manual:${randomUUID()}`;
                  return (
                    <li
                      key={entry.id}
                      data-testid="memory-entry"
                      className="rounded-[18px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-brand-ink)]">
                          {formatMemoryKindLabel(entry.kind)}
                        </span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                          {memoryScopeLabel(entry.scope)}
                          {entry.scope === "project"
                            ? ` · ${projectTitle ?? entry.projectId ?? "未知项目"}`
                            : ""}
                        </span>
                        <span className="rounded-full border border-border/70 bg-card px-2.5 py-0.5 text-xs text-muted-foreground">
                          来源：{formatMemorySourceLabel(entry.source)}
                        </span>
                        {expired ? (
                          <span className="rounded-full bg-[var(--color-danger-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-danger)]">
                            已过期
                          </span>
                        ) : null}
                        <span className="ml-auto text-xs text-muted-foreground">
                          revision {entry.revision} · 更新于 {formatDateTime(entry.updatedAt)}
                        </span>
                      </div>

                      <p className="mt-3 break-words text-[15px] leading-6 whitespace-pre-wrap">{entry.content}</p>

                      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <dt className="text-muted-foreground">置信度</dt>
                          <dd>{entry.confidence.toFixed(2)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">重要度</dt>
                          <dd>{entry.importance}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">有效期</dt>
                          <dd>
                            {entry.expiresAt
                              ? `${formatDateTime(entry.expiresAt)}${expired ? "（已过期）" : ""}`
                              : "无"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">来源引用</dt>
                          <dd className="break-all">
                            {entry.sourceRef}
                            {entry.source === "auto_extracted"
                              ? `（来源运行：${entry.sourceRef}）`
                              : ""}
                          </dd>
                        </div>
                      </dl>

                      {structuredEntries(entry.structured).length > 0 ? (
                        <div className="mt-3 rounded-[12px] border border-border/60 bg-card/80 p-3 text-xs">
                          <p className="font-medium text-muted-foreground">结构化字段</p>
                          <dl className="mt-1.5 flex flex-col gap-1">
                            {structuredEntries(entry.structured).map(([key, value]) => (
                              <div key={key} className="break-words">
                                <dt className="inline text-muted-foreground">{key}：</dt>
                                <dd className="inline whitespace-pre-wrap">{value}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ) : null}

                      <details className="mt-3 rounded-[12px] border border-border/60 bg-card/70 p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          编辑记忆
                        </summary>
                        <div className="mt-3">
                          <MemoryEditForm
                            entry={entry}
                            idempotencyKey={editKey}
                            projectId={entry.projectId ?? undefined}
                          />
                        </div>
                      </details>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <form action={forgetMemoryEntryAction}>
                          <input type="hidden" name="memoryId" value={entry.id} />
                          <input type="hidden" name="expectedRevision" value={entry.revision} />
                          <input type="hidden" name="idempotencyKey" value={deleteKey} />
                          <input type="hidden" name="projectId" value={entry.projectId ?? ""} />
                          <Button type="submit" variant="destructive" size="xs">
                            软删除
                          </Button>
                        </form>
                        <details className="min-w-0 flex-1 text-xs">
                          <summary className="cursor-pointer text-muted-foreground">
                            版本历史（{versions.length}）
                          </summary>
                          <ul className="mt-2 flex flex-col gap-1.5" aria-label="版本历史">
                            {versions.map((version) => (
                              <li
                                key={version.id}
                                className="rounded-[10px] border border-border/60 bg-card/80 px-2.5 py-1.5"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">
                                    v{version.revision} · {memoryVersionActionLabel(version.action)}
                                  </span>
                                  <span className="text-muted-foreground">
                                    {formatDateTime(version.createdAt)}
                                  </span>
                                  <span className="text-muted-foreground">
                                    变更者：{version.changedBy}
                                  </span>
                                </div>
                                <p className="mt-1 break-words text-muted-foreground">
                                  {version.snapshot.content}
                                  {version.action === "delete" && version.snapshot.deletedAt
                                    ? `（删除于 ${formatDateTime(new Date(version.snapshot.deletedAt))}）`
                                    : ""}
                                </p>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {deletedEntries.length > 0 ? (
              <details className="rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-3.5">
                <summary className="cursor-pointer text-sm font-medium">
                  已删除记忆（{deletedEntries.length}）
                </summary>
                <ul className="mt-3 flex flex-col gap-2.5" aria-label="已删除记忆列表">
                  {deletedEntries.map((entry) => {
                    const versions = versionsByEntry.get(entry.id) ?? [];
                    return (
                      <li
                        key={entry.id}
                        data-testid="deleted-memory-entry"
                        className="rounded-[12px] border border-border/60 bg-card/80 p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="rounded-full bg-[var(--color-danger-soft)] px-2.5 py-0.5 font-medium text-[var(--color-danger)]">
                            已删除
                          </span>
                          <span>{formatMemoryKindLabel(entry.kind)}</span>
                          <span>来源：{formatMemorySourceLabel(entry.source)}</span>
                          <span>
                            revision {entry.revision} · 删除于{" "}
                            {formatDateTime(entry.deletedAt ?? entry.updatedAt)}
                          </span>
                        </div>
                        <p className="mt-2 break-words whitespace-pre-wrap">{entry.content}</p>
                        <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground" aria-label="删除版本历史">
                          {versions.map((version) => (
                            <li key={version.id}>
                              v{version.revision} · {memoryVersionActionLabel(version.action)} ·{" "}
                              {formatDateTime(version.createdAt)} · 变更者：{version.changedBy}
                              {version.action === "delete" && version.snapshot.deletedAt
                                ? `（删除于 ${formatDateTime(new Date(version.snapshot.deletedAt))}）`
                                : ""}
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ) : null}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
