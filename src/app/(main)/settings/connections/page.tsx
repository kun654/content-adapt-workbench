import type { Metadata } from "next";
import { SectionTabs } from "@/components/layout/section-tabs";
import { SETTINGS_TABS } from "@/components/layout/nav";

import { PairingCodePanel } from "@/components/connector/pairing-code-panel";
import { PlatformCard } from "@/components/connector/platform-card";
import { TokenList } from "@/components/connector/token-list";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { fetchConnectorStatus } from "@/lib/connector/client";
import {
  getSyncOverview,
  listSyncBatches,
  listTrafficRecords,
} from "@/lib/connector/ingest";
import { listConnectorTokens } from "@/lib/connector/pairing";
import {
  CONNECTOR_BATCH_STATUS_LABELS,
  CONNECTOR_BATCH_TRIGGER_LABELS,
  CONNECTOR_ERROR_KIND_LABELS,
  deriveConnectionState,
  TRAFFIC_SOURCE_LABELS,
  type ConnectorErrorKind,
} from "@/lib/connector/types";
import { getPlatformConfig, PLATFORMS } from "@/lib/content/platforms";
import { formatDateKeyLabel, formatDateTime } from "@/lib/shared/format";

export const metadata: Metadata = {
  title: "连接设置 · 创作工作台",
};

function platformName(platform: string): string {
  return getPlatformConfig(platform)?.name ?? platform;
}

