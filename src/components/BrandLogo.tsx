interface BrandLogoProps {
  variant?: 'light' | 'dark';
  className?: string;
}

export const AION_LOGO_SRC =
  '/assets/aistudio/photo_4983404911391345767_w_37fe1e29.jpg';

export function BrandLogo({ variant = 'light', className = 'h-9' }: BrandLogoProps) {
  return (
    <img
      src={AION_LOGO_SRC}
      alt="Aion Parfum"
      referrerPolicy="no-referrer"
      className={`w-auto object-contain select-none ${
        variant === 'dark'
          ? 'invert brightness-110 mix-blend-screen'
          : 'mix-blend-multiply'
      } ${className}`}
    />
  );
}
