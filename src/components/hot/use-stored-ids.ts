"use client";

import { useCallback, useEffect, useState } from "react";

const SYNC_EVENT = "workbench:stored-ids-change";

export const HOT_FAVORITES_KEY = "workbench:hot-favorites";
export const NEWS_FOCUSED_KEY = "workbench:hot-news-favorites";

type SyncDetail = { key: string };

function readIds(key: string, fallback: string[]): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return fallback;
  }
}

export function useStoredIds(key: string, defaults: string[]) {
  const [ids, setIds] = useState<string[]>(defaults);

  useEffect(() => {
    const sync = () => setIds(readIds(key, defaults));
    sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) sync();
    };
    const onSync = (event: Event) => {
      if ((event as CustomEvent<SyncDetail>).detail?.key === key) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SYNC_EVENT, onSync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SYNC_EVENT, onSync);
    };
  }, [key, defaults]);

  const toggle = useCallback(
    (id: string) => {
      const next = ids.includes(id)
        ? ids.filter((value) => value !== id)
        : [...ids, id];
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // 忽略本地存储不可用。
      }
      setIds(next);
      window.dispatchEvent(new CustomEvent<SyncDetail>(SYNC_EVENT, { detail: { key } }));
    },
    [key, ids],
  );

  return { ids, toggle };
}
