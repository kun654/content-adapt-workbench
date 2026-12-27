"use client";

import Link from "next/link";
import { PLATFORMS } from "@/lib/content/platforms";

export function PlatformTabs({
  projectId,
  activePlatform,
  variantPlatforms,
}: {
  projectId: string;
  activePlatform: string;
  variantPlatforms: string[];
}) {
  const activeIndex = Math.max(
    0,
    PLATFORMS.findIndex((platform) => platform.id === activePlatform),
  );

  return (
    <nav
      aria-label="平台"
      className="glass-surface relative grid grid-cols-4 rounded-full p-1"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 rounded-full bg-card shadow-[0_2px_10px_rgba(0,0,0,0.10)] transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-spring)] dark:bg-secondary"
        style={{
          width: "calc((100% - 0.5rem) / 4)",
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />
      {PLATFORMS.map((platform) => {
        const active = platform.id === activePlatform;
        return (
          <Link
            key={platform.id}
            href={`/projects/${projectId}/variants?platform=${platform.id}`}
            aria-current={active ? "page" : undefined}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-sm transition-colors duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-standard)] ${
              active
                ? "font-semibold text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {platform.name}
            {variantPlatforms.includes(platform.id) ? (
              <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