export default async function ConnectionsSettingsPage() {
  const [statusResult, tokens, batches, overview, trafficRecords] = await Promise.all([
    fetchConnectorStatus(),
    listConnectorTokens(),
    listSyncBatches(20),
    getSyncOverview(),
    listTrafficRecords(20),
  ]);

  const connectorReachable = statusResult.reachable;
  const status = statusResult.reachable ? statusResult.status : null;
  const riskAccepted = status?.riskAccepted ?? false;
  const connectorTokenRevoked =
    Boolean(status?.paired && status.tokenId) &&
    !tokens.some((token) => token.id === status?.tokenId && token.revokedAt === null);
  const paired = Boolean(status?.paired) && !connectorTokenRevoked;

  const tokenViews = tokens.map((token) => ({
    id: token.id,
    fingerprint: token.fingerprint,
    createdAtLabel: formatDateTime(token.createdAt),
    lastUsedAtLabel: token.lastUsedAt ? formatDateTime(token.lastUsedAt) : null,
    revoked: token.revokedAt !== null,
    revokedAtLabel: token.revokedAt ? formatDateTime(token.revokedAt) : null,
  }));

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <main className="motion-rise-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] sm:text-[34px] sm:leading-[41px]">
            连接设置
          </h1>
          <p className="max-w-3xl text-[15px] leading-relaxed text-muted-foreground">
            通过本机创作浏览器连接器获取自己账号的作品与数据（只读同步）。连接器在独立的本地进程与系统浏览器
            profile 中运行，工作台不读取或导出 Cookie，也不保存平台密码。
          </p>
        </div>

        <SectionTabs items={SETTINGS_TABS} ariaLabel="设置导航" />

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>连接器状态</CardTitle>
            <CardDescription>
              连接器只监听 127.0.0.1；使用连接器时工作台需与连接器同机回环运行。
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {connectorReachable && status ? (
              <>
                <p
                  data-testid="connector-status"
                  className="inline-flex w-fit items-center rounded-full border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-success)]"
                >
                  连接器运行中
                </p>
                <dl className="flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <dt>配对：</dt>
                    <dd className="font-medium text-foreground">
                      {paired
                        ? "已配对"
                        : connectorTokenRevoked
                          ? "令牌已撤销，需重新配对"
                          : "未配对"}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt>风险告知：</dt>
                    <dd className="font-medium text-foreground">
                      {status.riskAccepted ? "已确认" : "未确认"}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt>连接器浏览器：</dt>
                    <dd className="font-medium text-foreground">
                      {status.browserOpen ? "已打开（可见窗口）" : "未打开（操作时按需启动）"}
                    </dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <dt>定时同步：</dt>
                    <dd className="font-medium text-foreground">
                      {status.scheduler.enabled ? "每日一次" : "已关闭"}
                    </dd>
                  </div>
                </dl>
                {status.scheduler.stoppedForLogin ? (
                  <p
                    role="status"
                    data-testid="scheduler-login-warning"
                    className="rounded-[10px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-[var(--color-warning)]"
                  >
                    有平台的登录态已过期，对应平台的定时同步已暂停；在平台卡片点击「打开登录」重新登录后会自动恢复，也可手动同步一次确认。
                  </p>
                ) : null}
              </>
            ) : (
              <div
                role="status"
                data-testid="connector-offline-note"
                className="flex flex-col gap-2 rounded-[14px] border border-border/70 bg-[var(--color-surface-muted)]/60 p-4 leading-relaxed"
              >
                <p className="font-medium">连接器未运行</p>
                <p className="text-muted-foreground">
                  请在本机终端（需要带图形界面的电脑，且与工作台同机回环）执行{" "}
                  <code className="rounded-[10px] bg-card px-1.5 py-0.5 font-mono text-xs">
                    npm run connector
                  </code>
                  ，按提示确认风险告知后可打开登录页与同步。
                </p>
                <p className="text-muted-foreground">
                  连接器只监听 127.0.0.1，默认 Docker bridge 网络的 Compose
                  容器无法访问宿主回环上的连接器；此时连接器不可用，请回退使用 CSV 导入/复制引导。
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>配对连接器</CardTitle>
            <CardDescription>
              生成一次性短时配对码，让本机连接器凭码换取访问令牌。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PairingCodePanel />
          </CardContent>
        </Card>

        <section aria-label="平台连接状态" className="flex flex-col gap-3">
          <h2 className="text-xl font-bold tracking-tight">平台连接状态</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {PLATFORMS.map((platform) => {
              const adapter = status?.adapters.find(
                (item) => item.platform === platform.id,
              );
              const latest = overview.latestByPlatform[platform.id] ?? null;
              const state = deriveConnectionState({
                connectorReachable,
                riskAccepted,
                paired,
                latestBatchStatus: latest?.status ?? null,
              });
              const lastSuccess = overview.lastSuccessAtByPlatform[platform.id] ?? null;
              const latestFailure =
                latest && (latest.status === "failed" || latest.status === "login_required")
                  ? {
                      errorKindLabel: latest.errorKind
                        ? CONNECTOR_ERROR_KIND_LABELS[latest.errorKind]
                        : "未知错误",
                      errorMessage: latest.errorMessage ?? "未提供错误信息",
                      startedAtLabel: formatDateTime(latest.startedAt),
                    }
                  : null;
              return (
                <PlatformCard
                  key={platform.id}
                  platform={platform.id}
                  displayName={platform.name}
                  state={state}
                  connectorReachable={connectorReachable}
                  riskAccepted={riskAccepted}
                  paired={paired}
                  adapterVersion={adapter?.adapterVersion ?? null}
                  verifiedAt={adapter?.verifiedAt ?? null}
                  configError={status?.configErrors?.[platform.id] ?? null}
                  lastSuccessAtLabel={lastSuccess ? formatDateTime(lastSuccess) : null}
                  latestFailure={latestFailure}
                />
              );
            })}
          </div>
        </section>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>访问令牌</CardTitle>
            <CardDescription>
              工作台只保存令牌哈希；这里展示令牌指纹、最后使用时间与撤销状态。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TokenList tokens={tokenViews} />
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>最近同步批次</CardTitle>
            <CardDescription>
              失败批次会记录错误类型与中文原因；失败时不会写入空数据或覆盖上次成功同步的数据。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {batches.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无同步批次。</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {batches.map((batch) => (
                  <li
                    key={batch.id}
                    data-testid={`sync-batch-${batch.id}`}
                    className="flex flex-col gap-1.5 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium">{platformName(batch.platform)}</span>
                      <span
                        className={
                          batch.status === "succeeded"
                            ? "rounded-full bg-[var(--color-success-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-success)]"
                            : batch.status === "failed" || batch.status === "login_required"
                              ? "rounded-full bg-[var(--color-danger-soft)] px-2 py-0.5 text-xs font-medium text-destructive"
                              : "rounded-full bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground"
                        }
                      >
                        {CONNECTOR_BATCH_STATUS_LABELS[batch.status]}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {CONNECTOR_BATCH_TRIGGER_LABELS[batch.trigger]} · 适配器 v
                        {batch.adapterVersion} · {batch.recordCount} 条记录 ·{" "}
                        {formatDateTime(batch.startedAt)}
                      </span>
                    </div>
                    {batch.status !== "succeeded" ? (
                      <p className="text-xs leading-relaxed text-destructive">
                        {batch.errorKind
                          ? `${CONNECTOR_ERROR_KIND_LABELS[batch.errorKind as ConnectorErrorKind]}：`
                          : ""}
                        {batch.errorMessage ?? "未提供错误信息"}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/70 bg-card/95">
          <CardHeader>
            <CardTitle>最近流量记录</CardTitle>
            <CardDescription>
              连接器同步写入的作品数据；匹配不到内容项目时仍保留平台、标题与链接。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {trafficRecords.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                暂无流量记录。连接器同步成功后，这里会出现作品数据。
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {trafficRecords.map((record) => (
                  <li
                    key={record.id}
                    data-testid={`traffic-record-${record.id}`}
                    className="flex flex-col gap-1.5 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/50 p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="min-w-0 font-medium break-words">{record.title}</p>
                      <span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground">
                        {platformName(record.platform)} · {formatDateKeyLabel(record.statDate)}
                      </span>
                    </div>
                    <p className="break-words text-xs leading-relaxed text-muted-foreground">
                      播放/阅读 {record.views} · 点赞 {record.likes} · 评论 {record.comments} ·
                      分享 {record.shares} · 收藏 {record.favorites ?? "—"} · 粉丝变化{" "}
                      {record.followerDelta === null
                        ? "—"
                        : record.followerDelta >= 0
                          ? `+${record.followerDelta}`
                          : record.followerDelta}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        项目：{record.projectTitle ?? "未匹配内容项目"}
                      </span>
                      <span>来源：{TRAFFIC_SOURCE_LABELS[record.source]}</span>
                      <span>同步时间：{formatDateTime(record.syncedAt)}</span>
                      {record.link ? (
                        <a
                          href={record.link}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="font-medium text-[var(--color-brand-ink)] underline-offset-2 hover:underline"
                        >
                          作品链接
                        </a>
                      ) : (
                        <span>无作品链接</span>
                      )}
                    </p>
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
