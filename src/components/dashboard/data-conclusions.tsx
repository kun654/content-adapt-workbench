import type { DashboardConclusionLine } from "@/lib/dashboard/analytics";

export function DataConclusions({ lines }: { lines: DashboardConclusionLine[] }) {
  return (
    <article
      aria-label="数据结论"
      data-testid="data-conclusions"
      className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]"
    >
      <h2 className="text-lg font-bold tracking-tight">数据结论</h2>
      {lines.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-border/70 bg-[var(--color-surface-muted)]/35 p-4 text-sm leading-relaxed text-muted-foreground">
          数据还不够生成结论，先积累一些流量记录，这里会自动归纳平台表现。
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {lines.map((line, index) => (
            <li
              key={index}
              className="flex items-start gap-2 text-sm leading-6 text-foreground"
            >
              <span
                aria-hidden="true"
                className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--color-brand)]"
              />
              <span>
                {line.map((segment, segmentIndex) =>
                  segment.bold ? (
                    <strong key={segmentIndex} className="font-semibold">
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
