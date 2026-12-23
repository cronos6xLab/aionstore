import { useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Headphones,
  KeyRound,
  Package,
  Receipt,
  X,
} from 'lucide-react';
import {
  buildWhatsAppOrderNotificationOptInUrl,
  buildWhatsAppSupportUrl,
  formatMXN,
} from '../../lib/pricing';
import type { StoreConfig } from '../../types';
import type { VerifiedStripeSession } from './CheckoutModal';

interface PaymentResultModalProps {
  mode: 'success' | 'cancelled' | null;
  session: VerifiedStripeSession | null;
  cancelledFolio?: string;
  customerAccessCode?: string;
  config: StoreConfig;
  onClose: () => void;
  onRetryCheckout: () => void;
  onOpenMyOrders?: () => void;
  onNotify?: (msg: string) => void;
}

export function PaymentResultModal({
  mode,
  session,
  cancelledFolio,
  customerAccessCode,
  config,
  onClose,
  onRetryCheckout,
  onOpenMyOrders,
  onNotify,
}: PaymentResultModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);

  if (!mode) return null;

  if (mode === 'cancelled') {
    const supportUrl = buildWhatsAppSupportUrl(
      config.whatsappNumber,
      cancelledFolio ? `un problema al pagar el pedido ${cancelledFolio}` : 'el pago de mi pedido'
    );

    return (
      <div
        className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white w-full sm:max-w-md rounded-t-[18px] sm:rounded-[18px] border border-[#E6DFD5] shadow-boutique-modal overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b border-[#E6DFD5] flex items-center justify-between">
            <h3 className="font-serif text-2xl font-semibold text-[#161412]">
              Pago no completado
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-8 h-8 rounded-[8px] border border-[#E6DFD5] text-[#5C564E] hover:text-[#161412] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 space-y-5 text-center">
            <div className="w-12 h-12 rounded-[12px] bg-[#FEF9EC] border border-[#F0D9A3] text-[#9A6B26] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#161412] mb-1">
                No se realizó ningún cargo a tu cuenta
              </p>
              <p className="text-sm text-[#5C564E] leading-relaxed">
                Tu carrito sigue guardado exactamente como lo dejaste para que puedas intentar el pago nuevamente cuando gustes.
              </p>
            </div>
            <div className="space-y-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onRetryCheckout}
                className="w-full min-h-[44px] py-2.5 px-5 bg-[#161412] hover:bg-[#2B2621] text-white text-sm font-medium rounded-[8px] transition-colors cursor-pointer"
              >
                Volver a intentar el pago
              </button>
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] py-2 px-4 bg-white border border-[#E6DFD5] text-[#161412] hover:border-[#C5B9A7] text-xs font-medium rounded-[8px] transition-colors flex items-center justify-center gap-1.5"
              >
                <Headphones className="w-4 h-4 text-[#1F6B48]" />
                <span>¿Tuviste un problema? Soporte WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!session) return null;

  const isPaid = session.paymentStatus === 'pagado';
  const isOxxo = session.paymentStatus === 'oxxo_pendiente';
  const paymentStatusLabel = isPaid
    ? 'Pagado con Stripe'
    : isOxxo
    ? 'Ficha OXXO generada (pendiente de depósito)'
    : 'En validación con Stripe';

  const whatsappNotifyUrl = buildWhatsAppOrderNotificationOptInUrl(config.whatsappNumber, {
    folio: session.folio,
    customerName: session.customerName,
    paymentStatusLabel,
    total: session.amountTotal,
    shippingAddress: session.shippingAddress,
  });

  const supportUrl = buildWhatsAppSupportUrl(
    config.whatsappNumber,
    `mi pedido ${session.folio}`
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-lg rounded-t-[18px] sm:rounded-[18px] max-h-[92dvh] flex flex-col overflow-hidden border border-[#E6DFD5] shadow-boutique-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E6DFD5] flex items-center justify-between">
          <div>
            <h3 className="font-serif text-2xl font-semibold text-[#161412] leading-tight">
              {isPaid ? '¡Gracias por tu compra!' : 'Pedido reservado'}
            </h3>
            <p className="text-xs text-[#5C564E] mt-0.5">
              {isPaid
                ? 'Tu pago fue confirmado correctamente por Stripe'
                : 'Completa tu pago en OXXO para iniciar la preparación'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-[8px] border border-[#E6DFD5] text-[#5C564E] hover:text-[#161412] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div
            className={`rounded-[14px] p-5 text-center border ${
              isPaid
                ? 'bg-[#EEF7F2] border-[#C5E2D2]'
                : 'bg-[#FEF9EC] border-[#F0D9A3]'
            }`}
          >
            {isPaid ? (
              <CheckCircle2 className="w-10 h-10 text-[#1F6B48] mx-auto mb-2" strokeWidth={1.6} />
            ) : (
              <Clock className="w-10 h-10 text-[#9A6B26] mx-auto mb-2" strokeWidth={1.6} />
            )}
            <div
              className={`text-xs font-semibold uppercase tracking-wide ${
                isPaid ? 'text-[#1F6B48]' : 'text-[#9A6B26]'
              }`}
            >
              {paymentStatusLabel}
            </div>
            <div className="font-mono text-2xl font-bold text-[#161412] mt-1">
              {session.folio}
            </div>
            <div className="text-sm font-medium text-[#5C564E] mt-1 tabular-nums">
              Total: {formatMXN(session.amountTotal)} {session.currency}
            </div>
          </div>

          {session.shippingAddress && (
            <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-[12px] p-4 text-xs space-y-1">
              <div className="text-[11px] font-semibold text-[#8C6A3B] tracking-[0.08em] uppercase">
                Dirección de entrega registrada
              </div>
              {session.customerName && (
                <div className="font-semibold text-[#161412] text-sm">{session.customerName}</div>
              )}
              <p className="text-[#5C564E] leading-relaxed">{session.shippingAddress}</p>
            </div>
          )}

          {customerAccessCode && (
            <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-[12px] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#8C6A3B] tracking-[0.08em] uppercase">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    <span>Tu código personal de pedidos</span>
                  </div>
                  <div className="font-mono text-xl font-bold text-[#161412] tracking-[0.04em] mt-1">
                    {customerAccessCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(customerAccessCode);
                      setCopiedCode(true);
                      onNotify?.('Código personal copiado');
                      window.setTimeout(() => setCopiedCode(false), 2200);
                    } catch {
                      onNotify?.('Copia tu código manualmente');
                    }
                  }}
                  className="px-3 py-2 bg-white border border-[#E6DFD5] hover:border-[#C5B9A7] text-[#161412] text-xs font-medium rounded-[8px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1F6B48]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#8C6A3B]" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-[#5C564E] leading-relaxed">
                Guarda este código para consultar el estado y el historial de tus pedidos desde cualquier celular o navegador, sin crear cuenta ni contraseña.
              </p>
              {onOpenMyOrders && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMyOrders();
                  }}
                  className="w-full min-h-[38px] py-2 px-3 bg-white border border-[#E6DFD5] hover:border-[#8C6A3B] text-[#161412] hover:text-[#8C6A3B] text-xs font-medium rounded-[8px] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Ver mi historial de pedidos</span>
                </button>
              )}
            </div>
          )}

          {isOxxo && session.oxxoVoucherUrl && (
            <a
              href={session.oxxoVoucherUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] py-2.5 px-5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold transition-colors flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4" />
              <span>Ver / Descargar ficha de pago OXXO</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <div className="bg-[#1B1815] bg-atelier-dark-radial text-white rounded-[16px] shadow-boutique-dark p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-4 h-4 text-[#D4B47A] shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-semibold text-white">
                  Notificaciones de envío por WhatsApp
                </div>
                <p className="text-[#C5B9A7] mt-0.5 leading-relaxed">
                  Activa nuestra línea de WhatsApp para recibir confirmación de preparación, tu número de guía de paquetería y soporte directo.
                </p>
              </div>
            </div>
            <a
              href={whatsappNotifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] py-2.5 px-4 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold transition-colors flex items-center justify-center gap-2"
            >
              <span>Activar notificaciones por WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#5C564E] hover:text-[#161412] hover:underline inline-flex items-center gap-1.5"
            >
              <Headphones className="w-3.5 h-3.5 text-[#1F6B48]" />
              <span>¿Necesitas corregir un dato? Soporte WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[40px] px-5 py-2 bg-white border border-[#E6DFD5] hover:border-[#8C6A3B] text-xs font-semibold text-[#161412] rounded-[8px] transition-colors cursor-pointer"
            >
              Volver a la tienda
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
