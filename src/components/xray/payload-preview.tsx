import { formatToolPayload } from "@/lib/observability/display";

export const TOOL_PAYLOAD_PREVIEW_LENGTH = 300;

export function PayloadPreview({
  label,
  value,
  maxLength = TOOL_PAYLOAD_PREVIEW_LENGTH,
}: {
  label: string;
  value: unknown;
  maxLength?: number;
}) {
  const payload = formatToolPayload(value, maxLength);
  if (!payload.full) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-testid="xray-payload">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <pre className="max-w-full overflow-hidden rounded-[10px] border border-border/60 bg-card/80 px-2.5 py-2 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
        {payload.preview}
      </pre>
      {payload.truncated ? (
        <details className="min-w-0 text-[11px] text-muted-foreground" data-testid="xray-payload-details">
          <summary className="w-fit cursor-pointer rounded-full border border-border/70 bg-card px-2.5 py-1 font-medium text-foreground outline-none hover:bg-[var(--color-surface-muted)]/60">
            展开完整{label}（共 {payload.full.length} 字符）
          </summary>
          <pre className="mt-1.5 max-w-full overflow-hidden rounded-[10px] border border-border/60 bg-card/80 px-2.5 py-2 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
            {payload.full}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
