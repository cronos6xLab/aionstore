interface Bucket {
  timestamps: number[];
}

const MAX_TRACKED_KEYS = 2000;
const buckets = new Map<string, Bucket>();
let totalBlockedSinceBoot = 0;
const serverStartedAt = Date.now();
let blockListener: ((scope: string) => void) | null = null;

export function setRateLimitBlockListener(listener: ((scope: string) => void) | null): void {
  blockListener = listener;
}

export function getRateLimitStats(): {
  activeBuckets: number;
  blockedSinceBoot: number;
  serverStartedAt: number;
} {
  return {
    activeBuckets: buckets.size,
    blockedSinceBoot: totalBlockedSinceBoot,
    serverStartedAt,
  };
}

function getFirstHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return (raw[0] || '').trim();
  return (raw || '').trim();
}

function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): string {
  // Prefer non-spoofable edge proxy headers set by Vercel / Cloudflare / reverse proxy
  const vercelForwarded = getFirstHeader(headers, 'x-vercel-forwarded-for');
  if (vercelForwarded) {
    const parts = vercelForwarded
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const trustedIp = parts[parts.length - 1];
    if (trustedIp) return trustedIp.slice(0, 64);
  }

  const cfConnectingIp = getFirstHeader(headers, 'cf-connecting-ip');
  if (cfConnectingIp) return cfConnectingIp.slice(0, 64);

  const realIp = getFirstHeader(headers, 'x-real-ip');
  if (realIp) return realIp.slice(0, 64);

  // Fallback to rightmost X-Forwarded-For entry (appended by the trusted proxy hop),
  // never index 0 which any client can spoof to bypass rate limiting.
  const forwarded = getFirstHeader(headers, 'x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost.slice(0, 64);
  }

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
    totalBlockedSinceBoot += 1;
    if (blockListener) {
      try {
        blockListener(scope);
      } catch {
        // Never break request handling because of telemetry
      }
    }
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
