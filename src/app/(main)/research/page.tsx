import type { Metadata } from "next";
import Link from "next/link";
import { deleteTrackAction } from "@/app/actions/research";
import { HotTabs } from "@/components/hot/hot-tabs";
import { ResearchFavorites } from "@/components/hot/research-favorites";
import { ResearchDiscoveryPanel } from "@/components/research/discovery-panel";
import { InspirationItemCard } from "@/components/research/inspiration-item-card";
import {
  ManualInspirationForm,
  ParsePublicWorkForm,
} from "@/components/research/inspiration-forms";
import { TrackCreateForm } from "@/components/research/track-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getPlatformConfig } from "@/lib/content/platforms";
import { getDb } from "@/lib/db";
import { getSpaceMode } from "@/lib/shared/space-mode-server";
import {
  getResearchSearchStatus,
  INSPIRATION_STATUS_LABELS,
  INSPIRATION_STATUSES,
  listInspirationItems,
  listTracks,
  type InspirationStatus,
} from "@/lib/research";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "选题研究 · 创作工作台",
};

function parseStatus(value: string | string[] | undefined): InspirationStatus | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return INSPIRATION_STATUSES.includes(raw as InspirationStatus)
    ? (raw as InspirationStatus)
    : undefined;
}

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[]; error?: string | string[] }>;
}) {
  const query = await searchParams;
  const status = parseStatus(query.status);
  const errorRaw = Array.isArray(query.error) ? query.error[0] : query.error;
  const spaceMode = await getSpaceMode();
  const showDemo = spaceMode === "demo";
  const db = await getDb();
  const tracks = listTracks(db);
  const items = listInspirationItems(db, status ? { status } : {});
  const providerStatus = getResearchSearchStatus(process.env);
  const trackNameById = new Map(tracks.map((track) => [track.id, track.name] as const));

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-5 px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
            选题研究
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            配置创作赛道，用公开搜索发现同赛道话题与作品线索，解析用户提供的公开作品链接，并把值得参考的内容沉淀到灵感池，再转为内容项目。
          </p>
        </div>

        <HotTabs showFavoritesCount={showDemo} />

        {errorRaw ? (
          <Alert variant="destructive">
            <AlertDescription>操作失败：{errorRaw}</AlertDescription>
          </Alert>
        ) : null}

        {showDemo ? <ResearchFavorites /> : null}

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle>
              <h2>公开搜索 Provider</h2>
            </CardTitle>
            <CardDescription>
              当前：{providerStatus.label}（{providerStatus.configured ? "可用" : "未启用"}）
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Alert variant={providerStatus.configured ? "default" : "destructive"}>
              <AlertDescription>{providerStatus.message}</AlertDescription>
            </Alert>
            <p className="text-xs leading-relaxed text-muted-foreground">
              联网搜索只返回公开网页线索，不抓取平台原生热榜、互动量或评论数据；搜索结果与解析内容均属于不可信外部参考，可能需要人工核实。
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle>
              <h2>发现同赛道线索</h2>
            </CardTitle>
            <CardDescription>
              自由关键词搜索，或按赛道关键词与目标平台组合查询；收藏后的线索进入灵感池。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ResearchDiscoveryPanel
              tracks={tracks.map((track) => ({ id: track.id, name: track.name }))}
              configured={providerStatus.configured}
              provider={providerStatus.provider}
            />
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle>
                <h2>解析公开作品链接</h2>
              </CardTitle>
              <CardDescription>
                仅提取公开 HTML 的标题、摘要、作者、发布时间、封面与标签，不绕过登录或反爬。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ParsePublicWorkForm
                tracks={tracks.map((track) => ({ id: track.id, name: track.name }))}
              />
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle>
                <h2>手动添加灵感</h2>
              </CardTitle>
              <CardDescription>记录选题、参考作品或灵感想法。</CardDescription>
            </CardHeader>
            <CardContent>
              <ManualInspirationForm
                tracks={tracks.map((track) => ({ id: track.id, name: track.name }))}
              />
            </CardContent>
          </Card>
        </div>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle>
              <h2>创作赛道</h2>
            </CardTitle>
            <CardDescription>
              赛道包含名称、关键词与目标平台，用于生成同赛道发现查询。删除赛道不会删除灵感条目，只会解除关联。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <TrackCreateForm />
            {tracks.length === 0 ? (
              <Alert>
                <AlertDescription>暂无赛道。创建一个赛道后即可按赛道发现同赛道线索。</AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col gap-3" aria-label="赛道列表">
                {tracks.map((track) => (
                  <li
                    key={track.id}
                    data-testid="research-track-item"
                    className="flex flex-wrap items-start justify-between gap-3 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/35 p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{track.name}</p>
                      {track.description ? (
                        <p className="mt-1 text-sm text-muted-foreground">{track.description}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {track.keywords.map((keyword) => (
                          <span
                            key={keyword}
                            className="rounded-[3px] border border-border bg-card px-2 py-0.5 text-xs"
                          >
                            {keyword}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        目标平台：
                        {track.platforms
                          .map((platform) => getPlatformConfig(platform)?.name ?? platform)
                          .join("、")}
                      </p>
                    </div>
                    <form action={deleteTrackAction}>
                      <input type="hidden" name="trackId" value={track.id} />
                      <Button type="submit" variant="outline" size="xs">
                        删除赛道
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle>
              <h2>灵感池</h2>
            </CardTitle>
            <CardDescription>
              可按状态筛选、精选、归档或删除；转为内容项目后会创建草稿项目并保留来源参考链接。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <nav aria-label="灵感状态筛选" className="flex flex-wrap items-center gap-2">
              <Link
                href="/research"
                aria-current={status === undefined ? "page" : undefined}
                className={
                  status === undefined
                    ? "rounded-[3px] bg-[var(--color-brand-soft)] px-3 py-1 text-sm font-medium text-[var(--color-brand-ink)]"
                    : "rounded-[3px] border border-border bg-card px-3 py-1 text-sm text-muted-foreground hover:text-foreground"
                }
              >
                全部
              </Link>
              {INSPIRATION_STATUSES.map((value) => (
                <Link
                  key={value}
                  href={`/research?status=${value}`}
                  aria-current={status === value ? "page" : undefined}
                  className={
                    status === value
                      ? "rounded-[3px] bg-[var(--color-brand-soft)] px-3 py-1 text-sm font-medium text-[var(--color-brand-ink)]"
                      : "rounded-[3px] border border-border bg-card px-3 py-1 text-sm text-muted-foreground hover:text-foreground"
                  }
                >
                  {INSPIRATION_STATUS_LABELS[value]}
                </Link>
              ))}
            </nav>

            {items.length === 0 ? (
              <Alert>
                <AlertDescription>
                  {status ? "该状态下暂无灵感条目。" : "灵感池为空，可搜索线索、解析公开链接或手动添加。"}
                </AlertDescription>
              </Alert>
            ) : (
              <ul className="flex flex-col gap-3" aria-label="灵感池列表">
                {items.map((item) => (
                  <InspirationItemCard
                    key={item.id}
                    item={item}
                    trackName={item.trackId ? trackNameById.get(item.trackId) : undefined}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
