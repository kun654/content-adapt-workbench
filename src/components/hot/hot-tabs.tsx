"use client";

import { HOT_TABS } from "@/components/layout/nav";
import { SectionTabs } from "@/components/layout/section-tabs";
import { DEFAULT_HOT_FAVORITES } from "./demo-hot-data";
import { HOT_FAVORITES_KEY, useStoredIds } from "./use-stored-ids";

export function HotTabs({ showFavoritesCount = true }: { showFavoritesCount?: boolean }) {
  const { ids } = useStoredIds(HOT_FAVORITES_KEY, DEFAULT_HOT_FAVORITES);
  return (
    <SectionTabs
      items={HOT_TABS}
      ariaLabel="热点导航"
      badges={showFavoritesCount ? { "/research": ids.length } : undefined}
    />
  );
}
