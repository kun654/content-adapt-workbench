export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeHttpLink(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || !isHttpUrl(trimmed)) {
    return null;
  }
  return new URL(trimmed).toString();
}

export function extractLinkTokens(link: string | null | undefined): string[] {
  const normalized = normalizeHttpLink(link);
  if (!normalized) {
    return [];
  }
  const url = new URL(normalized);
  const tokens = url.pathname.split("/").filter(Boolean);
  for (const value of url.searchParams.values()) {
    if (value.trim()) {
      tokens.push(value.trim());
    }
  }
  return tokens;
}
