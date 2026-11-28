/**
 * Fixed-window, in-memory rate limiter.
 *
 * Good for a single server instance. With several instances (serverless, autoscaling)
 * each has its own counters, so swap this for a shared store such as Redis/Upstash
 * behind the same interface.
 */
export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function createRateLimiter(opts: { limit: number; windowMs: number; maxKeys?: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const maxKeys = opts.maxKeys ?? 10_000;

  return function check(key: string, now = Date.now()): RateLimitResult {
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (hits.size >= maxKeys) {
        // Drop expired entries; if still full, drop the oldest to bound memory.
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
        if (hits.size >= maxKeys) hits.delete(hits.keys().next().value!);
      }
      entry = { count: 0, resetAt: now + opts.windowMs };
      hits.set(key, entry);
    }
    entry.count++;
    const ok = entry.count <= opts.limit;
    return {
      ok,
      limit: opts.limit,
      remaining: Math.max(0, opts.limit - entry.count),
      retryAfterSeconds: ok ? 0 : Math.ceil((entry.resetAt - now) / 1000),
    };
  };
}

/**
 * Best-effort client IP. x-forwarded-for is only trustworthy behind a proxy you control
 * (Vercel, a load balancer) that overwrites it; configure your platform accordingly.
 */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unknown";
}
