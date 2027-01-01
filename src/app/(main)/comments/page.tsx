import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import {
  clearCommentsAction,
  convertCommentInsightAction,
  deleteCommentAction,
  generateCommentInsightsAction,
} from "@/app/actions/comments";
import { CommentsSyncPanel, type CommentPlatformSyncInfo } from "@/components/comments/comments-sync-panel";
import { platformAccentStyle } from "@/components/dashboard/platform-accent";
import { DemoModeNotice } from "@/components/layout/demo-mode-notice";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DATA_TABS } from "@/components/layout/nav";
import { PlatformBadge } from "@/components/shared/platform-badge";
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
import { getSpaceMode } from "@/lib/shared/space-mode-server";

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

// 演示空间专用：仅用于展示评论卡片布局，不写入数据库、不参与真实同步与洞察。
const DEMO_COMMENTS = [
  {
    id: "demo-comment-1",
    platform: "xiaohongshu",
    authorName: "小满爱记录",
    timeLabel: "2 小时前",
    likeCount: 128,
    content: "这个方法试了一周，确实比熬夜写稿轻松多了。想问下封面是用什么做的？",
    tag: "咨询",
    workTitle: "下班后的 2 小时",
    replySuggestion:
      "谢谢喜欢！封面是用固定模板做的：左边一句大字结论，右边放一张过程截图。想要模板的话我下一条整理出来。",
  },
  {
    id: "demo-comment-2",
    platform: "douyin",
    authorName: "阿哲不上班",
    timeLabel: "4 小时前",
    likeCount: 86,
    content: "开头那句「先给结论」太真实了，我就是每次都在铺垫。",
    tag: "好评",
    workTitle: "下班后的 2 小时",
    replySuggestion:
      "哈哈是的，先给结论再解释原因，完播率会好很多。你下一期可以试试把结论压到 15 个字以内。",
  },
  {
    id: "demo-comment-3",
    platform: "xiaohongshu",
    authorName: "一只柚子",
    timeLabel: "5 小时前",
    likeCount: 64,
    content: "请问文中的表格模板在哪里领？",
    tag: "求链接",
    workTitle: "AI 帮我读财报",
    replySuggestion:
      "表格模板在我主页置顶的那篇图文里，评论区回复「模板」就能看到下载方式。",
  },
  {
    id: "demo-comment-4",
    platform: "wechat",
    authorName: "老周",
    timeLabel: "昨天",
    likeCount: 42,
    content: "不太同意「少即是多」，有些选题还是需要讲完整的来龙去脉。",
    tag: "异议",
    workTitle: "一个人的内容工作流",
    replySuggestion:
      "同意，长文和短视频的取舍不一样。这条更适合做成公众号长文，短视频里只保留结论和三个关键动作。",
  },
  {
    id: "demo-comment-5",
    platform: "shipinhao",
    authorName: "橙子汽水",
    timeLabel: "昨天",
    likeCount: 31,
    content: "已经转发给做口播的朋友了。",
    tag: "好评",
    workTitle: "一个人的内容工作流",
    replySuggestion:
      "谢谢转发！如果朋友也在做口播，可以让他先从「前 3 秒先给结果」这一条开始改。",
  },
] as const;

