import type { Metadata } from "next";
import { PairingCodePanel } from "@/components/connector/pairing-code-panel";
import { PlatformTable, type PlatformTableRow } from "@/components/connector/platform-table";
import { ExtensionSettingsPanel } from "@/components/extension/extension-settings-panel";
import { TokenList } from "@/components/connector/token-list";
import { SettingsHeader, SettingsSection } from "@/components/settings/settings-section";
import { SyncSettingsPanel } from "@/components/settings/sync-settings-panel";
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
import { getDb } from "@/lib/db";
import { getWorkbenchSettings } from "@/lib/settings/workbench-settings";
import { getExtensionStatus } from "@/lib/extension/devices";
import { formatDateKeyLabel, formatDateTime } from "@/lib/shared/format";

export const metadata: Metadata = {
  title: "平台与同步 · 创作工作台",
};

function platformName(platform: string): string {
  return getPlatformConfig(platform)?.name ?? platform;
}

export default async function ConnectionsSettingsPage() {
  const [statusResult, tokens, batches, overview, trafficRecords, extensionStatus] =
    await Promise.all([
      fetchConnectorStatus(),
      listConnectorTokens(),
      listSyncBatches(20),
      getSyncOverview(),
      listTrafficRecords(20),
      getExtensionStatus(),
    ]);

  const db = await getDb();
  const workbenchSettings = getWorkbenchSettings(db);
  const latestBatch = batches[0] ?? null;
  const lastSyncLabel = latestBatch ? formatDateTime(latestBatch.startedAt) : null;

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

  const rows: PlatformTableRow[] = PLATFORMS.map((platform) => {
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
    return {
      platform: platform.id,
      displayName: platform.name,
      state,
      disabled: disabledPlatforms.includes(platform.id),
      lastSuccessAtLabel: lastSuccess ? formatDateTime(lastSuccess) : null,
      latestFailure,
      configError: status?.configErrors?.[platform.id] ?? null,
      connectorReachable,
      riskAccepted,
      paired,
    };
  });

  const extensionDevices = extensionStatus.devices.map((device) => ({
    id: device.id,
    name: device.name,
    extensionVersion: device.extensionVersion,
    createdAt: device.createdAt.toISOString(),
    lastSeenAt: device.lastSeenAt ? device.lastSeenAt.toISOString() : null,
    revokedAt: device.revokedAt ? device.revokedAt.toISOString() : null,
    online: device.online,
  }));

  return (
    <div className="motion-rise-in flex flex-col gap-6">
      <SettingsHeader
        title="平台与同步"
        description="管理已连接平台，以及数据在什么时间自动同步；只读同步，不保存密码。"
      />

      {connectorReachable && status ? (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="connector-status"
              className="inline-flex w-fit items-center rounded-[3px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-success)]"
            >
              连接器运行中
            </span>
            <span className="text-xs text-muted-foreground">
              {paired ? "已配对" : connectorTokenRevoked ? "需重新配对" : "未配对"} · 风险告知
              {riskAccepted ? "已确认" : "未确认"} · 定时同步
              {!status.scheduler.enabled
                ? "已关闭"
                : workbenchSettings.sync.mode === "manual"
                  ? "仅手动"
                  : "按同步时间设置"}
            </span>
          </div>
          {status.scheduler.stoppedForLogin ? (
            <p
              role="status"
              data-testid="scheduler-login-warning"
              className="rounded-[4px] border border-[color-mix(in_oklab,var(--color-warning)_28%,transparent)] bg-[var(--color-warning-soft)] px-3 py-2 text-[var(--color-warning)]"
            >
              有平台的登录态已过期，对应平台的定时同步已暂停；在下方点击「打开登录」重新登录后会自动恢复。
            </p>
          ) : null}
        </div>
      ) : (
        <div
          role="status"
          data-testid="connector-offline-note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-border bg-[var(--color-surface-muted)]/60 p-4 text-sm leading-relaxed"
        >
          <div className="min-w-0">
            <p className="font-medium">尚未连接平台</p>
            <p className="text-muted-foreground">
              启动本机连接器并完成配对后，即可在这里登录平台与同步数据；已保存的数据不受影响。
            </p>
          </div>
          <a
            href="/settings/developer"
            className="shrink-0 rounded-[3px] border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-[var(--color-fill-2)]"
          >
            去连接
          </a>
        </div>
      )}

      <SettingsSection
        title="浏览器扩展发布"
        description="自建零构建 MV3 扩展：用你浏览器已登录的平台会话填表并上传图片/视频；默认填好停在发布前，显式选择后才由扩展点击发布。"
      >
        <ExtensionSettingsPanel
          devices={extensionDevices}
          initialOnline={extensionStatus.online}
          activeDevices={extensionStatus.activeDevices}
        />
      </SettingsSection>

      <SettingsSection
        title="已连接平台"
        description="打开登录会在本机浏览器弹出官方创作后台；禁用后暂停该平台的登录与同步。"
      >
        {connectorReachable && (!riskAccepted || !paired) ? (
          <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
            请先确认风险告知并完成配对，再登录与同步平台。
          </p>
        ) : null}
        <PlatformTable rows={rows} />
      </SettingsSection>

      <SettingsSection
        title="同步时间"
        description="设置每天定时、固定间隔或仅手动同步；时间以 Asia/Shanghai 时区为准。"
      >
        <SyncSettingsPanel
          initial={workbenchSettings.sync}
          lastSyncLabel={lastSyncLabel}
        />
      </SettingsSection>

      <details
        data-testid="connector-advanced"
        className="group rounded-[4px] border border-border bg-card/70 p-4"
      >
        <summary className="cursor-pointer list-none text-sm font-medium outline-none [&::-webkit-details-marker]:hidden">
          高级信息：配对、访问令牌与同步记录（排查问题时查看）
        </summary>
        <div className="mt-5 flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">配对连接器</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              生成一次性短时配对码，让本机连接器凭码换取访问令牌。配对码与令牌都只保存不可逆摘要（哈希），不保存明文。
            </p>
            <PairingCodePanel />
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">访问令牌</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              这里展示令牌指纹、最后使用时间与撤销状态，可随时撤销正在使用的令牌。
            </p>
            <TokenList tokens={tokenViews} />
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">最近同步批次</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              每次同步会记录条数与结果；失败时不会写入空数据或覆盖上次成功同步的数据。
            </p>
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
                            ? "rounded-[3px] bg-[var(--color-success-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-success)]"
                            : batch.status === "failed" || batch.status === "login_required"
                              ? "rounded-[3px] bg-[var(--color-danger-soft)] px-2 py-0.5 text-xs font-medium text-destructive"
                              : "rounded-[3px] bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground"
                        }
                      >
                        {CONNECTOR_BATCH_STATUS_LABELS[batch.status]}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {CONNECTOR_BATCH_TRIGGER_LABELS[batch.trigger]} · {batch.recordCount} 条记录 ·{" "}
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
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">最近流量记录</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              同步写入的作品数据；匹配不到内容项目时仍保留平台、标题与链接。
            </p>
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
                      <span className="shrink-0 rounded-[3px] bg-card px-2 py-0.5 text-xs text-muted-foreground">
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
                      <span>项目：{record.projectTitle ?? "未匹配内容项目"}</span>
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
          </div>
        </div>
      </details>
    </div>
  );
}
