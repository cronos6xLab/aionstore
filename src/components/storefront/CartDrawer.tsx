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
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
      onClick={onClose}
    >
      <aside
        className="w-full sm:max-w-md bg-white max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-3xl sm:rounded-none flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile bottom-sheet grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-[#dfd8cc]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-3.5 sm:py-5 border-b border-[#e8e2d8] flex items-center justify-between">
          <div>
            <h2 className="font-serif text-2xl text-[#111111]">Tu carrito</h2>
            <p className="text-xs text-[#66615a]">
              {items.length} {items.length === 1 ? 'artículo' : 'artículos'} seleccionados
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="w-10 h-10 rounded-full bg-[#f5f2ec] flex items-center justify-center text-[#111111] hover:bg-[#e8e2d8] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-[#d1c7b7] mb-4" strokeWidth={1.2} />
              <h3 className="font-serif text-2xl text-[#111111] mb-1">Tu carrito está vacío</h3>
              <p className="text-xs text-[#66615a] max-w-xs leading-relaxed">
                Configura tu perfume o personaliza un producto de cuidado corporal para comenzar tu pedido.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#f0ebe2]">
              {items.map((item) => (
                <div key={item.id} className="py-4">
                  <div className="flex gap-3.5">
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#f3efe8] shrink-0">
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
                          <div className="text-xs font-mono text-[#66615a]">
                            {item.aromaCodigo} · {item.aromaBrand}
                          </div>
                          <div className="text-sm font-medium text-[#111111] leading-snug">
                            {item.aromaNombre}
                          </div>
                          <div className="text-xs text-[#66615a] mt-0.5">
                            {item.modelName} · {item.concentrationLabel}
                            {item.withFeromonas ? ' · +Feromonas' : ''} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      {item.type === 'promo' && (
                        <>
                          <div className="text-xs font-medium text-[#97783f]">
                            Paquete {item.required}×{item.payFor} · {item.volume}
                          </div>
                          <div className="text-sm font-medium text-[#111111]">
                            {item.modelName} · {item.concentrationLabel}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleExpand(item.id)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer"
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
                          <div className="text-sm font-medium text-[#111111]">
                            {item.productName}
                          </div>
                          <div className="text-xs text-[#66615a] mt-0.5">
                            Aroma: [{item.aromaCodigo}] {item.aromaNombre} · ×{item.quantity}
                          </div>
                        </>
                      )}

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <span className="text-sm font-semibold text-[#111111] tabular-nums">
                          {formatMXN(item.total)}
                        </span>

                        <div className="flex items-center gap-2">
                          {item.type !== 'promo' && (
                            <div className="inline-flex items-center border border-[#e8e2d8] rounded-lg overflow-hidden bg-[#fcfaf7]">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, -1)}
                                aria-label="Reducir cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#111111] hover:bg-[#f0ebe2] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, 1)}
                                aria-label="Aumentar cantidad"
                                className="w-8 h-8 flex items-center justify-center text-[#111111] hover:bg-[#f0ebe2] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label="Quitar del carrito"
                            className="min-h-[36px] px-2 inline-flex items-center gap-1 text-xs text-[#66615a] hover:text-[#b91c1c] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Quitar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {item.type === 'promo' && expandedPromoIds[item.id] && (
                    <div className="mt-3 pl-3 border-l border-[#e8e2d8] space-y-1">
                      {item.aromas.map((a) => (
                        <div
                          key={a.codigo}
                          className="flex justify-between text-xs text-[#66615a]"
                        >
                          <span className="truncate pr-2">
                            <span className="font-mono text-[#111111]">{a.codigo}</span>{' '}
                            {a.nombre}
                            {a.withFeromonas ? ' (+Feromonas)' : ''}
                          </span>
                          <span className="font-mono text-[#111111] shrink-0">×{a.quantity}</span>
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
          <div className="border-t border-[#e8e2d8] bg-[#fcfaf7] px-5 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5">
            {/* Quick Coupon inside Cart */}
            {appliedCoupon ? (
              <div className="flex items-center justify-between text-xs bg-[#f1f9f4] border border-[#b7e2c7] rounded-lg px-3 py-2.5 text-[#166534]">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <strong className="shrink-0">{appliedCoupon.code}</strong> ·{' '}
                  <span className="truncate">{appliedCoupon.description}</span>
                </span>
                <button
                  type="button"
                  onClick={onRemoveCoupon}
                  className="underline cursor-pointer shrink-0 ml-2 py-1"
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
                    className="flex-1 min-h-[44px] px-3 py-2 bg-white border border-[#e8e2d8] rounded-lg text-base sm:text-xs font-mono uppercase focus:outline-none focus:border-[#111111]"
                  />
                  <button
                    type="button"
                    onClick={handleCouponSubmit}
                    className="min-h-[44px] px-4 py-2 bg-[#111111] text-white text-xs font-medium uppercase tracking-wider rounded-lg hover:bg-[#2a2a2a] cursor-pointer whitespace-nowrap"
                  >
                    Aplicar
                  </button>
                </div>
                {couponError && (
                  <p className="text-[11px] text-[#b91c1c] mt-1">{couponError}</p>
                )}
              </div>
            )}

            {/* Shipping Threshold Bar */}
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#66615a]">Envío</span>
                {totals.freeShipping ? (
                  <span className="font-medium text-[#166534]">Gratis</span>
                ) : (
                  <span className="text-[#111111] tabular-nums">
                    {formatMXN(totals.shippingCost)}
                  </span>
                )}
              </div>
              {!totals.freeShipping && (
                <>
                  <div className="h-1.5 bg-[#e8e2d8] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#b8975a] transition-all duration-300"
                      style={{ width: `${totals.freeShippingProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#97783f] mt-1 tabular-nums">
                    Te faltan {formatMXN(totals.missingForFreeShipping)} para envío gratis
                  </p>
                </>
              )}
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-1.5 text-xs pt-2 border-t border-[#e8e2d8]">
              <div className="flex justify-between text-[#66615a]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#111111]">{formatMXN(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-[#166534]">
                  <span>Descuento</span>
                  <span className="tabular-nums">-{formatMXN(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-2 border-t border-[#e8e2d8]">
                <span className="text-xs uppercase tracking-widest font-medium text-[#111111]">
                  Total estimado
                </span>
                <span className="font-serif text-3xl text-[#111111] tabular-nums">
                  {formatMXN(totals.total)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="w-full min-h-[48px] py-3.5 px-4 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-xl hover:bg-[#2a2a2a] active:scale-[0.99] transition-all cursor-pointer"
              >
                Ir a envío y pago · {formatMXN(totals.total)}
              </button>
              <button
                type="button"
                onClick={onClearCart}
                className="w-full min-h-[40px] py-2 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer"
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
