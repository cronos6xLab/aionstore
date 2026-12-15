import { useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatMXN } from '../../lib/pricing';
import { deleteReview, moderateReview } from '../../lib/storeService';
import type { Order, Review, ReviewStatus } from '../../types';

interface ReviewsModuleProps {
  reviews: Review[];
  orders: Order[];
  loading: boolean;
  onNotify: (msg: string) => void;
}

type ReviewFilter = 'pending' | 'approved' | 'rejected' | 'all';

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
  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_BADGES: Record<ReviewStatus, { label: string; style: string }> = {
  pending: {
    label: 'Pendiente de revisión',
    style: 'text-[#b45309] bg-[#fffbeb] border-[#fde68a]',
  },
  approved: {
    label: 'Publicada',
    style: 'text-[#15803d] bg-[#f0fdf4] border-[#bbf7d0]',
  },
  rejected: {
    label: 'Rechazada / Oculta',
    style: 'text-[#b91c1c] bg-[#fef2f2] border-[#fecaca]',
  },
};

export function ReviewsModule({
  reviews,
  orders,
  loading,
  onNotify,
}: ReviewsModuleProps) {
  const [filter, setFilter] = useState<ReviewFilter>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const ordersByFolio = useMemo(() => {
    const map = new Map<string, Order>();
    orders.forEach((o) => {
      if (o.folio) map.set(o.folio.trim().toUpperCase(), o);
    });
    return map;
  }, [orders]);

  const counts = useMemo(() => {
    return {
      pending: reviews.filter((r) => r.status === 'pending').length,
      approved: reviews.filter((r) => r.status === 'approved').length,
      rejected: reviews.filter((r) => r.status === 'rejected').length,
      all: reviews.length,
    };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (filter === 'all') return reviews;
    return reviews.filter((r) => r.status === filter);
  }, [reviews, filter]);

  const handleModerate = async (
    review: Review,
    status: ReviewStatus,
    verifiedPurchase: boolean
  ) => {
    setBusyId(review.id);
    try {
      await moderateReview(review.id, status, verifiedPurchase);
      const label =
        status === 'approved'
          ? verifiedPurchase
            ? 'Reseña publicada como compra verificada'
            : 'Reseña publicada en la tienda'
          : status === 'rejected'
          ? 'Reseña ocultada'
          : 'Reseña marcada como pendiente';
      onNotify(label);
    } catch (err) {
      console.error(err);
      onNotify('No se pudo actualizar la reseña');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (reviewId: string) => {
    setBusyId(reviewId);
    try {
      await deleteReview(reviewId);
      setConfirmDeleteId(null);
      onNotify('Reseña eliminada permanentemente');
    } catch (err) {
      console.error(err);
      onNotify('Error al eliminar la reseña');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Cards */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#66615a] mb-1">Por verificar</div>
          <div className="font-mono text-2xl font-semibold text-[#b45309] tabular-nums">
            {counts.pending}
          </div>
          <div className="text-[11px] text-[#66615a] mt-1 hidden sm:block">
            Esperando aprobación
          </div>
        </div>
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#66615a] mb-1">Publicadas</div>
          <div className="font-mono text-2xl font-semibold text-[#15803d] tabular-nums">
            {counts.approved}
          </div>
          <div className="text-[11px] text-[#66615a] mt-1 hidden sm:block">
            Visibles en la tienda
          </div>
        </div>
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#66615a] mb-1">Rechazadas</div>
          <div className="font-mono text-2xl font-semibold text-[#66615a] tabular-nums">
            {counts.rejected}
          </div>
          <div className="text-[11px] text-[#66615a] mt-1 hidden sm:block">
            No visibles al público
          </div>
        </div>
      </div>

      {/* Filter Bar & Review Moderation List */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#e8e2d8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'pending', label: `Pendientes (${counts.pending})` },
                { id: 'approved', label: `Publicadas (${counts.approved})` },
                { id: 'rejected', label: `Rechazadas (${counts.rejected})` },
                { id: 'all', label: `Todas (${counts.all})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#111111] text-white'
                    : 'text-[#66615a] hover:bg-[#f5f2ec]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-[#66615a] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Cargando reseñas...</span>
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-[#111111] mb-1">
              {filter === 'pending'
                ? 'No hay reseñas pendientes por revisar'
                : 'No hay reseñas en esta categoría'}
            </p>
            <p className="text-xs text-[#66615a]">
              Cuando un cliente envíe una reseña desde la tienda, aparecerá aquí para que verifiques su autenticidad antes de publicarla.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#f0ebe2]">
            {filteredReviews.map((review) => {
              const matchedOrder = review.orderFolio
                ? ordersByFolio.get(review.orderFolio.trim().toUpperCase())
                : undefined;
              const badge = STATUS_BADGES[review.status] || STATUS_BADGES.pending;
              const isBusy = busyId === review.id;

              return (
                <div key={review.id} className="p-5 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#111111]">
                          {review.authorName}
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                        {review.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803d]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Compra verificada
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#66615a]">
                        <span className="inline-flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= review.rating
                                  ? 'fill-[#b8975a] text-[#b8975a]'
                                  : 'text-[#e2dcd1]'
                              }`}
                            />
                          ))}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatReviewDate(review.createdAt)}
                        </span>
                        {review.aromaName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Producto: {review.aromaName}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Automatic Order Cross-Verification Box */}
                    {review.orderFolio ? (
                      matchedOrder ? (
                        <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-lg px-3 py-2 text-xs shrink-0">
                          <div className="font-medium text-[#15803d] inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Folio encontrado: {matchedOrder.folio}</span>
                          </div>
                          <div className="text-[11px] text-[#166534] mt-0.5 tabular-nums">
                            {matchedOrder.customerName} · {formatMXN(matchedOrder.total)} ({matchedOrder.status})
                          </div>
                        </div>
                      ) : (
                        <div className="bg-[#fffbeb] border border-[#fde68a] rounded-lg px-3 py-2 text-xs shrink-0">
                          <div className="font-medium text-[#b45309]">
                            Folio ingresado: <span className="font-mono">{review.orderFolio}</span>
                          </div>
                          <div className="text-[11px] text-[#92400e] mt-0.5">
                            No coincide con un pedido registrado
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="text-[11px] text-[#66615a] shrink-0">
                        Sin folio de pedido
                      </div>
                    )}
                  </div>

                  <p className="text-sm text-[#111111] bg-[#fcfaf7] border border-[#efeae2] rounded-xl p-3.5 leading-relaxed">
                    &ldquo;{review.comment}&rdquo;
                  </p>

                  {/* Moderation Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {review.status !== 'approved' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(review, 'approved', true)}
                            className="px-3.5 py-2 bg-[#111111] hover:bg-[#2a2a2a] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#d4b483]" />
                            <span>Aprobar verificada</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(review, 'approved', false)}
                            className="px-3.5 py-2 border border-[#111111] text-[#111111] hover:bg-[#f5f2ec] text-xs font-medium rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Publicar</span>
                          </button>
                        </>
                      )}

                      {review.status === 'approved' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleModerate(review, 'approved', !review.verifiedPurchase)
                          }
                          className="px-3 py-2 border border-[#e8e2d8] text-[#111111] hover:bg-[#f5f2ec] text-xs font-medium rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {review.verifiedPurchase
                              ? 'Quitar sello verificada'
                              : 'Marcar verificada'}
                          </span>
                        </button>
                      )}

                      {review.status !== 'rejected' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleModerate(review, 'rejected', false)}
                          className="px-3 py-2 border border-[#e8e2d8] text-[#66615a] hover:text-[#b91c1c] hover:border-[#fecaca] text-xs font-medium rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{review.status === 'approved' ? 'Ocultar' : 'Rechazar'}</span>
                        </button>
                      )}
                    </div>

                    {confirmDeleteId === review.id ? (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-[#b91c1c]">¿Eliminar?</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-[#66615a] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(review.id)}
                          className="px-2.5 py-1 bg-[#b91c1c] text-white rounded font-medium cursor-pointer"
                        >
                          Sí, borrar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(review.id)}
                        className="px-2.5 py-2 text-xs text-[#66615a] hover:text-[#b91c1c] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
