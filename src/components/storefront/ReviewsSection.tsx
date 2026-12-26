import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  MessageSquarePlus,
  Search,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { searchAromasOnDemand } from '../../lib/aromaSearchCache';
import { submitCustomerReview } from '../../lib/storeService';
import type { Aroma, Review } from '../../types';

interface ReviewsSectionProps {
  reviews: Review[];
  onNotify: (msg: string) => void;
}

function formatReviewDate(createdAt: Review['createdAt']): string {
  if (!createdAt) return 'Reciente';
  let date: Date;
  if (createdAt instanceof Date) {
    date = createdAt;
  } else if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    date = new Date(createdAt.seconds * 1000);
  } else {
    return 'Reciente';
  }
  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ReviewsSection({ reviews, onNotify }: ReviewsSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [authorName, setAuthorName] = useState('');
  const [orderFolio, setOrderFolio] = useState('');
  const [aromaName, setAromaName] = useState('');
  const [aromaSuggestions, setAromaSuggestions] = useState<Aroma[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const [reviewQuery, setReviewQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<'all' | 5 | 4>('all');
  const [visibleCount, setVisibleCount] = useState(9);

  // Lazy autocomplete: only query up to 12 aromas when form is open and user typed >= 2 chars
  useEffect(() => {
    const q = aromaName.trim();
    if (!formOpen || q.length < 2) {
      setAromaSuggestions([]);
      return;
    }
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => {
      searchAromasOnDemand(
        { q, onlyAvailable: false, includeFacets: false, page: 1, limit: 12 },
        controller.signal
      )
        .then((res) => {
          if (active) setAromaSuggestions(res.items);
        })
        .catch(() => {
          // Ignore abort/network errors for optional autocomplete
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [formOpen, aromaName]);

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 5), 0);
    const avg = sum / reviews.length;
    if (avg >= 5) return '5.0';
    return (Math.floor(avg * 10) / 10).toFixed(1);
  }, [reviews]);

  const ratingCounts = useMemo(
    () => ({
      all: reviews.length,
      five: reviews.filter((r) => r.rating === 5).length,
      four: reviews.filter((r) => r.rating === 4).length,
    }),
    [reviews]
  );

  const filteredReviews = useMemo(() => {
    const q = reviewQuery.trim().toLowerCase();
    return reviews.filter((rev) => {
      if (ratingFilter !== 'all' && rev.rating !== ratingFilter) return false;
      if (!q) return true;
      return (
        rev.aromaName.toLowerCase().includes(q) ||
        rev.authorName.toLowerCase().includes(q) ||
        rev.comment.toLowerCase().includes(q)
      );
    });
  }, [reviews, reviewQuery, ratingFilter]);

  const displayedReviews = useMemo(
    () => filteredReviews.slice(0, visibleCount),
    [filteredReviews, visibleCount]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = authorName.trim();
    const cleanComment = comment.trim();

    if (cleanName.length < 2) {
      setError('Por favor escribe tu nombre (mínimo 2 caracteres).');
      return;
    }
    if (cleanComment.length < 10) {
      setError('Cuéntanos un poco más en tu reseña (mínimo 10 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      await submitCustomerReview({
        authorName: cleanName,
        orderFolio: orderFolio.trim(),
        aromaName: aromaName.trim(),
        rating,
        comment: cleanComment,
      });
      setSubmitted(true);
      setAuthorName('');
      setOrderFolio('');
      setAromaName('');
      setRating(5);
      setComment('');
      onNotify('¡Gracias! Tu reseña ha sido enviada');
    } catch (err) {
      console.error(err);
      setError('No se pudo enviar tu reseña en este momento. Inténtalo nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="resenas"
      className="bg-[#161412] text-white min-h-[calc(100vh-140px)] py-10 sm:py-14 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4B47A] mb-2">
              Comunidad Aion
            </span>
            <h1 className="font-serif text-3xl sm:text-[42px] font-semibold text-white tracking-[-0.015em] leading-[1.08]">
              Reseñas de clientes
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#A3A3A3] mt-2">
              {averageRating ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white tabular-nums">
                    <Star className="w-4 h-4 fill-[#D4B47A] text-[#D4B47A]" />
                    {averageRating} / 5.0
                  </span>
                  <span className="text-[#555555]" aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {reviews.length}{' '}
                    {reviews.length === 1 ? 'opinión de clientes' : 'opiniones de clientes'}
                  </span>
                </>
              ) : (
                <span>Comparte tu experiencia con nuestras fragancias</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setFormOpen((v) => !v);
            }}
            className="min-h-[42px] px-4 py-2.5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            {formOpen ? (
              <>
                <X className="w-4 h-4" />
                <span>Cerrar formulario</span>
              </>
            ) : (
              <>
                <MessageSquarePlus className="w-4 h-4" />
                <span>Dejar una reseña</span>
              </>
            )}
          </button>
        </div>

        {/* Review Submission Card */}
        {formOpen && (
          <div className="bg-white text-[#161412] rounded-[16px] shadow-boutique-deep p-5 sm:p-7 mb-10 max-w-2xl border border-[#E5E5E5]">
            {submitted ? (
              <div className="py-5 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#8C6A3B] mx-auto" strokeWidth={1.6} />
                <h3 className="font-serif text-2xl font-semibold text-[#161412]">
                  ¡Gracias por compartir tu opinión!
                </h3>
                <p className="text-sm text-[#555555] max-w-md mx-auto leading-relaxed">
                  Tu experiencia con Aion Parfum ayuda a nuestra comunidad a descubrir su próximo aroma favorito.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setFormOpen(false);
                  }}
                  className="min-h-[40px] px-5 py-2 bg-white border border-[#E5E5E5] hover:border-[#BDBDBD] rounded-[8px] text-sm font-medium text-[#161412] cursor-pointer"
                >
                  Listo
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h3 className="font-serif text-2xl font-semibold text-[#161412]">
                    Cuéntanos tu experiencia
                  </h3>
                  <p className="text-xs text-[#555555] mt-0.5">
                    Tu opinión ayuda a otros clientes a elegir su próxima fragancia.
                  </p>
                </div>

                {/* Star Rating Selector */}
                <div>
                  <label className="block text-xs font-medium text-[#161412] mb-1.5">
                    Calificación *
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
                        className="w-10 h-10 rounded-[8px] flex items-center justify-center hover:bg-[#F7F7F7] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 transition-colors ${
                            star <= rating
                              ? 'fill-[#B58943] text-[#B58943]'
                              : 'text-[#D4D4D4]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-medium text-[#555555] ml-2 tabular-nums">
                      {rating} / 5
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#161412] mb-1">
                      Tu nombre *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Ej. Valeria R."
                      className="w-full min-h-[42px] px-3 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#161412] mb-1">
                      Folio de pedido (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={orderFolio}
                      onChange={(e) => setOrderFolio(e.target.value.toUpperCase())}
                      placeholder="Ej. AION-2612-XXXX"
                      className="w-full min-h-[42px] px-3 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm font-mono uppercase text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                    />
                    <p className="text-[11px] text-[#737373] mt-1">
                      Agrega tu folio para mostrar el sello de Compra Verificada (el folio es privado).
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#161412] mb-1">
                    Aroma o producto probado (opcional)
                  </label>
                  <input
                    type="text"
                    list="aion-review-aromas"
                    maxLength={120}
                    value={aromaName}
                    onChange={(e) => setAromaName(e.target.value)}
                    placeholder="Ej. 9 PM, Baccarat Rouge, Crema Corporal..."
                    className="w-full min-h-[42px] px-3 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                  />
                  <datalist id="aion-review-aromas">
                    {aromaSuggestions.map((a) => (
                      <option key={a.id} value={a.nombre} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#161412] mb-1">
                    Tu reseña *
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="¿Qué te pareció la fijación, proyección, empaque o atención?"
                    className="w-full px-3 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white resize-none"
                  />
                  <div className="text-[11px] text-[#737373] text-right mt-1 tabular-nums">
                    {comment.length} / 600
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#555555] hover:text-[#161412] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[42px] px-5 py-2 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{submitting ? 'Enviando...' : 'Enviar reseña'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Approved Reviews List */}
        {reviews.length === 0 ? (
          <div className="bg-[#1E1A16] bg-atelier-dark-radial rounded-[16px] shadow-boutique-dark p-8 sm:p-10 text-left sm:flex sm:items-center sm:justify-between gap-6">
            <div>
              <p className="font-serif text-2xl font-semibold text-white mb-1">
                Sé el primero en dejar tu reseña
              </p>
              <p className="text-sm text-[#A3A3A3] max-w-lg leading-relaxed">
                ¿Ya probaste tu fragancia Aion Parfum? Comparte tu experiencia sobre la estela, fijación y presentación.
              </p>
            </div>
            {!formOpen && (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="mt-4 sm:mt-0 min-h-[42px] px-5 py-2 bg-[#2B251F] hover:bg-[#383028] text-white text-sm font-medium rounded-[8px] shadow-boutique-dark-elevated shrink-0 cursor-pointer transition-colors"
              >
                Escribir reseña
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Compact Filter & Search Bar */}
            {reviews.length > 6 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'all' as const, label: `Todas (${ratingCounts.all})` },
                      { id: 5 as const, label: `5 ★ (${ratingCounts.five})` },
                      ...(ratingCounts.four > 0
                        ? [{ id: 4 as const, label: `4 ★ (${ratingCounts.four})` }]
                        : []),
                    ] as const
                  ).map((btn) => {
                    const active = ratingFilter === btn.id;
                    return (
                      <button
                        key={String(btn.id)}
                        type="button"
                        onClick={() => {
                          setRatingFilter(btn.id);
                          setVisibleCount(9);
                        }}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#8C6A3B] text-white'
                            : 'bg-white/[0.06] text-[#C5C5C5] hover:bg-white/[0.12] hover:text-white'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#8F8F8F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={reviewQuery}
                    onChange={(e) => {
                      setReviewQuery(e.target.value);
                      setVisibleCount(9);
                    }}
                    placeholder="Buscar perfume o reseña..."
                    className="w-full min-h-[38px] pl-9 pr-8 py-1.5 bg-white/[0.06] border border-white/10 rounded-[8px] text-base sm:text-xs text-white placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#D4B47A] focus:bg-white/[0.09] transition-colors"
                  />
                  {reviewQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewQuery('');
                        setVisibleCount(9);
                      }}
                      aria-label="Limpiar búsqueda de reseñas"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#A3A3A3] hover:text-white cursor-pointer p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {displayedReviews.length === 0 ? (
              <div className="bg-[#1E1A16] rounded-[16px] border border-white/10 p-8 text-center">
                <p className="text-sm text-white font-medium">
                  No encontramos reseñas que coincidan con &ldquo;{reviewQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReviewQuery('');
                    setRatingFilter('all');
                    setVisibleCount(9);
                  }}
                  className="mt-3 text-xs font-medium text-[#D4B47A] hover:underline cursor-pointer"
                >
                  Ver todas las reseñas
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {displayedReviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="bg-[#1E1A16] bg-atelier-dark-radial rounded-[16px] shadow-boutique-dark p-6 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div
                            className="flex items-center gap-0.5"
                            aria-label={`${rev.rating} de 5 estrellas`}
                          >
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-4 h-4 ${
                                  star <= rev.rating
                                    ? 'fill-[#D4B47A] text-[#D4B47A]'
                                    : 'text-[#3A332C]'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-[#8E8579] tabular-nums">
                            {formatReviewDate(rev.createdAt)}
                          </span>
                        </div>

                        <p className="text-sm text-[#EFEAE2] leading-relaxed whitespace-pre-line">
                          &ldquo;{rev.comment}&rdquo;
                        </p>
                      </div>

                      <div className="pt-4 border-t border-white/8 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{rev.authorName}</div>
                          {rev.aromaName && (
                            <div className="text-xs text-[#A3A3A3] truncate mt-0.5">
                              {rev.aromaName}
                            </div>
                          )}
                        </div>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D4B47A] shrink-0">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Verificada</span>
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                {/* Pagination Controls */}
                {filteredReviews.length > 9 && (
                  <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <span className="text-xs text-[#A3A3A3] tabular-nums">
                      Mostrando {displayedReviews.length} de {filteredReviews.length} reseñas
                    </span>
                    <div className="flex items-center gap-2.5">
                      {displayedReviews.length < filteredReviews.length && (
                        <button
                          type="button"
                          onClick={() => setVisibleCount((c) => c + 12)}
                          className="min-h-[40px] px-5 py-2 bg-[#2B251F] hover:bg-[#383028] border border-white/10 text-white text-xs sm:text-sm font-medium rounded-[8px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>
                            Ver más reseñas ({filteredReviews.length - displayedReviews.length} restantes)
                          </span>
                          <ChevronDown className="w-4 h-4 text-[#D4B47A]" />
                        </button>
                      )}
                      {visibleCount > 9 && (
                        <button
                          type="button"
                          onClick={() => setVisibleCount(9)}
                          className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#A3A3A3] hover:text-white cursor-pointer"
                        >
                          Ver menos
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
