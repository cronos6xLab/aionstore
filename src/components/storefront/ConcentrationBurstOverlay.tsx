import { useEffect } from 'react';
import { Droplets, Sparkles } from 'lucide-react';
import type { ConcentrationMeta } from '../../types';

interface ConcentrationBurstOverlayProps {
  concentration: ConcentrationMeta | null;
  triggerId: number;
  onComplete: () => void;
}

interface ConcentrationTheme {
  tagline: string;
  projection: string;
  percentageLabel: string;
  ringCount: number;
  particleCount: number;
  ringColor: string;
  coreGlow: string;
  accentText: string;
  barGradient: string;
  dropletColor: string;
  altDropletColor: string;
  spraySpread: number;
}

const THEMES: Record<ConcentrationMeta['key'], ConcentrationTheme> = {
  edp: {
    tagline: 'Bruma fresca y luminosa',
    projection: 'Estela sutil · Elegancia diaria',
    percentageLabel: '20% concentración',
    ringCount: 1,
    particleCount: 10,
    ringColor: 'rgba(232, 220, 198, 0.5)',
    coreGlow:
      'radial-gradient(circle, rgba(232, 220, 198, 0.24) 0%, rgba(196, 168, 122, 0.08) 54%, transparent 74%)',
    accentText: '#E8DCC6',
    barGradient: 'linear-gradient(90deg, #C7B8A1 0%, #EFE5D4 100%)',
    dropletColor: '#E8DCC6',
    altDropletColor: '#F7F1E5',
    spraySpread: 0.72,
  },
  '33': {
    tagline: 'Estela envolvente',
    projection: 'Proyección media-alta · Día y noche',
    percentageLabel: '33% concentración',
    ringCount: 2,
    particleCount: 16,
    ringColor: 'rgba(212, 180, 122, 0.55)',
    coreGlow:
      'radial-gradient(circle, rgba(212, 180, 122, 0.34) 0%, rgba(140, 106, 59, 0.12) 52%, transparent 74%)',
    accentText: '#D4B47A',
    barGradient: 'linear-gradient(90deg, #B89356 0%, #E5CA94 100%)',
    dropletColor: '#D4B47A',
    altDropletColor: '#F2DFB8',
    spraySpread: 0.88,
  },
  '42': {
    tagline: 'Alta concentración y presencia',
    projection: 'Proyección intensa · Larga estela',
    percentageLabel: '42% concentración',
    ringCount: 3,
    particleCount: 22,
    ringColor: 'rgba(201, 152, 74, 0.68)',
    coreGlow:
      'radial-gradient(circle, rgba(201, 152, 74, 0.44) 0%, rgba(140, 106, 59, 0.18) 50%, transparent 76%)',
    accentText: '#E0B76A',
    barGradient: 'linear-gradient(90deg, #9C7234 0%, #D4B47A 60%, #F3D9A4 100%)',
    dropletColor: '#D9A754',
    altDropletColor: '#F4DCA8',
    spraySpread: 1.02,
  },
  '50': {
    tagline: 'Esencia máxima · Máxima fijación',
    projection: 'Estela profunda · Presencia absoluta',
    percentageLabel: '50% concentración máxima',
    ringCount: 4,
    particleCount: 28,
    ringColor: 'rgba(235, 189, 98, 0.78)',
    coreGlow:
      'radial-gradient(circle, rgba(235, 189, 98, 0.52) 0%, rgba(176, 122, 46, 0.28) 46%, rgba(212, 180, 122, 0.1) 66%, transparent 78%)',
    accentText: '#F0C97A',
    barGradient: 'linear-gradient(90deg, #A3712A 0%, #D9A754 48%, #F6DDA0 100%)',
    dropletColor: '#E5B85C',
    altDropletColor: '#FAF0D1',
    spraySpread: 1.18,
  },
};

// Deterministic radial coordinates for smooth GPU-only particle bursts
function buildParticles(count: number, spread: number, intensity: number) {
  return Array.from({ length: count }, (_, idx) => {
    const angle = (idx / count) * Math.PI * 2 + (idx % 3) * 0.22;
    const distance = (52 + (idx % 5) * 18) * spread;
    const tx = Math.round(Math.cos(angle) * distance);
    const ty = Math.round(Math.sin(angle) * distance - 10);
    const size = intensity >= 4 ? 4.5 + (idx % 4) * 1.8 : 3 + (idx % 3) * 1.6;
    const delay = (idx % 6) * 30;
    const altColor = idx % 3 === 0;
    return { id: idx, tx, ty, size, delay, altColor };
  });
}

