import {
  approvalStatusLabel,
  errorKindLabel,
  formatDurationMs,
  formatMicrosUsd,
  formatXrayTimestamp,
  riskLevelLabel,
  runStatusLabel,
  toolStatusLabel,
  type XrayTimelineItem,
} from "@/lib/observability";
import { PayloadPreview } from "./payload-preview";

function statusLabel(item: XrayTimelineItem): string {
  if (item.kind === "model") {
    return item.usage?.costStatus === "priced" ? "已定价" : "未定价";
  }
  if (item.kind === "tool") return toolStatusLabel(item.status);
  if (item.kind === "approval") return approvalStatusLabel(item.status);
  if (item.kind === "message") {
    if (item.status === "received") return "已接收";
    if (item.status === "stop") return "完成";
    if (item.status === "length") return "达到长度上限";
    if (item.status === "toolUse" || item.status === "tool_use") return "请求调用工具";
    if (item.status === "error") return "错误";
    if (item.status === "aborted") return "已中止";
    return item.status;
  }
  if (item.status === "ok") return "完成";
  if (item.status === "failed") return "失败";
  return runStatusLabel(item.status);
}

function badgeClass(item: XrayTimelineItem): string {
  const status = item.status;
  if (status === "cancelled" && item.kind === "lifecycle") {
    return "border-border/70 bg-[var(--color-surface-muted)]/70 text-muted-foreground";
  }
  if (
    status === "failed" ||
    status === "error" ||
    status === "rejected" ||
    status === "expired" ||
    status === "cancelled" ||
    status === "uncertain"
  ) {
    return "border-[color-mix(in_oklab,var(--color-danger)_25%,transparent)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]";
  }
  if (status === "pending" || status === "waiting" || status === "waiting_approval" || status === "unpriced") {
    return "border-[color-mix(in_oklab,var(--color-warning)_30%,transparent)] bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  if (status === "completed" || status === "ok" || status === "priced" || status === "approved" || status === "done") {
    return "border-[color-mix(in_oklab,var(--color-success)_30%,transparent)] bg-[var(--color-success-soft)] text-[var(--color-success)]";
  }
  return "border-border/70 bg-[var(--color-surface-muted)]/70 text-muted-foreground";
}

function kindMarkerClass(item: XrayTimelineItem): string {
  if (item.kind === "model") return "bg-[var(--color-brand-fill)]";
  if (item.kind === "tool") return "bg-[var(--color-success)]";
  if (item.kind === "approval") return "bg-[var(--color-warning)]";
  if (item.kind === "message") return "bg-foreground/60";
  return "bg-muted-foreground/50";
}

export function XrayTimeline({ items }: { items: XrayTimelineItem[] }) {
  if (items.length === 0) {
    return (
      <p className="rounded-[14px] border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
        暂无运行事件。
      </p>
    );
  }
  return (
    <ol className="flex min-w-0 flex-col gap-2.5" data-testid="xray-timeline">
      {items.map((item) => (
        <li
          key={item.id}
          data-testid={`xray-timeline-${item.kind}`}
          data-event-type={item.type}
          className="flex min-w-0 gap-3 rounded-[14px] border border-border/60 bg-[var(--color-surface-muted)]/25 p-3"
        >
          <span
            aria-hidden="true"
            className={`mt-1.5 size-2 shrink-0 rounded-full ${kindMarkerClass(item)}`}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              <span className="text-xs leading-snug font-semibold break-words text-foreground">
                {item.title}
              </span>
              <span className={`rounded-full border px-2 py-0.5 font-medium ${badgeClass(item)}`}>
                {statusLabel(item)}
              </span>
              <time dateTime={item.timestamp.toISOString()} className="tabular-nums">
                {formatXrayTimestamp(item.timestamp)}
              </time>
              <span className="tabular-nums" data-testid="xray-timeline-duration">
                耗时 {formatDurationMs(item.durationMs)}
              </span>
            </div>

            {item.usage ? (
              <div className="grid min-w-0 gap-1 text-xs leading-relaxed sm:grid-cols-2">
                <p className="min-w-0 break-words">
                  <span className="text-muted-foreground">提供方：</span>
                  {item.usage.provider || "未知"}
                  <span className="text-muted-foreground"> · 模型：</span>
                  {item.usage.model || "未知"}
                </p>
                <p className="min-w-0 break-words tabular-nums">
                  <span className="text-muted-foreground">Token：</span>
                  输入 {item.usage.promptTokens.toLocaleString("en-US")} · 输出{" "}
                  {item.usage.completionTokens.toLocaleString("en-US")}
                </p>
                <p className="min-w-0 break-words tabular-nums" data-testid="xray-admission-wait">
                  <span className="text-muted-foreground">准入等待：</span>
                  {formatDurationMs(item.usage.admissionWaitMs)}
                </p>
                <p className="min-w-0 break-words tabular-nums" data-testid="xray-provider-latency">
                  <span className="text-muted-foreground">提供方耗时：</span>
                  {formatDurationMs(item.usage.providerLatencyMs)}
                </p>
                <p className="min-w-0 break-words tabular-nums">
                  <span className="text-muted-foreground">成本：</span>
                  {formatMicrosUsd(item.usage.costMicros)}
                </p>
              </div>
            ) : null}

            {item.text ? (
              <p className="min-w-0 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
                {item.text}
              </p>
            ) : null}

            {item.kind === "tool" && item.toolName ? (
              <p className="text-[11px] text-muted-foreground">
                风险：{riskLevelLabel(item.riskLevel)}
              </p>
            ) : null}

            {item.approval ? (
              <div className="flex flex-col gap-1 text-[11px] text-muted-foreground">
                {item.approval.expiresAt ? (
                  <p className="break-words tabular-nums">
                    过期时间：{item.approval.expiresAt}
                  </p>
                ) : null}
                {item.approval.decidedAt ? (
                  <p className="break-words tabular-nums">
                    决定时间：{formatXrayTimestamp(item.approval.decidedAt)}
                  </p>
                ) : null}
                {item.approval.reason ? (
                  <p className="break-words">原因：{item.approval.reason}</p>
                ) : null}
                {item.approval.message ? (
                  <p className="break-words">{item.approval.message}</p>
                ) : null}
              </div>
            ) : null}

            {item.errorKind ? (
              <p className="text-[11px] break-words text-destructive">
                {item.kind === "tool" ? "" : `${errorKindLabel(item.errorKind)}：`}
                {item.errorKind}
              </p>
            ) : null}

            {item.arguments !== null && item.arguments !== undefined ? (
              <PayloadPreview label="参数" value={item.arguments} />
            ) : null}
            {item.resultText ? <PayloadPreview label="结果" value={item.resultText} /> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
