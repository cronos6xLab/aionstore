import { useState, type ImgHTMLAttributes } from 'react';
import { Sparkles } from 'lucide-react';

interface SafeImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt = '',
  className = '',
  fallbackLabel,
  ...rest
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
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
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      {...rest}
    />
  );
}
