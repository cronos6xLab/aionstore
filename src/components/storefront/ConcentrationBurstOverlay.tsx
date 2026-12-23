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
  spraySpread: number;
}

const THEMES: Record<ConcentrationMeta['key'], ConcentrationTheme> = {
  edp: {
    tagline: 'Bruma fresca y ligera',
    projection: 'Proyección sutil · Uso diario',
    percentageLabel: '20% esencia',
    ringCount: 1,
    particleCount: 10,
    ringColor: 'rgba(93, 227, 255, 0.5)',
    coreGlow: 'radial-gradient(circle, rgba(93, 227, 255, 0.32) 0%, rgba(108, 71, 255, 0.08) 55%, transparent 72%)',
    accentText: '#5de3ff',
    barGradient: 'linear-gradient(90deg, #5de3ff 0%, #7dd3fc 100%)',
    dropletColor: '#5de3ff',
    spraySpread: 0.72,
  },
  '33': {
    tagline: 'Estela envolvente',
    projection: 'Proyección media-alta · Día y noche',
    percentageLabel: '33% esencia',
    ringCount: 2,
    particleCount: 16,
    ringColor: 'rgba(139, 92, 246, 0.58)',
    coreGlow: 'radial-gradient(circle, rgba(108, 71, 255, 0.42) 0%, rgba(93, 227, 255, 0.16) 52%, transparent 74%)',
    accentText: '#a78bfa',
    barGradient: 'linear-gradient(90deg, #5de3ff 0%, #6c47ff 100%)',
    dropletColor: '#a78bfa',
    spraySpread: 0.88,
  },
  '42': {
    tagline: 'Alta concentración y presencia',
    projection: 'Proyección potente · Larga estela',
    percentageLabel: '42% esencia',
    ringCount: 3,
    particleCount: 24,
    ringColor: 'rgba(108, 71, 255, 0.72)',
    coreGlow: 'radial-gradient(circle, rgba(108, 71, 255, 0.58) 0%, rgba(192, 132, 252, 0.25) 48%, transparent 75%)',
    accentText: '#c4b5fd',
    barGradient: 'linear-gradient(90deg, #6c47ff 0%, #c084fc 60%, #5de3ff 100%)',
    dropletColor: '#c084fc',
    spraySpread: 1.05,
  },
  '50': {
    tagline: 'Esencia máxima · Máxima fijación',
    projection: 'Estela intensa · Presencia absoluta',
    percentageLabel: '50% concentración máxima',
    ringCount: 4,
    particleCount: 32,
    ringColor: 'rgba(251, 191, 36, 0.72)',
    coreGlow: 'radial-gradient(circle, rgba(251, 191, 36, 0.52) 0%, rgba(108, 71, 255, 0.4) 45%, rgba(93, 227, 255, 0.12) 66%, transparent 78%)',
    accentText: '#fcd34d',
    barGradient: 'linear-gradient(90deg, #f59e0b 0%, #fcd34d 48%, #a855f7 100%)',
    dropletColor: '#fcd34d',
    spraySpread: 1.22,
  },
};

// Deterministic radial coordinates for smooth GPU-only particle bursts
function buildParticles(count: number, spread: number, intensity: number) {
  return Array.from({ length: count }, (_, idx) => {
    const angle = (idx / count) * Math.PI * 2 + (idx % 3) * 0.22;
    const distance = (56 + (idx % 5) * 20) * spread;
    const tx = Math.round(Math.cos(angle) * distance);
    const ty = Math.round(Math.sin(angle) * distance - 12);
    const size = intensity >= 4 ? 5 + (idx % 4) * 2 : 3.5 + (idx % 3) * 1.8;
    const delay = (idx % 6) * 45;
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
    }, 1750);
    return () => window.clearTimeout(timer);
  }, [concentration, triggerId, onComplete]);

  if (!concentration || triggerId === 0) return null;

  const theme = THEMES[concentration.key];
  const particles = buildParticles(theme.particleCount, theme.spraySpread, concentration.intensity);
  const rings = Array.from({ length: theme.ringCount }, (_, i) => i);
  const fillPercent = Math.min(100, Math.round((concentration.intensity / 4) * 100));

  return (
    <div
      key={triggerId}
      role="status"
      aria-live="polite"
      onClick={onComplete}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#131316]/45 backdrop-blur-[3px] animate-conc-backdrop cursor-pointer"
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          onComplete();
        }}
        className="relative w-full max-w-[330px] sm:max-w-[360px] rounded-[20px] bg-[#17171c]/95 border border-white/12 shadow-clerk-modal px-6 py-7 text-center text-white overflow-hidden animate-conc-card"
      >
        {/* Ambient radial essence glow scaled to concentration */}
        <div
          className="absolute inset-0 pointer-events-none animate-conc-aura"
          style={{ background: theme.coreGlow }}
          aria-hidden="true"
        />

        {/* Visual Essence Stage */}
        <div className="relative h-32 flex items-center justify-center mb-3" aria-hidden="true">
          {/* Concentric Expanding Scent Waves */}
          {rings.map((ringIdx) => (
            <span
              key={ringIdx}
              className="absolute rounded-full border animate-conc-ring pointer-events-none"
              style={{
                width: `${68 + ringIdx * 14}px`,
                height: `${68 + ringIdx * 14}px`,
                borderColor: theme.ringColor,
                borderWidth: concentration.intensity === 4 ? '2px' : '1.5px',
                animationDelay: `${ringIdx * 170}ms`,
              }}
            />
          ))}

          {/* Atomized Essence Particles */}
          {particles.map((p) => (
            <span
              key={p.id}
              className="absolute rounded-full animate-conc-particle pointer-events-none"
              style={
                {
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor: p.altColor ? '#5de3ff' : theme.dropletColor,
                  boxShadow: `0 0 10px ${p.altColor ? '#5de3ff' : theme.dropletColor}`,
                  '--tx': `${p.tx}px`,
                  '--ty': `${p.ty}px`,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            />
          ))}

          {/* Center Fragrance Essence Emblem */}
          <div className="relative z-10 w-18 h-18 rounded-full bg-[#212126] border border-white/15 shadow-clerk-dark-elevated flex flex-col items-center justify-center animate-conc-core">
            {concentration.intensity === 4 ? (
              <Sparkles className="w-6 h-6" style={{ color: theme.accentText }} strokeWidth={1.75} />
            ) : (
              <Droplets className="w-6 h-6" style={{ color: theme.accentText }} strokeWidth={1.75} />
            )}
            <span
              className="font-mono text-[10px] font-bold tracking-[0.04em] mt-0.5 tabular-nums"
              style={{ color: theme.accentText }}
            >
              {concentration.longevity}
            </span>
          </div>
        </div>

        {/* Typography & Concentration Telemetry */}
        <div className="relative z-10 space-y-1.5">
          <div
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em]"
            style={{ color: theme.accentText }}
          >
            {theme.percentageLabel} · Nivel {concentration.intensity}/4
          </div>
          <h3 className="text-2xl font-bold text-white tracking-[-0.025em] leading-tight">
            {concentration.label}
          </h3>
          <p className="text-sm font-medium text-white/90">{theme.tagline}</p>
          <p className="text-xs text-[#9394a1]">{theme.projection}</p>
        </div>

        {/* Animated Intensity Fill Bar */}
        <div className="relative z-10 mt-5 space-y-1.5">
          <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full animate-conc-bar origin-left"
              style={{
                width: `${fillPercent}%`,
                background: theme.barGradient,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#9394a1] font-mono tabular-nums">
            <span>Duración en piel</span>
            <span className="text-white font-semibold">{concentration.longevity}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
