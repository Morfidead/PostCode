import { createHash } from "node:crypto";
import { ApiError } from "../http/api";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  consume(key: string, limit: number, windowMs: number, now?: number): {
    allowed: boolean;
    retryAfterSeconds: number;
  };
}

export class ProcessLocalRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly maximumBuckets = 10_000;

  consume(
    key: string,
    limit: number,
    windowMs: number,
    now = Date.now(),
  ): { allowed: boolean; retryAfterSeconds: number } {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (this.buckets.size >= this.maximumBuckets) {
        this.removeExpiredBuckets(now);
      }
      if (this.buckets.size >= this.maximumBuckets) {
        return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
      }
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (bucket.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private removeExpiredBuckets(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

export const processLocalRateLimiter = new ProcessLocalRateLimiter();

export function enforceRateLimit(
  limiter: RateLimiter,
  scope: string,
  identifier: string,
  limit: number,
  windowMs: number,
): void {
  const key = createHash("sha256").update(`${scope}:${identifier}`).digest("hex");
  const result = limiter.consume(key, limit, windowMs);
  if (!result.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Слишком много попыток. Повторите позже.",
      undefined,
      { "Retry-After": String(result.retryAfterSeconds) },
    );
  }
}

export function getClientAddress(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  return forwardedFor?.split(",")[0]?.trim() || "unknown";
}
