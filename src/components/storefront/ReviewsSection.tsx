import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, MessageSquarePlus, ShieldCheck, Star, X } from 'lucide-react';
import { submitCustomerReview } from '../../lib/storeService';
import type { Aroma, Review } from '../../types';

interface ReviewsSectionProps {
  reviews: Review[];
  aromas: Aroma[];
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

export function ReviewsSection({ reviews, aromas, onNotify }: ReviewsSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [authorName, setAuthorName] = useState('');
  const [orderFolio, setOrderFolio] = useState('');
  const [aromaName, setAromaName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 5), 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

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
      className="bg-[#161412] text-[#FAF8F4] py-16 sm:py-20 px-4 sm:px-6 lg:px-8 scroll-mt-16"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4B47A] mb-2">
              Comunidad Aion
            </span>
            <h2 className="font-serif text-3xl sm:text-[42px] font-semibold text-white tracking-[-0.015em] leading-[1.08]">
              Reseñas de clientes
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#A9A094] mt-2">
              {averageRating ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white tabular-nums">
                    <Star className="w-4 h-4 fill-[#D4B47A] text-[#D4B47A]" />
                    {averageRating} / 5.0
                  </span>
                  <span className="text-[#5C564E]" aria-hidden="true">·</span>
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
          <div className="bg-white text-[#161412] rounded-[16px] shadow-boutique-deep p-5 sm:p-7 mb-10 max-w-2xl border border-[#E6DFD5]">
            {submitted ? (
              <div className="py-5 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#8C6A3B] mx-auto" strokeWidth={1.6} />
                <h3 className="font-serif text-2xl font-semibold text-[#161412]">
                  ¡Gracias por compartir tu opinión!
                </h3>
                <p className="text-sm text-[#5C564E] max-w-md mx-auto leading-relaxed">
                  Tu experiencia con Aion Parfum ayuda a nuestra comunidad a descubrir su próximo aroma favorito.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setFormOpen(false);
                  }}
                  className="min-h-[40px] px-5 py-2 bg-white border border-[#E6DFD5] hover:border-[#C5B9A7] rounded-[8px] text-sm font-medium text-[#161412] cursor-pointer"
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
                  <p className="text-xs text-[#5C564E] mt-0.5">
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
                        className="w-10 h-10 rounded-[8px] flex items-center justify-center hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 transition-colors ${
                            star <= rating
                              ? 'fill-[#B58943] text-[#B58943]'
                              : 'text-[#DDD4C6]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-medium text-[#5C564E] ml-2 tabular-nums">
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
                      className="w-full min-h-[42px] px-3 py-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#9D9488] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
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
                      className="w-full min-h-[42px] px-3 py-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-[8px] text-base sm:text-sm font-mono uppercase text-[#161412] placeholder:text-[#9D9488] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                    />
                    <p className="text-[11px] text-[#7D766C] mt-1">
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
                    className="w-full min-h-[42px] px-3 py-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#9D9488] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                  />
                  <datalist id="aion-review-aromas">
                    {aromas.map((a) => (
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
                    className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#9D9488] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white resize-none"
                  />
                  <div className="text-[11px] text-[#7D766C] text-right mt-1 tabular-nums">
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
                    className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#5C564E] hover:text-[#161412] cursor-pointer"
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
              <p className="text-sm text-[#A9A094] max-w-lg leading-relaxed">
                ¿Ya probaste tu fragancia Aion Parfum? Comparte tu experiencia sobre la estela, fijación y presentación.
              </p>
            </div>
            {!formOpen && (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="mt-4 sm:mt-0 min-h-[42px] px-5 py-2 bg-[#2B251F] hover:bg-[#383028] text-[#FAF8F4] text-sm font-medium rounded-[8px] shadow-boutique-dark-elevated shrink-0 cursor-pointer transition-colors"
              >
                Escribir reseña
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {reviews.map((rev) => (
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

                  <p className="text-sm text-[#EFEAE2] leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                </div>

                <div className="pt-4 border-t border-white/8 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{rev.authorName}</div>
                    {rev.aromaName && (
                      <div className="text-xs text-[#A9A094] truncate mt-0.5">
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
        )}
      </div>
    </section>
  );
}
