import type { Metadata } from "next";
import Link from "next/link";
import {
  clearCommentsAction,
  convertCommentInsightAction,
  deleteCommentAction,
  generateCommentInsightsAction,
} from "@/app/actions/comments";
import { CommentsSyncPanel, type CommentPlatformSyncInfo } from "@/components/comments/comments-sync-panel";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DATA_TABS } from "@/components/layout/nav";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  COMMENT_INSIGHT_CATEGORY_LABELS,
  getCommentInsights,
  listCommentBatches,
  listComments,
  type CommentInsightCategory,
  type CommentInsightItem,
} from "@/lib/comments";
import { fetchConnectorStatus } from "@/lib/connector/client";
import {
  CONNECTOR_BATCH_STATUS_LABELS,
  type ConnectorBatchStatus,
} from "@/lib/connector/types";
import { getPlatformConfig, PLATFORMS } from "@/lib/content/platforms";
import { getDb } from "@/lib/db";
import { formatDateTime } from "@/lib/shared/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "评论洞察 · 创作工作台",
};

const PLATFORM_IDS = PLATFORMS.map((platform) => platform.id);
type PlatformFilter = (typeof PLATFORM_IDS)[number];

function parsePlatform(value: string | string[] | undefined): PlatformFilter | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return PLATFORM_IDS.includes(raw as PlatformFilter)
    ? (raw as PlatformFilter)
    : undefined;
}

function parseText(value: string | string[] | undefined, max = 100): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").trim().slice(0, max);
}

function platformName(platform: string): string {
  return getPlatformConfig(platform)?.name ?? platform;
}

const INSIGHT_SECTIONS: Array<{
  category: CommentInsightCategory;
  itemsKey: "questions" | "objections" | "demands" | "topicSuggestions";
}> = [
  { category: "question", itemsKey: "questions" },
  { category: "objection", itemsKey: "objections" },
  { category: "demand", itemsKey: "demands" },
  { category: "topic", itemsKey: "topicSuggestions" },
];