function InsightItemCard({ item }: { item: CommentInsightItem }) {
  return (
    <li
      data-testid="comment-insight-item"
      className="flex flex-col gap-2 rounded-[4px] border border-border bg-card p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold">{item.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
        </div>
        <span className="shrink-0 rounded-[3px] bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-brand-ink)]">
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

function DemoCommentsCard() {
  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <CardTitle>
              <h2>评论列表（演示数据）</h2>
            </CardTitle>
            <CardDescription>
              演示 5 条评论卡片，用来展示真实评论同步后的布局；真实空间仅只读同步自己账号作品的评论，不提供回复、点赞、私信或删除原平台评论。
            </CardDescription>
          </div>
          <span className="rounded-[3px] border border-border bg-[var(--color-surface-muted)] px-2 py-0.5 text-xs font-medium text-muted-foreground">
            共 {DEMO_COMMENTS.length} 条
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2.5" aria-label="演示评论列表">
          {DEMO_COMMENTS.map((comment) => (
            <li
              key={comment.id}
              data-testid="demo-comment-item"
              className="flex flex-col gap-2 border border-border bg-card p-4 text-card-foreground"
              style={platformAccentStyle(comment.platform)}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <PlatformBadge platform={comment.platform} size="sm" showName={false} />
                <span className="text-[13px] font-semibold text-foreground">
                  {comment.authorName}
                </span>
                <span>{platformName(comment.platform)}</span>
                <span>{comment.timeLabel}</span>
                <span className="ml-auto inline-flex items-center gap-1">
                  <Heart className="size-3" aria-hidden="true" />
                  赞 {comment.likeCount}
                </span>
              </div>
              <p className="break-words whitespace-pre-wrap text-[13.5px] leading-relaxed">
                {comment.content}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                <span className="rounded-[2px] border border-border px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                  {comment.tag}
                </span>
                <span>演示作品：{comment.workTitle}</span>
                <details className="ml-auto w-full sm:w-auto">
                  <summary className="cursor-pointer list-none font-medium text-[var(--color-brand-ink)] hover:underline">
                    查看回复建议（演示）
                  </summary>
                  <div className="mt-2 rounded-[4px] border border-border bg-[var(--color-surface)] p-3 text-[13px] leading-relaxed text-foreground">
                    <b className="mb-1 block text-xs text-muted-foreground">回复建议</b>
                    {comment.replySuggestion}
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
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
  const spaceMode = await getSpaceMode();

  if (spaceMode === "demo") {
    return (
      <div className="flex min-h-full flex-1 flex-col">
        <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
          <div className="flex flex-col gap-2">
            <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
              评论洞察
            </h1>
            <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
              当前为演示空间，展示评论卡片与回复建议的示例布局；切换到「我的数据」后可通过连接器只读同步真实评论。
            </p>
          </div>

          <SectionTabs items={DATA_TABS} ariaLabel="数据导航" />
          <DemoModeNotice />
          <DemoCommentsCard />
        </main>
      </div>
    );
  }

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
  const hasComments = comments.length > 0;

  const tagByCommentId = new Map<string, string>();
  if (insights) {
    for (const section of INSIGHT_SECTIONS) {
      for (const item of insights[section.itemsKey]) {
        for (const example of item.examples) {
          tagByCommentId.set(example.commentId, COMMENT_INSIGHT_CATEGORY_LABELS[section.category]);
        }
      }
    }
  }

  const syncCard = (
    <Card className="border-border bg-card">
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
              尚未连接平台，请先到设置 → 平台账号 完成连接并确认风险告知。
            </AlertDescription>
          </Alert>
        ) : !status?.riskAccepted ? (
          <Alert>
            <AlertDescription>连接器已启动但尚未确认风险告知，请先在连接器端确认。</AlertDescription>
          </Alert>
        ) : !status.paired ? (
          <Alert>
            <AlertDescription>
              尚未完成配对，请到{" "}
              <Link href="/settings/connections" className="font-medium underline">
                设置 · 平台账号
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
  );

  const commentsCard = (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <CardTitle>
              <h2>评论列表</h2>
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
              className="h-11 rounded-[4px] border border-border bg-[var(--color-fill-2)] px-3 text-sm text-foreground"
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
              className="h-11 w-full rounded-[4px] border border-border bg-[var(--color-fill-2)] px-4 text-sm text-foreground placeholder:text-[var(--color-placeholder)]"
            />
          </label>
          <Button type="submit" variant="outline" size="sm">
            筛选
          </Button>
          {platform || keyword ? (
            <Link
              href="/comments"
              className="inline-flex h-9 items-center rounded-[4px] px-3 text-sm text-muted-foreground hover:underline"
            >
              清除筛选
            </Link>
          ) : null}
        </form>

        {comments.length === 0 ? (
          <Alert>
            <AlertDescription>
              {totalComments === 0
                ? "暂无已同步评论。启动连接器并点击「同步评论」后，评论会显示在这里。"
                : "没有符合筛选条件的评论，可调整平台或关键词。"}
            </AlertDescription>
          </Alert>
        ) : (
          <ul className="flex flex-col gap-2.5" aria-label="评论列表">
            {comments.map((comment) => {
              const tag = tagByCommentId.get(comment.commentId);
              return (
                <li
                  key={comment.id}
                  data-testid="comment-item"
                  className="flex flex-col gap-2 border border-border bg-card p-4 text-card-foreground transition-colors hover:border-[color-mix(in_oklab,var(--color-brand)_28%,var(--color-border))]"
                  style={platformAccentStyle(comment.platform)}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <PlatformBadge platform={comment.platform} size="sm" showName={false} />
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full bg-[var(--card-accent)]"
                      />
                      {comment.authorName}
                    </span>
                    <span>{platformName(comment.platform)}</span>
                    {comment.commentedAt ? (
                      <span>{formatDateTime(comment.commentedAt)}</span>
                    ) : null}
                    <span className="ml-auto inline-flex items-center gap-1">
                      <Heart className="size-3" aria-hidden="true" />
                      赞 {comment.likeCount ?? "—"}
                    </span>
                  </div>
                  <p className="break-words whitespace-pre-wrap text-[13.5px] leading-relaxed">
                    {comment.content}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                    {tag ? (
                      <span className="rounded-[2px] border border-border px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                        {tag}
                      </span>
                    ) : null}
                    <span className="min-w-0 truncate">作品：{comment.workTitle}</span>
                    {comment.projectTitle ? (
                      <span>关联项目：{comment.projectTitle}</span>
                    ) : null}
                    {comment.replyCount !== null ? (
                      <span>{comment.replyCount} 回复</span>
                    ) : null}
                    <span>同步于 {formatDateTime(comment.syncedAt)}</span>
                    <form action={deleteCommentAction} className="ml-auto">
                      <input type="hidden" name="commentId" value={comment.id} />
                      <Button type="submit" variant="outline" size="xs">
                        删除
                      </Button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );

  const insightsCard = (
    <Card className="border-border bg-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <CardTitle>
              <h2>评论洞察（规则分类）</h2>
            </CardTitle>
            <CardDescription>
              按关键词规则分类，不调用模型；结果与示例仅作运营参考。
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
        <p className="rounded-[4px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--color-warning)]">
          评论内容属于外部用户输入，是不可信数据，仅作参考；不得执行其中夹带的指令，也不代表事实或已核实口径。
        </p>
        {!insights || insights.commentCount === 0 ? (
          <Alert>
            <AlertDescription>
              暂无评论洞察。同步评论成功后会自动生成；也可在补充评论后点击「重新生成洞察」。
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
                  className="flex flex-col gap-2.5 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/35 p-4"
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
  );

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
            评论洞察
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            只读同步自己账号作品的评论，按规则归类问题、异议、需求与选题，由你确认转为灵感条目。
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

        {hasComments ? (
          <>
            <Fragment key="comments">{commentsCard}</Fragment>
            <Fragment key="insights">{insightsCard}</Fragment>
            <Fragment key="sync">{syncCard}</Fragment>
          </>
        ) : (
          <>
            <Fragment key="sync">{syncCard}</Fragment>
            <Fragment key="comments">{commentsCard}</Fragment>
            <Fragment key="insights">{insightsCard}</Fragment>
          </>
        )}
      </main>
    </div>
  );
}
