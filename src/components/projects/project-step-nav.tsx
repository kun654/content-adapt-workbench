import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "cn";

export type ProjectStepKey = "master" | "variants" | "schedule" | "result";

export function ProjectStepNav({
  projectId,
  activeStep,
}: {
  projectId: string;
  activeStep: ProjectStepKey;
}) {
  const steps: Array<{ key: ProjectStepKey; label: string; href: string }> = [
    { key: "master", label: "作品正文", href: `/projects/${projectId}?step=master` },
    { key: "variants", label: "各平台内容", href: `/projects/${projectId}/variants` },
    { key: "schedule", label: "时间与发布", href: `/projects/${projectId}?step=schedule` },
    { key: "result", label: "发布结果", href: `/projects/${projectId}?step=result` },
  ];
  return (
    <nav
      aria-label="项目步骤"
      data-testid="project-step-nav"
      className="flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-[4px] border border-border bg-card p-1.5 shadow-[var(--shadow-card)]"
    >
      {steps.map((step, index) => {
        const active = step.key === activeStep;
        return (
          <div key={step.key} className="flex shrink-0 items-center gap-1">
            <Link
              href={step.href}
              aria-current={active ? "step" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center gap-2 rounded-[4px] px-3 text-sm font-medium transition-colors outline-none",
                active
                  ? "bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand-ink)]"
                  : "text-muted-foreground hover:bg-[var(--color-fill-2)] hover:text-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-5 items-center justify-center rounded-full text-xs font-semibold",
                  active
                    ? "bg-[var(--color-brand-fill)] text-white"
                    : "bg-[var(--color-surface-muted)] text-muted-foreground",
                )}
              >
                {index + 1}
              </span>
              {step.label}
            </Link>
            {index < steps.length - 1 ? (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
