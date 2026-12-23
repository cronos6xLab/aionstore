import { useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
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
  onProceedToCheckout,
}: CartDrawerProps) {
  const [expandedPromoIds, setExpandedPromoIds] = useState<Record<string, boolean>>({});
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  if (!open) return null;

  const totals = calculateCartTotals(items, appliedCoupon, config);
  const totalUnits = getTotalCartUnits(items);

  const toggleExpand = (id: string) => {
    setExpandedPromoIds((prev) => ({ ...prev, [id]: !prev[id] }));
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
      className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
      onClick={onClose}
    >
      <aside
        className="w-full sm:max-w-md bg-white max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-[16px] sm:rounded-none sm:border-l border-t sm:border-t-0 border-[#d9d9de] shadow-clerk-modal flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#d9d9de]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#d9d9de] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#131316] tracking-[-0.015em]">Tu carrito</h2>
            <p className="text-xs text-[#5e5f6e]">
              {totalUnits} {totalUnits === 1 ? 'unidad' : 'unidades'} seleccionadas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="w-9 h-9 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] hover:border-[#9394a1] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <div className="w-12 h-12 rounded-[12px] bg-[#f7f7f8] border border-[#d9d9de] flex items-center justify-center mb-4">
                <ShoppingBag className="w-5 h-5 text-[#6c47ff]" strokeWidth={1.6} />
              </div>
              <h3 className="text-base font-semibold text-[#131316] mb-1">Tu carrito está vacío</h3>
              <p className="text-sm text-[#5e5f6e] max-w-xs leading-relaxed">
                Configura tu perfume o personaliza un producto de cuidado corporal para comenzar tu pedido.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eeeef0]">
              {items.map((item) => (
                <div key={item.id} className="py-4">
                  <div className="flex gap-3.5">
                    <div className="w-14 h-14 rounded-[8px] overflow-hidden bg-[#f7f7f8] border border-[#d9d9de] shrink-0">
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
                            <div className="text-[11px] font-medium text-[#6c47ff] truncate">
                              {item.aromaBrand}
                            </div>
                          )}
                          <div className="text-sm font-semibold text-[#131316] leading-snug">
                            {item.aromaNombre}
                          </div>
                          <div className="text-xs text-[#5e5f6e] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                            {item.withFeromonas ? ' · +Feromonas' : ''} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      {item.type === 'promo' && (
                        <>
                          <div className="text-[11px] font-mono font-medium text-[#6c47ff] tracking-[0.06em]">
                            PAQUETE {item.required}×{item.payFor} · {item.volume}
                          </div>
                          <div className="text-sm font-semibold text-[#131316] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#5e5f6e] hover:text-[#131316] underline cursor-pointer"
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
                          <div className="text-sm font-semibold text-[#131316]">
                            {item.productName}
                          </div>
                          <div className="text-xs text-[#5e5f6e] mt-0.5">
                            Aroma: {item.aromaNombre} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <span className="text-sm font-semibold text-[#131316] tabular-nums">
                          {formatMXN(item.total)}
                        </span>

                        <div className="flex items-center gap-2">
                          {item.type !== 'promo' && (
                            <div className="inline-flex items-center border border-[#d9d9de] rounded-[6px] overflow-hidden bg-[#f7f7f8]">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, -1)}
                                aria-label="Reducir cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#131316] hover:bg-[#eeeef0] transition-colors cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-medium text-[#131316] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, 1)}
                                aria-label="Aumentar cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#131316] hover:bg-[#eeeef0] transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label="Quitar del carrito"
                            className="min-h-[34px] px-2 inline-flex items-center gap-1 text-xs text-[#747686] hover:text-[#dc2626] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Quitar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {item.type === 'promo' && expandedPromoIds[item.id] && (
                    <div className="mt-3 p-3 rounded-[8px] bg-[#f7f7f8] border border-[#d9d9de] space-y-1.5">
                      {item.aromas.map((a) => (
                        <div
                          key={a.codigo}
                          className="flex justify-between text-xs text-[#5e5f6e]"
                        >
                          <span className="truncate pr-2">
                            <span className="font-medium text-[#131316]">{a.nombre}</span>
                            {a.withFeromonas ? ' (+Feromonas)' : ''}
                          </span>
                          <span className="font-mono font-medium text-[#131316] shrink-0">×{a.quantity}</span>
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
          <div className="border-t border-[#d9d9de] bg-[#f7f7f8] px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5">
            {appliedCoupon ? (
              <div className="flex items-center justify-between text-xs bg-[#212126] text-white rounded-[8px] shadow-clerk-dark px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Tag className="w-3.5 h-3.5 shrink-0 text-[#5de3ff]" />
                  <strong className="shrink-0 font-mono">{appliedCoupon.code}</strong> ·{' '}
                  <span className="truncate text-[#9394a1]">{appliedCoupon.description}</span>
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
                        handleCouponSubmit();
                      }
                    }}
                    placeholder="Código de descuento"
                    maxLength={24}
                    className="flex-1 min-h-[40px] px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-base sm:text-xs font-mono uppercase text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20"
                  />
                  <button
                    type="button"
                    disabled={applyingCoupon}
                    onClick={() => void handleCouponSubmit()}
                    className="min-h-[40px] px-3.5 py-2 bg-white border border-[#d9d9de] hover:border-[#9394a1] disabled:opacity-60 text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {applyingCoupon ? 'Validando...' : 'Aplicar'}
                  </button>
                </div>
                {couponError && (
                  <p className="text-xs text-[#dc2626] mt-1">{couponError}</p>
                )}
              </div>
            )}

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#5e5f6e]">Envío</span>
                {totals.freeShipping ? (
                  <span className="font-semibold text-[#15803d]">Gratis</span>
                ) : (
                  <span className="text-[#131316] font-medium tabular-nums">
                    {formatMXN(totals.shippingCost)}
                  </span>
                )}
              </div>
              {!totals.freeShipping && (
                <>
                  <div className="h-1.5 bg-[#d9d9de] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#6c47ff] transition-all duration-300"
                      style={{ width: `${totals.freeShippingProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#5e5f6e] mt-1 tabular-nums">
                    Te faltan <span className="font-semibold text-[#131316]">{formatMXN(totals.missingForFreeShipping)}</span> para envío gratis
                  </p>
                </>
              )}
            </div>

            <div className="space-y-1.5 text-xs pt-2 border-t border-[#d9d9de]">
              <div className="flex justify-between text-[#5e5f6e]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#131316] font-medium">{formatMXN(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-[#15803d] font-medium">
                  <span>Descuento</span>
                  <span className="tabular-nums">-{formatMXN(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-[#d9d9de]">
                <span className="text-xs font-medium text-[#5e5f6e]">
                  Total estimado
                </span>
                <span className="text-2xl font-bold text-[#131316] tabular-nums tracking-[-0.025em]">
                  {formatMXN(totals.total)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="w-full min-h-[44px] py-3 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet active:scale-[0.99] transition-all cursor-pointer"
              >
                Ir a envío y pago · {formatMXN(totals.total)}
              </button>
              <button
                type="button"
                onClick={onClearCart}
                className="w-full min-h-[36px] py-1.5 text-xs text-[#747686] hover:text-[#131316] transition-colors cursor-pointer"
              >
                Vaciar carrito
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
