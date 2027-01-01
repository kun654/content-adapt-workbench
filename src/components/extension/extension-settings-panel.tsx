"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { revokeExtensionDeviceAction } from "@/app/actions/extension";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/shared/format";
import {
  EXTENSION_PLATFORM_CAPABILITIES,
  type ExtensionDeviceView,
  type ExtensionPlatformCapability,
} from "@/lib/extension/types";
import { PLATFORM_IDS } from "@/lib/content/platforms";

export type ExtensionDeviceJson = Omit<ExtensionDeviceView, "createdAt" | "lastSeenAt" | "revokedAt"> & {
  createdAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
};

export function ExtensionSettingsPanel({
  devices,
  initialOnline,
  activeDevices,
}: {
  devices: ExtensionDeviceJson[];
  initialOnline: boolean;
  activeDevices: number;
}) {
  const router = useRouter();
  const [online, setOnline] = useState(initialOnline);
  const [activeCount, setActiveCount] = useState(activeDevices);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/extension/jobs?projectId=", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          extension: { online: boolean; activeDevices: number };
        };
        if (!cancelled) {
          setOnline(data.extension.online);
          setActiveCount(data.extension.activeDevices);
        }
      } catch {
        // ignore
      }
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const revoke = async (id: string) => {
    setPendingKey(`revoke:${id}`);
    setNotice(null);
    try {
      const result = await revokeExtensionDeviceAction({ id });
      setNotice({ ok: result.ok !== false, message: result.message ?? "" });
      if (result.ok) {
        startTransition(() => router.refresh());
      }
    } catch {
      setNotice({ ok: false, message: "撤销扩展设备失败，请稍后重试。" });
    } finally {
      setPendingKey(null);
    }
  };

  const capabilities: ExtensionPlatformCapability[] = PLATFORM_IDS.map(
    (platform) => EXTENSION_PLATFORM_CAPABILITIES[platform],
  );

  return (
    <div className="flex flex-col gap-5" data-testid="extension-settings-panel">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          data-testid="extension-settings-status"
          className={`inline-flex w-fit items-center rounded-[3px] border px-2.5 py-1 text-xs font-medium ${
            online
              ? "border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]"
              : "border-border bg-[var(--color-surface-muted)] text-muted-foreground"
          }`}
        >
          {online ? "扩展在线" : activeCount > 0 ? "扩展离线" : "尚未检测到扩展"}
        </span>
        <span className="text-xs text-muted-foreground">
          已连接设备 {activeCount} 台 · 令牌只保存哈希，不保存平台密码或 Cookie
        </span>
      </div>

      {notice?.message ? (
        <p
          role={notice.ok ? "status" : "alert"}
          className={
            notice.ok
              ? "rounded-[4px] border border-[color-mix(in_oklab,var(--color-success)_28%,transparent)] bg-[var(--color-success-soft)] px-3 py-2 text-xs text-[var(--color-success)]"
              : "rounded-[4px] border border-[color-mix(in_oklab,var(--destructive)_28%,transparent)] bg-[var(--color-danger-soft)] px-3 py-2 text-xs text-destructive"
          }
        >
          {notice.message}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">安装扩展（Chrome / Edge，开发者模式加载）</h3>
        <ol className="list-decimal space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
          <li>
            在浏览器打开 <code>chrome://extensions</code> 或 <code>edge://extensions</code>，开启右上角「开发者模式」。
          </li>
          <li>
            点击「加载已解压的扩展程序」，选择项目根目录下的 <code>extension/</code> 文件夹（工作台需保持运行在本机）。
          </li>
          <li>
            保持工作台在本机运行：扩展安装或启动后会自动连接工作台，无需配对码或任何配置；若工作台稍后启动，约 1 分钟内会自动连上。
          </li>
          <li>在扩展弹窗中打开各平台入口，登录你自己的平台账号；之后在工作台选择发布即可。</li>
        </ol>
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          扩展只申请 4 个平台域名与本机工作台（127.0.0.1 / localhost）权限；不保存密码、不导出 Cookie，也不使用无头浏览器、代理或风控绕过。扩展未上架商店，升级时在扩展页点击刷新即可。
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">已连接设备</h3>
        {devices.length === 0 ? (
          <p className="text-xs text-muted-foreground">还没有连接过的扩展设备。</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border/60">
            {devices.map((device) => {
              const revoked = device.revokedAt !== null;
              const onlineNow = !revoked && online && device.online;
              return (
                <li
                  key={device.id}
                  data-testid={`extension-device-${device.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {device.name}
                      {device.extensionVersion ? ` · v${device.extensionVersion}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {revoked
                        ? `已于 ${formatDateTime(new Date(device.revokedAt!))} 撤销`
                        : onlineNow
                          ? "在线"
                          : device.lastSeenAt
                            ? `最近在线：${formatDateTime(new Date(device.lastSeenAt))}`
                            : "尚未上线"}
                      {" · "}连接于 {formatDateTime(new Date(device.createdAt))}
                    </p>
                  </div>
                  {!revoked ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={pendingKey !== null}
                      data-testid={`extension-revoke-${device.id}`}
                      onClick={() => void revoke(device.id)}
                    >
                      {pendingKey === `revoke:${device.id}` ? "撤销中…" : "撤销设备"}
                    </Button>
                  ) : (
                    <span className="rounded-[3px] border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                      已撤销
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">平台能力与适配状态</h3>
        <ul className="flex flex-col divide-y divide-border/60 rounded-[4px] border border-border">
          {capabilities.map((capability) => (
            <li
              key={capability.platform}
              data-testid={`extension-capability-${capability.platform}`}
              className="flex flex-col gap-1 p-3 text-xs first:rounded-t-[4px] last:rounded-b-[4px]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{capability.displayName}</span>
                <span className="rounded-[3px] border border-border bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                  {capability.mediaKinds.includes("image") ? "图片" : ""}
                  {capability.mediaKinds.includes("image") && capability.mediaKinds.includes("video")
                    ? " / "
                    : ""}
                  {capability.mediaKinds.includes("video") ? "视频" : ""}
                </span>
                <span className="rounded-[3px] border border-border bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                  {capability.autoPublish ? "支持填好待确认 / 自动发布" : "仅填好待确认"}
                </span>
                <span className="rounded-[3px] border border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] px-1.5 py-0.5 text-[10.5px] text-[var(--color-warning)]">
                  真实页面适配未实测
                </span>
              </div>
              <p className="leading-relaxed text-muted-foreground">{capability.note}</p>
            </li>
          ))}
        </ul>
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          默认只填好内容并停在发布前；只有你在作品页点击「自动发布」或为排期开启「到点自动发布」时，扩展才会点击平台发布按钮。公众号只填写，不自动提交。
          <Link href="/settings/developer" className="ml-1 text-[var(--color-brand-ink)] hover:underline">
            查看开发者状态
          </Link>
        </p>
      </div>
    </div>
  );
}