export function ConcentrationBurstOverlay({
  concentration,
  triggerId,
  onComplete,
}: ConcentrationBurstOverlayProps) {
  useEffect(() => {
    if (!concentration || triggerId === 0) return;
    const timer = window.setTimeout(() => {
      onComplete();
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [concentration, triggerId, onComplete]);

  if (!concentration || triggerId === 0) return null;

  const theme = THEMES[concentration.key];
  const particles = buildParticles(
    theme.particleCount,
    theme.spraySpread,
    concentration.intensity
  );
  const rings = Array.from({ length: theme.ringCount }, (_, i) => i);
  const fillPercent = Math.min(100, Math.round((concentration.intensity / 4) * 100));

  return (
    <div
      key={triggerId}
      role="status"
      aria-live="polite"
      onClick={onComplete}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#161412]/40 backdrop-blur-[2px] animate-conc-backdrop cursor-pointer"
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          onComplete();
        }}
        className="relative w-full max-w-[320px] sm:max-w-[350px] rounded-[20px] bg-[#191613]/96 border border-[#D4B47A]/25 shadow-boutique-modal px-6 py-6 text-center text-white overflow-hidden animate-conc-card"
      >
        {/* Ambient radial essence glow scaled to concentration */}
        <div
          className="absolute inset-0 pointer-events-none animate-conc-aura"
          style={{ background: theme.coreGlow }}
          aria-hidden="true"
        />

        {/* Visual Essence Stage */}
        <div className="relative h-28 flex items-center justify-center mb-2.5" aria-hidden="true">
          {/* Concentric Expanding Scent Waves */}
          {rings.map((ringIdx) => (
            <span
              key={ringIdx}
              className="absolute rounded-full border animate-conc-ring pointer-events-none"
              style={{
                width: `${62 + ringIdx * 13}px`,
                height: `${62 + ringIdx * 13}px`,
                borderColor: theme.ringColor,
                borderWidth: concentration.intensity === 4 ? '1.75px' : '1.25px',
                animationDelay: `${ringIdx * 110}ms`,
              }}
            />
          ))}

          {/* Atomized Mist Particles */}
          {particles.map((p) => (
            <span
              key={p.id}
              className="absolute rounded-full animate-conc-particle pointer-events-none"
              style={
                {
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor: p.altColor ? theme.altDropletColor : theme.dropletColor,
                  boxShadow: `0 0 8px ${p.altColor ? theme.altDropletColor : theme.dropletColor}`,
                  '--tx': `${p.tx}px`,
                  '--ty': `${p.ty}px`,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            />
          ))}

          {/* Center Fragrance Emblem */}
          <div className="relative z-10 w-16 h-16 rounded-full bg-[#24201B] border border-[#D4B47A]/30 shadow-boutique-dark-elevated flex flex-col items-center justify-center animate-conc-core">
            {concentration.intensity === 4 ? (
              <Sparkles className="w-5 h-5" style={{ color: theme.accentText }} strokeWidth={1.6} />
            ) : (
              <Droplets className="w-5 h-5" style={{ color: theme.accentText }} strokeWidth={1.6} />
            )}
            <span
              className="text-[10px] font-semibold tracking-[0.03em] mt-0.5 tabular-nums"
              style={{ color: theme.accentText }}
            >
              {concentration.longevity}
            </span>
          </div>
        </div>

        {/* Typography */}
        <div className="relative z-10 space-y-1">
          <div
            className="text-[11px] font-medium uppercase tracking-[0.14em]"
            style={{ color: theme.accentText }}
          >
            {theme.percentageLabel}
          </div>
          <h3 className="font-serif text-3xl font-semibold text-white tracking-[-0.01em] leading-tight">
            {concentration.label}
          </h3>
          <p className="text-sm font-medium text-[#F5EFE6]">{theme.tagline}</p>
          <p className="text-xs text-[#A9A094]">{theme.projection}</p>
        </div>

        {/* Animated Intensity Fill Bar */}
        <div className="relative z-10 mt-4 space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full animate-conc-bar origin-left"
              style={{
                width: `${fillPercent}%`,
                background: theme.barGradient,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#A9A094] tabular-nums">
            <span>Duración en piel</span>
            <span className="text-[#F5EFE6] font-semibold">{concentration.longevity}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
