import type { DashboardConclusionLine } from "@/lib/dashboard/analytics";

export function DataConclusions({ lines }: { lines: DashboardConclusionLine[] }) {
  return (
    <article
      aria-label="数据结论"
      data-testid="data-conclusions"
      className="flex min-w-0 flex-col gap-3.5 rounded-none border border-border bg-card p-5"
    >
      <h2 className="text-[17px] font-bold tracking-[-0.01em]">数据结论</h2>
      {lines.length === 0 ? (
        <p className="rounded-none border border-dashed border-border bg-[var(--color-surface-muted)]/35 p-4 text-sm leading-relaxed text-muted-foreground">
          数据还不够生成结论，先积累一些流量记录，这里会自动归纳平台表现。
        </p>
      ) : (
        <ul className="flex flex-col">
          {lines.map((line, index) => (
            <li
              key={index}
              className="flex items-start gap-2.5 border-b border-border py-2.5 text-[13.5px] leading-6 text-foreground first:pt-0 last:border-b-0 last:pb-0"
            >
              <span
                aria-hidden="true"
                className="mt-1.5 inline-flex size-4 shrink-0 items-center justify-center rounded-[2px] bg-[var(--color-brand-soft)] text-[10px] font-bold text-[var(--color-brand-ink)] tabular-nums"
              >
                {index + 1}
              </span>
              <span>
                {line.map((segment, segmentIndex) =>
                  segment.bold ? (
                    <strong
                      key={segmentIndex}
                      className="font-semibold underline decoration-[color-mix(in_oklab,var(--color-brand)_45%,transparent)] decoration-2 underline-offset-[3px]"
                    >
                      {segment.text}
                    </strong>
                  ) : (
                    <span key={segmentIndex}>{segment.text}</span>
                  ),
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
