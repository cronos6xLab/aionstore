import { useState, type FormEvent } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Loader2, X } from 'lucide-react';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  calculateCartTotals,
  formatMXN,
} from '../../lib/pricing';
import { createCustomerOrder } from '../../lib/storeService';
import type { CartItem, CustomerCheckoutInput, PromoCode, StoreConfig } from '../../types';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  config: StoreConfig;
  appliedCoupon: PromoCode | null;
  onOrderCompleted: () => void;
  onNotify: (msg: string) => void;
}

export function CheckoutModal({
  open,
  onClose,
  items,
  config,
  appliedCoupon,
  onOrderCompleted,
  onNotify,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);

  const [completedOrder, setCompletedOrder] = useState<{
    folio: string;
    total: number;
    waUrl: string;
    waMessage: string;
  } | null>(null);

  if (!open) return null;

  const totals = calculateCartTotals(items, appliedCoupon, config);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const name = customerName.trim();
    const phone = customerPhone.trim();
    if (name.length < 2) {
      setError('Por favor ingresa tu nombre completo.');
      return;
    }
    if (phone.replace(/[^0-9]/g, '').length < 7) {
      setError('Ingresa un teléfono o WhatsApp válido (mínimo 7 dígitos).');
      return;
    }

    const customer: CustomerCheckoutInput = {
      customerName: name,
      customerPhone: phone,
      customerAddress: customerAddress.trim(),
      customerNotes: customerNotes.trim(),
    };

    setSubmitting(true);
    try {
      const couponCode = appliedCoupon?.code || '';
      const result = await createCustomerOrder({
        customer,
        items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        couponCode,
        shippingCost: totals.shippingCost,
        freeShipping: totals.freeShipping,
        total: totals.total,
      });

      const waMessage = buildWhatsAppOrderMessage(
        result.folio,
        customer,
        items,
        totals,
        couponCode
      );
      const waUrl = buildWhatsAppUrl(config.whatsappNumber, waMessage);

      setCompletedOrder({
        folio: result.folio,
        total: totals.total,
        waUrl,
        waMessage,
      });
      onOrderCompleted();
      onNotify(`Pedido ${result.folio} registrado correctamente`);
    } catch (err) {
      console.error(err);
      setError(
        'No se pudo guardar el pedido en este momento. Verifica tu conexión e inténtalo nuevamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    if (!completedOrder) return;
    try {
      await navigator.clipboard.writeText(completedOrder.waMessage);
      onNotify('Resumen del pedido copiado al portapapeles');
    } catch {
      onNotify('No se pudo copiar automáticamente');
    }
  };

  const handleCloseAll = () => {
    setCompletedOrder(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setCustomerNotes('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={handleCloseAll}
    >
      <div
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-[#e8e2d8]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-[#dfd8cc]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-[#e8e2d8] flex items-center justify-between">
          <div>
            <h3 className="font-serif text-2xl text-[#111111]">
              {completedOrder ? 'Pedido registrado' : 'Finalizar pedido'}
            </h3>
            <p className="text-xs text-[#66615a]">
              {completedOrder
                ? 'Tu pedido ya está visible en nuestro sistema'
                : 'Ingresa tus datos y envía tu resumen por WhatsApp'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full bg-[#f5f2ec] flex items-center justify-center text-[#111111] hover:bg-[#e8e2d8] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {completedOrder ? (
          <div className="p-6 overflow-y-auto space-y-5">
            <div className="bg-[#f1f9f4] border border-[#b7e2c7] rounded-xl p-5 text-center">
              <CheckCircle2 className="w-10 h-10 text-[#166534] mx-auto mb-2" strokeWidth={1.6} />
              <div className="text-xs uppercase tracking-widest text-[#166534] font-medium">
                Folio de seguimiento
              </div>
              <div className="font-mono text-2xl font-semibold text-[#111111] mt-1">
                {completedOrder.folio}
              </div>
              <p className="text-xs text-[#66615a] mt-2">
                Total registrado:{' '}
                <strong className="text-[#111111] tabular-nums">
                  {formatMXN(completedOrder.total)}
                </strong>
              </p>
            </div>

            <p className="text-xs text-[#66615a] text-center leading-relaxed">
              Envía ahora tu resumen por WhatsApp para coordinar el pago y la entrega con nuestro equipo.
            </p>

            <div className="space-y-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <a
                href={completedOrder.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] py-3.5 px-4 bg-[#1fa855] hover:bg-[#15803d] text-white text-xs font-medium uppercase tracking-widest rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <span>Enviar resumen por WhatsApp</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={handleCopySummary}
                className="w-full min-h-[44px] py-3 px-4 border border-[#e8e2d8] text-[#111111] text-xs font-medium uppercase tracking-widest rounded-xl hover:bg-[#f5f2ec] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>Copiar resumen del pedido</span>
              </button>
              <button
                type="button"
                onClick={handleCloseAll}
                className="w-full min-h-[44px] py-2.5 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer"
              >
                Volver a la tienda
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {/* Collapsible Order Summary on Mobile, Always Open on Desktop */}
              <div className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setSummaryOpen((v) => !v)}
                  className="sm:hidden w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-[#66615a]">
                    <span>
                      {items.length} {items.length === 1 ? 'artículo' : 'artículos'} ·{' '}
                      {totals.freeShipping ? 'Envío gratis' : `Envío ${formatMXN(totals.shippingCost)}`}
                    </span>
                    {summaryOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="font-serif text-xl font-medium text-[#111111] tabular-nums">
                    {formatMXN(totals.total)}
                  </span>
                </button>

                <div className={`${summaryOpen ? 'block' : 'hidden'} sm:block p-4 pt-3 sm:pt-4 border-t sm:border-t-0 border-[#efeae2] space-y-2`}>
                  {items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3">
                      <span className="text-[#111111] truncate">
                        {item.type === 'individual'
                          ? `[${item.aromaCodigo}] ${item.aromaNombre} ×${item.quantity}`
                          : item.type === 'promo'
                          ? `Paquete ${item.required}×${item.payFor} (${item.volume})`
                          : `${item.productName} (${item.aromaCodigo}) ×${item.quantity}`}
                      </span>
                      <span className="font-mono text-[#111111] tabular-nums shrink-0">
                        {formatMXN(item.total)}
                      </span>
                    </div>
                  ))}
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-[#166534] pt-1 border-t border-[#efeae2]">
                      <span>Cupón {appliedCoupon?.code}</span>
                      <span className="font-mono tabular-nums">-{formatMXN(totals.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#66615a]">
                    <span>Envío</span>
                    <span className="font-mono tabular-nums">
                      {totals.freeShipping ? 'GRATIS' : formatMXN(totals.shippingCost)}
                    </span>
                  </div>
                  <div className="hidden sm:flex justify-between items-baseline pt-2 border-t border-[#b8975a]/50 font-medium text-[#111111]">
                    <span className="uppercase tracking-wider">Total</span>
                    <span className="font-serif text-2xl tabular-nums">
                      {formatMXN(totals.total)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    enterKeyHint="next"
                    maxLength={120}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. Mariana López"
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    enterKeyHint="next"
                    maxLength={30}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 81 1234 5678"
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Ciudad / Dirección de entrega
                  </label>
                  <input
                    type="text"
                    autoComplete="street-address"
                    enterKeyHint="next"
                    maxLength={300}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Colonia, ciudad, código postal o punto de entrega"
                    className="w-full min-h-[46px] px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111111] mb-1">
                    Notas del pedido (opcional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Horario preferido, aroma alternativo si se agota, etc."
                    className="w-full px-3.5 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm focus:outline-none focus:border-[#111111] focus:bg-white resize-none"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}
            </div>

            <div className="px-5 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#e8e2d8] bg-[#fcfaf7]">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3.5 px-4 bg-[#1fa855] hover:bg-[#15803d] active:scale-[0.99] disabled:opacity-60 text-white text-xs font-medium uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Registrando pedido...</span>
                  </>
                ) : (
                  <span>Guardar y enviar por WhatsApp</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
