const SECRET_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\b(authorization|proxy-authorization)\s*["']?\s*[:=]\s*["']?(?:bearer\s+)?[^"'\s,;}]+/gi,
    "$1: [已隐藏]",
  ],
  [
    /\b(x-api-key|api-key|openai-api-key|access-token|refresh-token)\s*["']?\s*[:=]\s*["']?[^"'\s,;}]+/gi,
    "$1: [已隐藏]",
  ],
  [
    /\b(api[_-]?key|password|passwd|secret)\s*["']?\s*[:=]\s*["']?[^"'\s,;}]+/gi,
    "$1: [已隐藏]",
  ],
  [/\b(set-cookie|cookie)["']?\s*:\s*["'][^"']*["']/gi, "$1: [已隐藏]"],
  [/\b(set-cookie|cookie)\s*:\s*[^"'\n]+/gi, "$1: [已隐藏]"],
  [/\bbearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [已隐藏]"],
  [/\bsk-[A-Za-z0-9_-]{6,}\b/g, "[已隐藏]"],
];

export function redactSensitiveText(text: string, secrets: readonly string[] = []): string {
  let result = text;
  for (const secret of secrets) {
    if (!secret) continue;
    result = result.split(secret).join("[已隐藏]");
  }
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength))}…`;
}

/** 从服务端环境变量收集绝不应出现在日志/导出中的密钥值（用于精确替换）。 */
export function sensitiveEnvValues(env: Record<string, string | undefined>): string[] {
  const keys = [
    "OPENAI_API_KEY",
    "LANGFUSE_PUBLIC_KEY",
    "LANGFUSE_SECRET_KEY",
    "RESEARCH_SEARCH_API_KEY",
    "OTEL_EXPORTER_OTLP_HEADERS",
  ];
  return keys
    .map((key) => env[key]?.trim())
    .filter((value): value is string => Boolean(value && value.length >= 4));
}
