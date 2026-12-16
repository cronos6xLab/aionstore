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
      className="bg-[#faf8fd] py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-[#eaebee]"
    >
      <div className="max-w-[1200px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-sm font-medium text-[#666666] mb-1">
              Comunidad Aion
            </p>
            <h2 className="text-3xl sm:text-[34px] font-bold text-[#000000] tracking-tight leading-[1.2]">
              Reseñas de clientes
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#666666] mt-1.5">
              {averageRating ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#000000] tabular-nums">
                    <Star className="w-4 h-4 fill-[#121212] text-[#121212]" />
                    {averageRating} / 5.0
                  </span>
                  <span className="text-[#999999]" aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {reviews.length} {reviews.length === 1 ? 'opinión de clientes' : 'opiniones de clientes'}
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
            className="min-h-[44px] px-5 py-2.5 bg-[#121212] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn hover:bg-[#292929] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 self-start sm:self-auto cursor-pointer whitespace-nowrap"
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

        {/* Review Submission Form */}
        {formOpen && (
          <div className="bg-white rounded-[8px] shadow-pixso-card p-5 sm:p-7 mb-8 max-w-2xl">
            {submitted ? (
              <div className="py-5 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#121212] mx-auto" strokeWidth={1.6} />
                <h3 className="text-2xl font-semibold text-[#000000] tracking-tight">
                  ¡Gracias por compartir tu opinión!
                </h3>
                <p className="text-sm text-[#666666] max-w-md mx-auto leading-relaxed">
                  Tu experiencia con Aion Perfumes ayuda a nuestra comunidad a descubrir su próximo aroma favorito.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setFormOpen(false);
                  }}
                  className="min-h-[44px] px-5 py-2.5 bg-white border border-[#eaebee] hover:border-[#999999] rounded-[12px] text-sm font-medium text-[#000000] shadow-pixso-outline cursor-pointer"
                >
                  Listo
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h3 className="text-xl font-semibold text-[#000000] tracking-tight">
                    Cuéntanos tu experiencia
                  </h3>
                  <p className="text-sm text-[#666666] mt-0.5">
                    Tu opinión ayuda a otros clientes a elegir su próxima fragancia.
                  </p>
                </div>

                {/* Star Rating Selector */}
                <div>
                  <label className="block text-sm font-medium text-[#000000] mb-1.5">
                    Calificación *
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
                        className="w-11 h-11 rounded-[8px] flex items-center justify-center hover:bg-[#f9f9fa] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 transition-colors ${
                            star <= rating
                              ? 'fill-[#121212] text-[#121212]'
                              : 'text-[#eaebee]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-sm text-[#666666] ml-2 tabular-nums">
                      {rating} de 5
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-[#000000] mb-1">
                      Tu nombre *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Ej. Valeria R."
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] text-base sm:text-sm text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#000000] mb-1">
                      Folio de pedido (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={orderFolio}
                      onChange={(e) => setOrderFolio(e.target.value.toUpperCase())}
                      placeholder="Ej. AION-2612-XXXX"
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] text-base sm:text-sm font-mono uppercase text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212] focus:bg-white"
                    />
                    <p className="text-xs text-[#808080] mt-1">
                      Opcional · Nunca se muestra en público.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#000000] mb-1">
                    Aroma o producto probado (opcional)
                  </label>
                  <input
                    type="text"
                    list="aion-review-aromas"
                    maxLength={120}
                    value={aromaName}
                    onChange={(e) => setAromaName(e.target.value)}
                    placeholder="Ej. 9 PM, Baccarat Rouge, Crema Corporal..."
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] text-base sm:text-sm text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212] focus:bg-white"
                  />
                  <datalist id="aion-review-aromas">
                    {aromas.map((a) => (
                      <option key={a.id} value={a.nombre} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#000000] mb-1">
                    Tu reseña *
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="¿Qué te pareció la fijación, proyección, empaque o atención?"
                    className="w-full px-3.5 py-2.5 bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] text-base sm:text-sm text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212] focus:bg-white resize-none"
                  />
                  <div className="text-xs text-[#808080] text-right mt-1 tabular-nums">
                    {comment.length} / 600
                  </div>
                </div>

                {error && (
                  <p className="text-sm text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="min-h-[44px] px-4 py-2 text-sm text-[#666666] hover:text-[#000000] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[46px] px-6 py-2.5 bg-[#121212] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn hover:bg-[#292929] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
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
          <div className="bg-white rounded-[8px] shadow-pixso-card p-8 sm:p-10 text-left sm:flex sm:items-center sm:justify-between gap-6">
            <div>
              <p className="text-xl font-semibold text-[#000000] mb-1">
                Sé el primero en dejar tu reseña
              </p>
              <p className="text-sm text-[#666666] max-w-lg leading-relaxed">
                ¿Ya probaste tu fragancia Aion Perfumes? Comparte tu experiencia con otros clientes.
              </p>
            </div>
            {!formOpen && (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="mt-4 sm:mt-0 min-h-[44px] px-5 py-2.5 bg-white border border-[#eaebee] hover:border-[#999999] text-[#000000] text-sm font-medium rounded-[12px] shadow-pixso-outline shrink-0 cursor-pointer"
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
                className="bg-white rounded-[8px] shadow-pixso-card p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-0.5" aria-label={`${rev.rating} de 5 estrellas`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= rev.rating
                              ? 'fill-[#121212] text-[#121212]'
                              : 'text-[#eaebee]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs text-[#808080] tabular-nums">
                      {formatReviewDate(rev.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm text-[#333333] leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[#eaebee] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#000000] truncate">
                      {rev.authorName}
                    </div>
                    {rev.aromaName && (
                      <div className="text-xs text-[#666666] truncate mt-0.5">
                        {rev.aromaName}
                      </div>
                    )}
                  </div>
                  {rev.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Compra verificada</span>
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
