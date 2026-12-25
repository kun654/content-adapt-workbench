type Bucket = {
  windowMs: number;
  attempts: number[];
};

const globalForRateLimit = globalThis as unknown as {
  __authRateLimitBuckets?: Map<string, Bucket>;
};

function buckets(): Map<string, Bucket> {
  if (!globalForRateLimit.__authRateLimitBuckets) {
    globalForRateLimit.__authRateLimitBuckets = new Map();
  }
  return globalForRateLimit.__authRateLimitBuckets;
}

function pruneExpired(map: Map<string, Bucket>, now: number): void {
  if (map.size < 1000) {
    return;
  }
  for (const [key, bucket] of map) {
    if (bucket.attempts.every((attempt) => now - attempt >= bucket.windowMs)) {
      map.delete(key);
    }
  }
}

export function consumeAttempt(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const map = buckets();
  const attempts = (map.get(key)?.attempts ?? []).filter((attempt) => now - attempt < windowMs);
  map.set(key, { windowMs, attempts });

  if (attempts.length >= limit) {
    return false;
  }

  attempts.push(now);
  pruneExpired(map, now);
  return true;
}

export function clearAttempts(key: string): void {
  buckets().delete(key);
}
