import type http from 'node:http';

export interface RateLimitRule {
  max: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetEpochSec: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  consume(key: string, rule: RateLimitRule): RateLimitDecision;
  peek(key: string, rule: RateLimitRule): RateLimitDecision;
  recordFailure(key: string, rule: RateLimitRule): RateLimitDecision;
  clear(): void;
  stop(): void;
}

interface Bucket {
  count: number;
  resetAtMs: number;
}

export function extractClientIp(req: http.IncomingMessage): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string') {
    const trimmed = cfIp.trim();
    if (trimmed) return trimmed;
  }

  const xff = req.headers['x-forwarded-for'];
  const xffRaw = Array.isArray(xff) ? xff.join(',') : xff;
  if (typeof xffRaw === 'string' && xffRaw.length > 0) {
    const parts = xffRaw.split(',');
    for (let i = parts.length - 1; i >= 0; i--) {
      const candidate = parts[i]!.trim();
      if (candidate) return candidate;
    }
  }

  const remote = req.socket?.remoteAddress;
  return remote && remote.trim() ? remote.trim() : 'unknown';
}

export function isLoopbackAddress(addr: string | undefined): boolean {
  if (!addr) return false;
  const normalized = addr.trim();
  return normalized === '127.0.0.1' || normalized === '::1' || normalized === '::ffff:127.0.0.1';
}

export function createRateLimiter(opts?: {
  maxBuckets?: number;
  sweepIntervalMs?: number;
  now?: () => number;
}): RateLimiter {
  const maxBuckets = opts?.maxBuckets ?? 20_000;
  const sweepIntervalMs = opts?.sweepIntervalMs ?? 60_000;
  const nowFn = opts?.now ?? Date.now;
  const buckets = new Map<string, Bucket>();

  const sweepExpired = (nowMs: number): void => {
    for (const [k, b] of buckets) {
      if (b.resetAtMs <= nowMs) {
        buckets.delete(k);
      }
    }
  };

  const ensureCapacity = (nowMs: number): void => {
    if (buckets.size < maxBuckets) return;
    sweepExpired(nowMs);
    while (buckets.size >= maxBuckets) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  };

  const makeDecision = (
    allowed: boolean,
    rule: RateLimitRule,
    count: number,
    resetAtMs: number,
    nowMs: number,
  ): RateLimitDecision => ({
    allowed,
    limit: rule.max,
    remaining: Math.max(0, rule.max - count),
    resetEpochSec: Math.ceil(resetAtMs / 1000),
    retryAfterSec: allowed ? 0 : Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
  });

  const timer = setInterval(() => {
    sweepExpired(nowFn());
  }, sweepIntervalMs);
  timer.unref();

  return {
    consume(key: string, rule: RateLimitRule): RateLimitDecision {
      const nowMs = nowFn();
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAtMs <= nowMs) {
        if (bucket) buckets.delete(key);
        ensureCapacity(nowMs);
        bucket = { count: 0, resetAtMs: nowMs + rule.windowMs };
        buckets.set(key, bucket);
      }
      if (bucket.count >= rule.max) {
        return makeDecision(false, rule, bucket.count, bucket.resetAtMs, nowMs);
      }
      bucket.count += 1;
      return makeDecision(true, rule, bucket.count, bucket.resetAtMs, nowMs);
    },

    peek(key: string, rule: RateLimitRule): RateLimitDecision {
      const nowMs = nowFn();
      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAtMs <= nowMs) {
        if (bucket) buckets.delete(key);
        return makeDecision(true, rule, 0, nowMs + rule.windowMs, nowMs);
      }
      return makeDecision(bucket.count < rule.max, rule, bucket.count, bucket.resetAtMs, nowMs);
    },

    recordFailure(key: string, rule: RateLimitRule): RateLimitDecision {
      const nowMs = nowFn();
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAtMs <= nowMs) {
        if (bucket) buckets.delete(key);
        ensureCapacity(nowMs);
        bucket = { count: 0, resetAtMs: nowMs + rule.windowMs };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      return makeDecision(bucket.count < rule.max, rule, bucket.count, bucket.resetAtMs, nowMs);
    },

    clear(): void {
      buckets.clear();
    },

    stop(): void {
      clearInterval(timer);
    },
  };
}

export function applyRateLimitHeaders(res: http.ServerResponse, d: RateLimitDecision): void {
  res.setHeader('X-RateLimit-Limit', String(d.limit));
  res.setHeader('X-RateLimit-Remaining', String(d.remaining));
  res.setHeader('X-RateLimit-Reset', String(d.resetEpochSec));
  if (!d.allowed) {
    res.setHeader('Retry-After', String(Math.max(1, d.retryAfterSec)));
  }
}

export function sendRateLimited(
  res: http.ServerResponse,
  d: RateLimitDecision,
  isHead = false,
): void {
  applyRateLimitHeaders(res, d);
  res.writeHead(429, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(
    isHead
      ? undefined
      : JSON.stringify({ error: 'Too many requests. Please slow down and try again shortly.' }),
  );
}

export function pickTightestDecision(decisions: RateLimitDecision[]): RateLimitDecision {
  let denied: RateLimitDecision | null = null;
  let tightest = decisions[0]!;
  for (const d of decisions) {
    if (!d.allowed) {
      if (!denied || d.retryAfterSec > denied.retryAfterSec) {
        denied = d;
      }
    } else if (d.remaining < tightest.remaining) {
      tightest = d;
    }
  }
  return denied ?? tightest;
}
