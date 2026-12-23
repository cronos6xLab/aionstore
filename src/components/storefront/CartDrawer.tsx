import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { calculateCartTotals, formatMXN, getTotalCartUnits } from '../../lib/pricing';
import type { CartItem, PromoCode, StoreConfig } from '../../types';
import { SafeImage } from '../SafeImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  config: StoreConfig;
  appliedCoupon: PromoCode | null;
  onApplyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  onRemoveCoupon: () => void;
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onOpenBodyCare?: () => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  config,
  appliedCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOpenBodyCare,
  onProceedToCheckout,
}: CartDrawerProps) {
  const [expandedPromoIds, setExpandedPromoIds] = useState<Record<string, boolean>>({});
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const totals = calculateCartTotals(items, appliedCoupon, config);
  const totalUnits = getTotalCartUnits(items);

  const toggleExpand = (id: string) => {
    setExpandedPromoIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleClose = () => {
    setConfirmClear(false);
    onClose();
  };

  const handleCouponSubmit = async () => {
    if (applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError('');
    try {
      const res = await onApplyCoupon(couponInput);
      if (res.ok) {
        setCouponInput('');
        setCouponError('');
      } else {
        setCouponError(res.message);
      }
    } finally {
      setApplyingCoupon(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
      onClick={handleClose}
    >
      <aside
        className="w-full sm:max-w-md bg-white max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-[18px] sm:rounded-none sm:border-l border-t sm:border-t-0 border-[#E5E5E5] shadow-boutique-modal flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#D4D4D4]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#E5E5E5] flex items-center justify-between">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#161412] leading-tight">
              Tu carrito
            </h2>
            <p className="text-xs text-[#555555]">
              {totalUnits} {totalUnits === 1 ? 'unidad' : 'unidades'} seleccionadas
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar carrito"
            className="w-9 h-9 rounded-[8px] border border-[#E5E5E5] text-[#555555] hover:text-[#161412] hover:border-[#BDBDBD] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <div className="w-12 h-12 rounded-[12px] bg-[#F7F7F7] border border-[#E5E5E5] flex items-center justify-center mb-4">
                <ShoppingBag className="w-5 h-5 text-[#8C6A3B]" strokeWidth={1.6} />
              </div>
              <h3 className="font-serif text-xl font-semibold text-[#161412] mb-1">
                Tu carrito está vacío
              </h3>
              <p className="text-sm text-[#555555] max-w-xs leading-relaxed">
                Configura tu perfume o personaliza un producto de cuidado corporal para comenzar tu pedido.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFEFEF]">
              {items.map((item) => (
                <div key={item.id} className="py-4">
                  <div className="flex gap-3.5">
                    <div className="w-14 h-14 rounded-[10px] overflow-hidden bg-[#F7F7F7] border border-[#E5E5E5] shrink-0">
                      <SafeImage
                        src={
                          item.type === 'bodycare'
                            ? item.productImage
                            : item.modelImage
                        }
                        alt={
                          item.type === 'individual'
                            ? item.aromaNombre
                            : item.type === 'promo'
                            ? `Paquete ${item.volume}`
                            : item.productName
                        }
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      {item.type === 'individual' && (
                        <>
                          {item.aromaBrand && (
                            <div className="text-[11px] font-medium text-[#8C6A3B] truncate">
                              {item.aromaBrand}
                            </div>
                          )}
                          <div className="text-sm font-semibold text-[#161412] leading-snug">
                            {item.aromaNombre}
                          </div>
                          <div className="text-xs text-[#555555] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                            {item.withFeromonas ? ' · +Feromonas' : ''} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      {item.type === 'promo' && (
                        <>
                          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8C6A3B]">
                            Paquete {item.required}×{item.payFor} · {item.volume}
                          </div>
                          <div className="text-sm font-semibold text-[#161412] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#555555] hover:text-[#161412] underline cursor-pointer"
                          >
                            <span>Ver {item.aromas.length} aromas del paquete</span>
                            {expandedPromoIds[item.id] ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      )}

                      {item.type === 'bodycare' && (
                        <>
                          <div className="text-sm font-semibold text-[#161412]">
                            {item.productName}
                          </div>
                          <div className="text-xs text-[#555555] mt-0.5">
                            Aroma: {item.aromaNombre} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <span className="text-sm font-semibold text-[#161412] tabular-nums">
                          {formatMXN(item.total)}
                        </span>

                        <div className="flex items-center gap-2">
                          {item.type !== 'promo' && (
                            <div className="inline-flex items-center border border-[#E5E5E5] rounded-[8px] overflow-hidden bg-[#F7F7F7]">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, -1)}
                                aria-label="Reducir cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#161412] hover:bg-[#F0F0F0] transition-colors cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-semibold text-[#161412] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, 1)}
                                aria-label="Aumentar cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#161412] hover:bg-[#F0F0F0] transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label="Quitar del carrito"
                            className="min-h-[34px] px-2 inline-flex items-center gap-1 text-xs text-[#737373] hover:text-[#b91c1c] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Quitar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {item.type === 'promo' && expandedPromoIds[item.id] && (
                    <div className="mt-3 p-3 rounded-[10px] bg-[#F7F7F7] border border-[#E5E5E5] space-y-1.5">
                      {item.aromas.map((a) => (
                        <div
                          key={a.codigo}
                          className="flex justify-between text-xs text-[#555555]"
                        >
                          <span className="truncate pr-2">
                            <span className="font-medium text-[#161412]">{a.nombre}</span>
                            {a.withFeromonas ? ' (+Feromonas)' : ''}
                          </span>
                          <span className="font-semibold text-[#161412] shrink-0 tabular-nums">
                            ×{a.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#E5E5E5] bg-[#F7F7F7] px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5">
            {appliedCoupon ? (
              <div className="flex items-center justify-between text-xs bg-[#1B1815] text-white rounded-[10px] shadow-boutique-dark px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Tag className="w-3.5 h-3.5 shrink-0 text-[#D4B47A]" />
                  <strong className="shrink-0 font-mono">{appliedCoupon.code}</strong> ·{' '}
                  <span className="truncate text-[#C5C5C5]">{appliedCoupon.description}</span>
                </span>
                <button
                  type="button"
                  onClick={onRemoveCoupon}
                  className="underline font-medium cursor-pointer shrink-0 ml-2 py-1 text-white"
                >
                  Quitar
                </button>
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCouponSubmit();
                      }
                    }}
                    placeholder="Código de descuento"
                    maxLength={24}
                    className="flex-1 min-h-[40px] px-3 py-2 bg-white border border-[#E5E5E5] rounded-[8px] text-base sm:text-xs font-mono uppercase text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20"
                  />
                  <button
                    type="button"
                    disabled={applyingCoupon}
                    onClick={() => void handleCouponSubmit()}
                    className="min-h-[40px] px-3.5 py-2 bg-white border border-[#E5E5E5] hover:border-[#BDBDBD] disabled:opacity-60 text-[#161412] text-xs font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {applyingCoupon ? 'Validando...' : 'Aplicar'}
                  </button>
                </div>
                {couponError && (
                  <p className="text-xs text-[#b91c1c] mt-1">{couponError}</p>
                )}
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#555555]">Envío</span>
                {totals.freeShipping ? (
                  <span className="font-semibold text-[#1F6B48]">Gratis</span>
                ) : (
                  <span className="text-[#161412] font-medium tabular-nums">
                    {formatMXN(totals.shippingCost)}
                  </span>
                )}
              </div>
              {!totals.freeShipping && (
                <>
                  <div className="h-1.5 bg-[#E5E5E5] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#8C6A3B] transition-all duration-300"
                      style={{ width: `${totals.freeShippingProgress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <p className="text-xs text-[#555555] tabular-nums">
                      Te faltan{' '}
                      <span className="font-semibold text-[#161412]">
                        {formatMXN(totals.missingForFreeShipping)}
                      </span>{' '}
                      para envío gratis
                    </p>
                    {onOpenBodyCare && (
                      <button
                        type="button"
                        onClick={onOpenBodyCare}
                        className="text-[11px] font-semibold text-[#8C6A3B] hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                      >
                        <span>Ver Corporal</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-1.5 text-xs pt-2 border-t border-[#E5E5E5]">
              <div className="flex justify-between text-[#555555]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#161412] font-medium">
                  {formatMXN(totals.subtotal)}
                </span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-[#1F6B48] font-medium">
                  <span>Descuento</span>
                  <span className="tabular-nums">-{formatMXN(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-[#E5E5E5]">
                <span className="text-xs font-medium text-[#555555]">Total estimado</span>
                <span className="text-2xl font-bold text-[#161412] tabular-nums tracking-[-0.02em]">
                  {formatMXN(totals.total)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="w-full min-h-[46px] py-3 px-4 bg-[#161412] hover:bg-[#2B2621] text-white text-sm font-medium rounded-[8px] shadow-boutique-card active:scale-[0.99] transition-all cursor-pointer"
              >
                Ir a envío y pago · {formatMXN(totals.total)}
              </button>

              {confirmClear ? (
                <div className="flex items-center justify-between gap-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[8px] px-3 py-2">
                  <span className="text-xs font-medium text-[#991B1B]">
                    ¿Seguro que deseas vaciar el carrito?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-2.5 py-1 text-xs font-medium text-[#555555] hover:text-[#161412] cursor-pointer"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClear(false);
                        onClearCart();
                      }}
                      className="px-2.5 py-1 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-medium rounded-[6px] cursor-pointer"
                    >
                      Sí, vaciar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="min-h-[36px] px-2 py-1 text-xs font-medium text-[#161412] hover:text-[#8C6A3B] transition-colors cursor-pointer"
                  >
                    Seguir comprando
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[36px] px-2 py-1 text-xs text-[#737373] hover:text-[#b91c1c] transition-colors cursor-pointer"
                  >
                    Vaciar carrito
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
