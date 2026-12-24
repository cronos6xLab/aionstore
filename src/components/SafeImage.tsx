import { useEffect, useMemo, useState, type ImgHTMLAttributes } from 'react';
import { Sparkles } from 'lucide-react';

interface SafeImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  fallbackLabel?: string;
  cacheKey?: unknown;
}

function normalizeCacheToken(cacheKey: unknown): string {
  if (!cacheKey) return '';
  if (typeof cacheKey === 'string' || typeof cacheKey === 'number') {
    return String(cacheKey);
  }
  if (cacheKey instanceof Date) {
    return String(Math.floor(cacheKey.getTime() / 1000));
  }
  if (typeof cacheKey === 'object' && 'seconds' in (cacheKey as Record<string, unknown>)) {
    const secs = (cacheKey as { seconds?: unknown }).seconds;
    if (typeof secs === 'number') return String(secs);
  }
  return '';
}

function appendCacheVersion(src: string | undefined, cacheKey: unknown): string | undefined {
  if (!src) return src;
  const trimmed = src.trim();
  if (!trimmed) return undefined;
  // Never alter inline data URIs, blob URLs, or local Vite asset paths
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  const token = normalizeCacheToken(cacheKey);
  if (!token) return trimmed;
  // Never alter signed URLs (Firebase Storage tokens, AWS S3 signatures, GCS signed URLs)
  if (/[?&](token|Signature|X-Amz-|GoogleAccessId|sig)=/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return trimmed;
    }
    parsed.searchParams.set('v', token);
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function SafeImage({
  src,
  alt = '',
  className = '',
  fallbackLabel,
  cacheKey,
  ...rest
}: SafeImageProps) {
  const resolvedSrc = useMemo(() => appendCacheVersion(src, cacheKey), [src, cacheKey]);
  const [failed, setFailed] = useState(false);

  // Reset error state whenever the image source updates (e.g. Firestore sync)
  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel || 'Imagen de producto'}
        className={`flex flex-col items-center justify-center bg-[#f7f7f8] text-[#5e5f6e] p-4 text-center ${className}`}
      >
        <Sparkles className="w-5 h-5 mb-1.5 text-[#747686]" strokeWidth={1.5} />
        <span className="text-[11px] font-medium tracking-wide uppercase text-[#747686] line-clamp-2">
          {fallbackLabel || alt || 'Aion Parfum'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      {...rest}
    />
  );
}
