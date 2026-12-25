import { useMemo } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { formatMXN } from '../../lib/pricing';
import type { Aroma, Review, StoreConfig } from '../../types';
import { SafeImage } from '../SafeImage';

interface StorefrontHomeProps {
  config: StoreConfig;
  configLoaded: boolean;
  aromas: Aroma[];
  aromasLoaded: boolean;
  approvedReviews: Review[];
  onStartConfigure: () => void;
  onOpenBodyCare: () => void;
  onOpenReviews: () => void;
}

export function StorefrontHome({
  config,
  configLoaded,
  aromas,
  aromasLoaded,
  approvedReviews,
  onStartConfigure,
  onOpenBodyCare,
  onOpenReviews,
}: StorefrontHomeProps) {
  const availableAromasCount = useMemo(
    () => aromas.filter((a) => a.available).length,
    [aromas]
  );

  const reviewsAverage = useMemo(() => {
    if (approvedReviews.length === 0) return null;
    const sum = approvedReviews.reduce((acc, r) => acc + (r.rating || 5), 0);
    const avg = sum / approvedReviews.length;
    if (avg >= 5) return '5.0';
    return (Math.floor(avg * 10) / 10).toFixed(1);
  }, [approvedReviews]);

  return (
    <div className="bg-white">
      {/* Editorial Hero Showcase */}
      <section className="bg-atelier-halo border-b border-[#E5E5E5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-14 lg:pt-20 pb-10 sm:pb-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8C6A3B] mb-3">
                Perfumería Boutique · Alta Concentración
              </div>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] font-semibold text-[#161412] tracking-[-0.015em] leading-[1.04] text-balance mb-4">
                {config.heroTitle}
              </h1>
              <p className="text-[15px] sm:text-[17px] font-normal text-[#555555] leading-[1.6] max-w-xl mb-7">
                {config.heroSubtitle}. Diseña tu fragancia a medida eligiendo concentración, frasco y aroma — individual o en paquete con ahorro.
              </p>

              {/* Primary & Secondary Actions */}
              <div className="flex flex-wrap items-center gap-3 mb-7">
                <button
                  type="button"
                  onClick={onStartConfigure}
                  className="min-h-[46px] px-6 py-2.5 bg-[#161412] text-white text-sm font-medium rounded-[8px] shadow-boutique-card hover:bg-[#2B2621] active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>Configurar mi perfume</span>
                  <ArrowRight className="w-4 h-4 text-[#D4B47A]" />
                </button>
                <button
                  type="button"
                  onClick={onOpenBodyCare}
                  className="min-h-[46px] px-5 py-2.5 bg-white text-[#161412] border border-[#D4D4D4] hover:border-[#8C6A3B] hover:bg-[#F7F7F7] text-sm font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cuidado Corporal
                </button>
              </div>

              {/* Quiet Unboxed Metadata Strip */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-[#555555]">
                {reviewsAverage ? (
                  <button
                    type="button"
                    onClick={onOpenReviews}
                    className="text-[#161412] font-semibold inline-flex items-center gap-1 hover:text-[#8C6A3B] transition-colors cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5 fill-[#B58943] text-[#B58943]" />
                    <span className="tabular-nums">{reviewsAverage}</span>
                    <span className="font-normal text-[#555555]">
                      ({approvedReviews.length}{' '}
                      {approvedReviews.length === 1 ? 'reseña' : 'reseñas'})
                    </span>
                  </button>
                ) : (
                  <span className="text-[#161412] font-medium">
                    Concentraciones hasta 50%
                  </span>
                )}
                <span className="text-[#D4D4D4]" aria-hidden="true">·</span>
                <span>Envío gratis desde {formatMXN(config.freeShippingThreshold)}</span>
                <span className="text-[#D4D4D4]" aria-hidden="true">·</span>
                <span className="font-medium tabular-nums text-[#161412]">
                  {aromasLoaded
                    ? `${availableAromasCount} aromas disponibles`
                    : 'Catálogo completo disponible'}
                </span>
              </div>
            </div>

            {/* Right Obsidian Framed Showcase */}
            <div className="lg:col-span-6 flex">
              <div className="aspect-[16/10] lg:aspect-auto lg:min-h-[360px] w-full overflow-hidden rounded-[18px] bg-[#1B1815] bg-atelier-dark-radial p-2 shadow-boutique-dark">
                <div className="w-full h-full overflow-hidden rounded-[13px] bg-[#161412]">
                  {configLoaded ? (
                    <SafeImage
                      src={config.heroImage}
                      cacheKey={config.updatedAt}
                      alt={config.heroTitle}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full bg-[#24201C] animate-pulse"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Modular Quick Access Directory — Easy to expand with future shortcuts */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <button
            type="button"
            onClick={onStartConfigure}
            className="group text-left bg-white border border-[#E5E5E5] hover:border-[#8C6A3B] rounded-[14px] p-6 transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-4"
          >
            <div>
              <span className="text-xs font-medium text-[#8C6A3B] tabular-nums">01.</span>
              <h2 className="font-serif text-xl font-semibold text-[#161412] mt-1">
                Perfumes a medida
              </h2>
              <p className="text-sm text-[#555555] leading-relaxed mt-1.5">
                {aromasLoaded
                  ? `Elige tamaño, concentración (24% a 50%), frasco y selecciona entre ${availableAromasCount} aromas.`
                  : 'Elige tamaño, concentración (24% a 50%), frasco y selecciona tu fragancia favorita.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#161412] group-hover:text-[#8C6A3B] transition-colors">
              <span>Ir al configurador</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenBodyCare}
            className="group text-left bg-white border border-[#E5E5E5] hover:border-[#8C6A3B] rounded-[14px] p-6 transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-4"
          >
            <div>
              <span className="text-xs font-medium text-[#8C6A3B] tabular-nums">02.</span>
              <h2 className="font-serif text-xl font-semibold text-[#161412] mt-1">
                Cuidado Corporal
              </h2>
              <p className="text-sm text-[#555555] leading-relaxed mt-1.5">
                Complementa tu rutina con cremas, body mist y geles perfumados con tu aroma favorito.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#161412] group-hover:text-[#8C6A3B] transition-colors">
              <span>Explorar línea corporal</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenReviews}
            className="group text-left bg-white border border-[#E5E5E5] hover:border-[#8C6A3B] rounded-[14px] p-6 transition-all hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-4"
          >
            <div>
              <span className="text-xs font-medium text-[#8C6A3B] tabular-nums">03.</span>
              <h2 className="font-serif text-xl font-semibold text-[#161412] mt-1">
                Reseñas de clientes
              </h2>
              <p className="text-sm text-[#555555] leading-relaxed mt-1.5">
                {reviewsAverage
                  ? `Calificación de ${reviewsAverage} / 5.0 basada en ${approvedReviews.length} opiniones reales de nuestra comunidad.`
                  : 'Conoce la experiencia de quienes ya disfrutan nuestras fragancias de alta concentración.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#161412] group-hover:text-[#8C6A3B] transition-colors">
              <span>Ver reseñas</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
