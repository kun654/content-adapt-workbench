"use client";

import Link from "next/link";
import { PlatformDot } from "@/components/shared/platform-badge";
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
      className="glass-surface relative grid grid-cols-4 gap-[2px] rounded-[4px] p-[2px]"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-[2px] left-[2px] rounded-[4px] bg-[var(--segment-selected)] shadow-[0_1px_2px_rgba(0,0,0,0.12),0_3px_8px_rgba(0,0,0,0.06)] transition-transform duration-[var(--motion-duration-base)] ease-[var(--motion-ease-spring)]"
        style={{
          width: "calc((100% - 10px) / 4)",
          transform: `translateX(calc(${activeIndex * 100}% + ${activeIndex * 2}px))`,
        }}
      />
      {PLATFORMS.map((platform) => {
        const active = platform.id === activePlatform;
        return (
          <Link
            key={platform.id}
            href={`/projects/${projectId}/variants?platform=${platform.id}`}
            aria-current={active ? "page" : undefined}
            className={`relative z-10 flex min-h-8 items-center justify-center gap-1.5 rounded-[4px] px-2 py-1.5 text-[13px] transition-colors duration-[var(--motion-duration-fast)] ease-[var(--motion-ease-standard)] ${
              active
                ? "font-semibold text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PlatformDot platform={platform.id} size="sm" />
            {platform.name.replace("哔哩哔哩", "B站")}
            {variantPlatforms.includes(platform.id) ? (
              <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
