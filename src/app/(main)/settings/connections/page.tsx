import type { Metadata } from "next";
import { PairingCodePanel } from "@/components/connector/pairing-code-panel";
import { PlatformCard } from "@/components/connector/platform-card";
import { TokenList } from "@/components/connector/token-list";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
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
  title: "平台连接 · 创作工作台",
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
  const disabledPlatforms = status?.disabledPlatforms ?? [];

  const tokenViews = tokens.map((token) => ({
    id: token.id,
    fingerprint: token.fingerprint,
    createdAtLabel: formatDateTime(token.createdAt),
    lastUsedAtLabel: token.lastUsedAt ? formatDateTime(token.lastUsedAt) : null,
    revoked: token.revokedAt !== null,
    revokedAtLabel: token.revokedAt ? formatDateTime(token.revokedAt) : null,
  }));

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="平台"
        description="检查 4 个平台的登录与连接状态，打开本机连接器浏览器登录，或禁用暂时不想使用的平台。连接器只读同步自己的作品与数据，不读取或导出 Cookie，也不保存平台密码。"
      />

      <SettingsSection
        title="连接器状态"
        description="连接器只监听 127.0.0.1；使用连接器时工作台需与连接器同机回环运行。"
      >
        <div className="flex flex-col gap-3 text-sm">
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
                {disabledPlatforms.length > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <dt>已禁用平台：</dt>
                    <dd className="font-medium text-foreground">
                      {disabledPlatforms.map(platformName).join("、")}
                    </dd>
                  </div>
                ) : null}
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
        </div>
      </SettingsSection>

      <SettingsSection
        title="平台登录状态"
        description="逐平台检查连接状态，打开官方创作后台登录或禁用/启用该平台；禁用状态保存在本机连接器状态文件，刷新与重启后保持。"
      >
        <div className="grid gap-x-8 gap-y-0 md:grid-cols-2">
          {PLATFORMS.map((platform) => {
            const adapter = status?.adapters.find((item) => item.platform === platform.id);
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
                disabled={disabledPlatforms.includes(platform.id)}
                lastSuccessAtLabel={lastSuccess ? formatDateTime(lastSuccess) : null}
                latestFailure={latestFailure}
              />
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection
        title="配对连接器"
        description="生成一次性短时配对码，让本机连接器凭码换取访问令牌。"
      >
        <PairingCodePanel />
      </SettingsSection>

      <SettingsSection
        title="访问令牌"
        description="工作台只保存令牌哈希；这里展示令牌指纹、最后使用时间与撤销状态。"
      >
        <TokenList tokens={tokenViews} />
      </SettingsSection>

      <SettingsSection
        title="最近同步批次"
        description="失败批次会记录错误类型与中文原因；失败时不会写入空数据或覆盖上次成功同步的数据。"
      >
        {batches.length === 0 ? (
          <p className="text-sm text-muted-foreground">暂无同步批次。</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border/50">
            {batches.map((batch) => (
              <li
                key={batch.id}
                data-testid={`sync-batch-${batch.id}`}
                className="flex flex-col gap-1.5 py-3 text-sm first:pt-0 last:pb-0"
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
      </SettingsSection>

      <SettingsSection
        title="最近流量记录"
        description="连接器同步写入的作品数据；匹配不到内容项目时仍保留平台、标题与链接。"
      >
        {trafficRecords.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            暂无流量记录。连接器同步成功后，这里会出现作品数据。
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border/50">
            {trafficRecords.map((record) => (
              <li
                key={record.id}
                data-testid={`traffic-record-${record.id}`}
                className="flex flex-col gap-1.5 py-3 text-sm first:pt-0 last:pb-0"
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
      </SettingsSection>
    </div>
  );
}