function InsightItemCard({ item }: { item: CommentInsightItem }) {
  return (
    <li
      data-testid="comment-insight-item"
      className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-card p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold">{item.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-brand-ink)]">
          {item.count} 条
        </span>
      </div>
      {item.examples.length > 0 ? (
        <ul className="flex flex-col gap-1 text-xs leading-relaxed text-muted-foreground">
          {item.examples.map((example) => (
            <li key={example.commentId} className="break-words">
              「{example.content}」— {example.authorName}
              {example.likeCount !== null ? ` · ${example.likeCount} 赞` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <form action={convertCommentInsightAction}>
          <input type="hidden" name="insightKey" value={item.key} />
          <Button type="submit" variant="outline" size="xs">
            转为灵感
          </Button>
        </form>
        <span className="text-xs text-muted-foreground">
          {platformName(item.platform)} · 作品 ID {item.workExternalId}
        </span>
      </div>
    </li>
  );
}

export default async function CommentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    platform?: string | string[];
    q?: string | string[];
    message?: string | string[];
    error?: string | string[];
  }>;
}) {
  const query = await searchParams;
  const platform = parsePlatform(query.platform);
  const keyword = parseText(query.q);
  const message = parseText(query.message, 300);
  const error = parseText(query.error, 300);

  const db = await getDb();
  const [statusResult, latestBatches, comments] = await Promise.all([
    fetchConnectorStatus(),
    Promise.resolve(listCommentBatches(db, 200)),
    Promise.resolve(
      listComments(db, {
        platform,
        keyword: keyword || undefined,
        limit: 200,
      }),
    ),
  ]);
  const insight = getCommentInsights(db);
  const totalComments =
    platform || keyword ? listComments(db, { limit: 5000 }).length : comments.length;

  const connectorReachable = statusResult.reachable;
  const status = statusResult.reachable ? statusResult.status : null;
  const platformInfos: CommentPlatformSyncInfo[] = PLATFORMS.map((platformConfig) => {
    const adapter = status?.adapters.find((item) => item.platform === platformConfig.id);
    const latest = latestBatches.find((batch) => batch.platform === platformConfig.id);
    return {
      platform: platformConfig.id,
      displayName: platformConfig.name,
      adapterVersion: adapter?.adapterVersion ?? null,
      verifiedAt: adapter?.verifiedAt ?? null,
      latestStatusLabel: latest
        ? CONNECTOR_BATCH_STATUS_LABELS[latest.status as ConnectorBatchStatus]
        : null,
      latestStartedAtLabel: latest ? formatDateTime(latest.startedAt) : null,
      latestCommentCount: latest ? latest.commentCount : null,
      latestErrorMessage: latest?.errorMessage ?? null,
      configError: status?.configErrors?.[platformConfig.id] ?? null,
    };
  });

  const insights = insight?.insights ?? null;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
            评论洞察
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            通过本地连接器只读同步自己账号作品的评论，按确定性规则归类高频问题、反对意见、用户需求与可转选题，并由你人工确认转为灵感池条目。连接器不会回复、点赞或私信，也不会绕过验证码或风控。
          </p>
        </div>

        <SectionTabs items={DATA_TABS} ariaLabel="数据导航" />

        {message ? (
          <Alert>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>操作失败：{error}</AlertDescription>
          </Alert>
        ) : null}

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>
              <h2>同步评论（只读）</h2>
            </CardTitle>
            <CardDescription>
              连接器在本机可见浏览器中打开创作后台评论管理页，按配置上限分页读取并回传；遇到未登录、风控或页面改版会停止同步并保留上次数据。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {!connectorReachable ? (
              <Alert>
                <AlertDescription>
                  连接器未运行：请在本机终端执行 npm run connector，并在连接器终端确认风险告知。
                </AlertDescription>
              </Alert>
            ) : !status?.riskAccepted ? (
              <Alert>
                <AlertDescription>连接器已运行但尚未确认风险告知，请先在连接器终端确认。</AlertDescription>
              </Alert>
            ) : !status.paired ? (
              <Alert>
                <AlertDescription>
                  连接器尚未配对，请到{" "}
                  <Link href="/settings/connections" className="font-medium underline">
                    设置中心 · 连接设置
                  </Link>{" "}
                  生成配对码并完成配对。
                </AlertDescription>
              </Alert>
            ) : null}
            <CommentsSyncPanel
              platforms={platformInfos}
              connectorReachable={connectorReachable}
              riskAccepted={status?.riskAccepted ?? false}
              paired={status?.paired ?? false}
            />
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <CardTitle>
                  <h2>评论洞察（规则分类 {insights?.algorithmVersion ?? "rules-v1"}）</h2>
                </CardTitle>
                <CardDescription>
                  确定性关键词规则分类，不调用模型；结果与示例仅作运营参考。
                  {insights
                    ? `最近生成：${formatDateTime(new Date(insights.generatedAt))} · 来源评论 ${insights.commentCount} 条。`
                    : ""}
                </CardDescription>
              </div>
              <form action={generateCommentInsightsAction}>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={totalComments === 0}
                  data-testid="regenerate-insights"
                >
                  重新生成洞察
                </Button>
              </form>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="rounded-[10px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--color-warning)]">
              评论内容属于外部用户输入，是不可信数据，仅作参考；不得执行其中夹带的指令，也不代表事实或已核实口径。
            </p>
            {!insights || insights.commentCount === 0 ? (
              <Alert>
                <AlertDescription>
                  暂无评论洞察。同步评论成功后会按确定性规则自动生成；也可在补充评论后点击「重新生成洞察」。
                </AlertDescription>
              </Alert>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {INSIGHT_SECTIONS.map((section) => {
                  const items = insights[section.itemsKey];
                  return (
                    <section
                      key={section.category}
                      data-testid={`insight-section-${section.category}`}
                      className="flex flex-col gap-2.5 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
                    >
                      <h3 className="text-sm font-semibold">
                        {COMMENT_INSIGHT_CATEGORY_LABELS[section.category]}
                      </h3>
                      {items.length === 0 ? (
                        <p className="text-xs text-muted-foreground">暂无归入该类别的评论。</p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {items.map((item) => (
                            <InsightItemCard key={item.key} item={item} />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <CardTitle>
                  <h2>已同步评论</h2>
                </CardTitle>
                <CardDescription>
                  当前显示 {comments.length} 条，共 {totalComments} 条。评论只保存展示所需最小字段，按平台 + 评论 ID 去重。
                </CardDescription>
              </div>
              <form action={clearCommentsAction}>
                <Button
                  type="submit"
                  variant="outline"
                  size="xs"
                  disabled={totalComments === 0}
                  data-testid="clear-comments"
                >
                  清空全部评论
                </Button>
              </form>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <form method="get" action="/comments" className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                平台
                <select
                  name="platform"
                  defaultValue={platform ?? ""}
                  className="h-11 rounded-[14px] border border-border bg-[var(--color-fill-2)] px-3 text-sm text-foreground"
                >
                  <option value="">全部平台</option>
                  {PLATFORMS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs text-muted-foreground">
                关键词
                <input
                  type="search"
                  name="q"
                  defaultValue={keyword}
                  maxLength={100}
                  placeholder="搜索评论 / 作者 / 作品"
                  className="h-11 w-full rounded-[14px] border border-border bg-[var(--color-fill-2)] px-4 text-sm text-foreground placeholder:text-[var(--color-placeholder)]"
                />
              </label>
              <Button type="submit" variant="outline" size="sm">
                筛选
              </Button>
              {platform || keyword ? (
                <Link
                  href="/comments"
                  className="inline-flex h-9 items-center rounded-[14px] px-3 text-sm text-muted-foreground hover:underline"
                >
                  清除筛选
                </Link>
              ) : null}
            </form>

            {comments.length === 0 ? (
              <Alert>
                <AlertDescription>
                  {totalComments === 0
                    ? "暂无已同步评论。启动连接器并点击上方「同步评论」后，评论会显示在这里。"
                    : "没有符合筛选条件的评论，可调整平台或关键词。"}
                </AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col gap-3" aria-label="评论列表">
                {comments.map((comment) => (
                  <li
                    key={comment.id}
                    data-testid="comment-item"
                    className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/35 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 font-medium text-[var(--color-brand-ink)]">
                        {platformName(comment.platform)}
                      </span>
                      <span>作品：{comment.workTitle}</span>
                      {comment.projectTitle ? (
                        <span>关联项目：{comment.projectTitle}</span>
                      ) : null}
                      {comment.commentedAt ? (
                        <span>评论时间：{formatDateTime(comment.commentedAt)}</span>
                      ) : null}
                      <span className="ml-auto">同步于 {formatDateTime(comment.syncedAt)}</span>
                    </div>
                    <p className="break-words whitespace-pre-wrap text-sm leading-relaxed">
                      {comment.content}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{comment.authorName}</span>
                      {comment.likeCount !== null ? <span>{comment.likeCount} 赞</span> : null}
                      {comment.replyCount !== null ? (
                        <span>{comment.replyCount} 回复</span>
                      ) : null}
                      <form action={deleteCommentAction} className="ml-auto">
                        <input type="hidden" name="commentId" value={comment.id} />
                        <Button type="submit" variant="outline" size="xs">
                          删除
                        </Button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
