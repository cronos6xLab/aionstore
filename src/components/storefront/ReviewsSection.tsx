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
      onNotify('Reseña enviada para verificación');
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
      className="border-t border-[#e8e2d8] bg-[#f8f5ef] py-10 sm:py-14 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] sm:text-xs uppercase tracking-[0.2em] text-[#97783f] font-medium mb-1.5">
              Comunidad Aion
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#111111]">
              Reseñas de clientes
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#66615a] mt-1.5">
              {averageRating ? (
                <>
                  <span className="inline-flex items-center gap-1 font-medium text-[#111111] tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#b8975a] text-[#b8975a]" />
                    {averageRating} / 5.0
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {reviews.length} {reviews.length === 1 ? 'opinión verificada' : 'opiniones verificadas'}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              ) : null}
              <span>Todas las reseñas son revisadas antes de publicarse</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setFormOpen((v) => !v);
            }}
            className="min-h-[44px] px-5 py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-xl hover:bg-[#2a2a2a] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 self-start sm:self-auto cursor-pointer whitespace-nowrap"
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
          <div className="bg-white border border-[#e8e2d8] rounded-2xl p-5 sm:p-7 mb-8 max-w-2xl">
            {submitted ? (
              <div className="py-4 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#166534] mx-auto" strokeWidth={1.6} />
                <h3 className="font-serif text-2xl text-[#111111]">
                  Gracias por compartir tu opinión
                </h3>
                <p className="text-xs sm:text-sm text-[#66615a] max-w-md mx-auto leading-relaxed">
                  Tu reseña fue recibida y enviada a nuestro equipo para verificar su autenticidad. Aparecerá publicada aquí en cuanto sea aprobada.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setFormOpen(false);
                  }}
                  className="min-h-[44px] px-5 py-2.5 border border-[#e8e2d8] rounded-xl text-xs font-medium text-[#111111] hover:bg-[#f5f2ec] cursor-pointer"
                >
                  Listo
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h3 className="font-serif text-2xl text-[#111111]">
                    Cuéntanos tu experiencia
                  </h3>
                  <p className="text-xs text-[#66615a] mt-0.5">
                    Revisamos cada comentario antes de publicarlo para garantizar opiniones reales.
                  </p>
                </div>

                {/* Star Rating Selector */}
                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1.5">
                    Calificación *
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
                        className="w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#f5f2ec] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 transition-colors ${
                            star <= rating
                              ? 'fill-[#b8975a] text-[#b8975a]'
                              : 'text-[#d5cfc5]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs text-[#66615a] ml-2 tabular-nums">
                      {rating} de 5
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#111111] mb-1">
                      Tu nombre *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Ej. Valeria R."
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111111] mb-1">
                      Folio de pedido (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={orderFolio}
                      onChange={(e) => setOrderFolio(e.target.value.toUpperCase())}
                      placeholder="Ej. AION-2612-XXXX"
                      className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm font-mono uppercase focus:outline-none focus:border-[#111111] focus:bg-white"
                    />
                    <p className="text-[11px] text-[#66615a] mt-1">
                      Solo visible para verificación interna; nunca se muestra en público.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Aroma o producto probado (opcional)
                  </label>
                  <input
                    type="text"
                    list="aion-review-aromas"
                    maxLength={120}
                    value={aromaName}
                    onChange={(e) => setAromaName(e.target.value)}
                    placeholder="Ej. 9 PM, Baccarat Rouge, Crema Corporal..."
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                  <datalist id="aion-review-aromas">
                    {aromas.map((a) => (
                      <option key={a.id} value={a.nombre} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Tu reseña *
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="¿Qué te pareció la fijación, proyección, empaque o atención?"
                    className="w-full px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white resize-none"
                  />
                  <div className="text-[11px] text-[#66615a] text-right mt-1 tabular-nums">
                    {comment.length} / 600
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="min-h-[44px] px-4 py-2 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[46px] px-6 py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-xl hover:bg-[#2a2a2a] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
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
          <div className="bg-white border border-[#e8e2d8] rounded-2xl p-8 sm:p-10 text-center">
            <p className="font-serif text-2xl text-[#111111] mb-1.5">
              Sé el primero en dejar tu reseña
            </p>
            <p className="text-xs sm:text-sm text-[#66615a] max-w-md mx-auto">
              ¿Ya probaste tu fragancia Aion Perfumes? Comparte tu experiencia con otros clientes. Cada reseña se revisa antes de publicarse.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-white border border-[#e8e2d8] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-0.5" aria-label={`${rev.rating} de 5 estrellas`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= rev.rating
                              ? 'fill-[#b8975a] text-[#b8975a]'
                              : 'text-[#e5dfd4]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-[#66615a] tabular-nums">
                      {formatReviewDate(rev.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm text-[#111111] leading-relaxed">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                </div>

                <div className="pt-3 border-t border-[#f0ebe2] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[#111111] truncate">
                      {rev.authorName}
                    </div>
                    {rev.aromaName && (
                      <div className="text-[11px] text-[#66615a] truncate">
                        {rev.aromaName}
                      </div>
                    )}
                  </div>
                  {rev.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#166534] shrink-0">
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
