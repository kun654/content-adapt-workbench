import type { ReactNode } from "react";

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-1">
        <h3 className="text-[13.5px] font-semibold tracking-[-0.01em]">{title}</h3>
        {description ? (
          <p className="max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function SettingsHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  if (actions) {
    return (
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[19px] leading-tight font-bold tracking-[-0.02em]">{title}</h2>
          {description ? (
            <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-[19px] leading-tight font-bold tracking-[-0.02em]">{title}</h2>
      {description ? (
        <p className="max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
