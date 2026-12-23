interface Bucket {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 2000;
const buckets = new Map<string, Bucket>();

function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): string {
  const rawForwarded = headers['x-forwarded-for'];
  const forwarded = Array.isArray(rawForwarded) ? rawForwarded[0] : rawForwarded;
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const rawReal = headers['x-real-ip'];
  const realIp = Array.isArray(rawReal) ? rawReal[0] : rawReal;
  if (realIp && realIp.trim()) return realIp.trim().slice(0, 64);
  return (remoteAddr || 'unknown').slice(0, 64);
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export function checkRateLimit(
  scope: string,
  headers: Record<string, string | string[] | undefined>,
  remoteAddr: string | undefined,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const ip = extractClientIp(headers, remoteAddr);
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  const existing = buckets.get(key);
  const recent = existing ? existing.timestamps.filter((t) => t > windowStart) : [];

  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  if (!buckets.has(key) && buckets.size >= MAX_TRACKED_KEYS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) buckets.delete(oldestKey);
  }
  buckets.set(key, { timestamps: recent });
  return { allowed: true, retryAfterSec: 0 };
}
