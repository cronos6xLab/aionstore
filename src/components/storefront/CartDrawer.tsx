import { useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { calculateCartTotals, formatMXN } from '../../lib/pricing';
import type { CartItem, PromoCode, StoreConfig } from '../../types';
import { SafeImage } from '../SafeImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  config: StoreConfig;
  appliedCoupon: PromoCode | null;
  onApplyCoupon: (code: string) => { ok: boolean; message: string };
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

  if (!open) return null;

  const totals = calculateCartTotals(items, appliedCoupon, config);

  const toggleExpand = (id: string) => {
    setExpandedPromoIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCouponSubmit = () => {
    const res = onApplyCoupon(couponInput);
    if (res.ok) {
      setCouponInput('');
      setCouponError('');
    } else {
      setCouponError(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
      onClick={onClose}
    >
      <aside
        className="w-full sm:max-w-md bg-white max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-[18px] sm:rounded-none sm:border-l border-t sm:border-t-0 border-[#eaebee] shadow-pixso-card flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#eaebee]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-[#eaebee] flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-[#000000] tracking-tight">Tu carrito</h2>
            <p className="text-[13px] text-[#666666]">
              {items.length} {items.length === 1 ? 'artículo' : 'artículos'} seleccionados
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="w-9 h-9 rounded-[8px] border border-[#eaebee] text-[#666666] hover:text-[#000000] hover:border-[#999999] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <div className="w-12 h-12 rounded-[12px] bg-[#f9f9fa] border border-[#eaebee] flex items-center justify-center mb-4">
                <ShoppingBag className="w-6 h-6 text-[#333333]" strokeWidth={1.6} />
              </div>
              <h3 className="text-lg font-semibold text-[#000000] mb-1.5">Tu carrito está vacío</h3>
              <p className="text-[14px] text-[#666666] max-w-xs leading-relaxed">
                Configura tu perfume o personaliza un producto de cuidado corporal para comenzar tu pedido.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eaebee]">
              {items.map((item) => (
                <div key={item.id} className="py-4">
                  <div className="flex gap-3.5">
                    <div className="w-14 h-14 rounded-[8px] overflow-hidden bg-[#f9f9fa] border border-[#eaebee] shrink-0">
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
                          <div className="text-xs font-mono text-[#666666]">
                            {item.aromaCodigo} · {item.aromaBrand}
                          </div>
                          <div className="text-sm font-semibold text-[#000000] leading-snug">
                            {item.aromaNombre}
                          </div>
                          <div className="text-[13px] text-[#666666] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                            {item.withFeromonas ? ' · +Feromonas' : ''} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      {item.type === 'promo' && (
                        <>
                          <div className="text-xs font-semibold text-[#121212] uppercase tracking-wide">
                            Paquete {item.required}×{item.payFor} · {item.volume}
                          </div>
                          <div className="text-sm font-semibold text-[#000000] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#333333] hover:text-[#000000] underline cursor-pointer"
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
                          <div className="text-sm font-semibold text-[#000000]">
                            {item.productName}
                          </div>
                          <div className="text-[13px] text-[#666666] mt-0.5">
                            Aroma: [{item.aromaCodigo}] {item.aromaNombre} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <span className="text-sm font-semibold text-[#000000] tabular-nums">
                          {formatMXN(item.total)}
                        </span>

                        <div className="flex items-center gap-2">
                          {item.type !== 'promo' && (
                            <div className="inline-flex items-center border border-[#eaebee] rounded-[8px] overflow-hidden bg-[#f9f9fa]">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, -1)}
                                aria-label="Reducir cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#333333] hover:bg-[#eaebee] hover:text-[#000000] transition-colors cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-medium text-[#000000] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, 1)}
                                aria-label="Aumentar cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#333333] hover:bg-[#eaebee] hover:text-[#000000] transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label="Quitar del carrito"
                            className="min-h-[36px] px-2 inline-flex items-center gap-1 text-xs text-[#808080] hover:text-[#dc2626] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Quitar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {item.type === 'promo' && expandedPromoIds[item.id] && (
                    <div className="mt-3 p-3 rounded-[8px] bg-[#f9f9fa] border border-[#eaebee] space-y-1.5">
                      {item.aromas.map((a) => (
                        <div
                          key={a.codigo}
                          className="flex justify-between text-xs text-[#4d4d4d]"
                        >
                          <span className="truncate pr-2">
                            <span className="font-mono font-medium text-[#000000]">{a.codigo}</span>{' '}
                            {a.nombre}
                            {a.withFeromonas ? ' (+Feromonas)' : ''}
                          </span>
                          <span className="font-mono font-medium text-[#000000] shrink-0">×{a.quantity}</span>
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
          <div className="border-t border-[#eaebee] bg-[#faf8fd] px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5">
            {appliedCoupon ? (
              <div className="flex items-center justify-between text-xs bg-[#cfe7ed] border border-[#b4d7e0] rounded-[8px] px-3.5 py-2.5 text-[#000000]">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Tag className="w-3.5 h-3.5 shrink-0 text-[#121212]" />
                  <strong className="shrink-0">{appliedCoupon.code}</strong> ·{' '}
                  <span className="truncate text-[#333333]">{appliedCoupon.description}</span>
                </span>
                <button
                  type="button"
                  onClick={onRemoveCoupon}
                  className="underline font-medium cursor-pointer shrink-0 ml-2 py-1 text-[#000000]"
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
                    placeholder="Código de descuento"
                    maxLength={24}
                    className="flex-1 min-h-[44px] px-3.5 py-2 bg-white border border-[#eaebee] rounded-[8px] text-base sm:text-xs font-mono uppercase text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212]"
                  />
                  <button
                    type="button"
                    onClick={handleCouponSubmit}
                    className="min-h-[44px] px-4 py-2 bg-white border border-[#eaebee] hover:border-[#999999] text-[#000000] text-xs font-medium rounded-[12px] shadow-pixso-outline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Aplicar
                  </button>
                </div>
                {couponError && (
                  <p className="text-xs text-[#dc2626] mt-1">{couponError}</p>
                )}
              </div>
            )}

            <div>
              <div className="flex justify-between text-[13px] mb-1.5">
                <span className="text-[#666666]">Envío</span>
                {totals.freeShipping ? (
                  <span className="font-semibold text-[#15803d]">Gratis</span>
                ) : (
                  <span className="text-[#000000] font-medium tabular-nums">
                    {formatMXN(totals.shippingCost)}
                  </span>
                )}
              </div>
              {!totals.freeShipping && (
                <>
                  <div className="h-1.5 bg-[#eaebee] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#121212] transition-all duration-300"
                      style={{ width: `${totals.freeShippingProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#4d4d4d] mt-1 tabular-nums">
                    Te faltan <span className="font-semibold text-[#000000]">{formatMXN(totals.missingForFreeShipping)}</span> para envío gratis
                  </p>
                </>
              )}
            </div>

            <div className="space-y-1.5 text-[13px] pt-2 border-t border-[#eaebee]">
              <div className="flex justify-between text-[#666666]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#000000] font-medium">{formatMXN(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-[#15803d] font-medium">
                  <span>Descuento</span>
                  <span className="tabular-nums">-{formatMXN(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-[#eaebee]">
                <span className="text-[13px] font-medium text-[#4d4d4d]">
                  Total estimado
                </span>
                <span className="text-2xl font-bold text-[#000000] tabular-nums tracking-tight">
                  {formatMXN(totals.total)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="w-full min-h-[48px] py-3.5 px-5 bg-[#121212] hover:bg-[#292929] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn active:scale-[0.99] transition-all cursor-pointer"
              >
                Ir a envío y pago · {formatMXN(totals.total)}
              </button>
              <button
                type="button"
                onClick={onClearCart}
                className="w-full min-h-[40px] py-2 text-xs text-[#666666] hover:text-[#000000] transition-colors cursor-pointer"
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
