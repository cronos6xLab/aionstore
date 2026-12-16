import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Headphones,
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
  config: StoreConfig;
  onClose: () => void;
  onRetryCheckout: () => void;
}

export function PaymentResultModal({
  mode,
  session,
  cancelledFolio,
  config,
  onClose,
  onRetryCheckout,
}: PaymentResultModalProps) {
  if (!mode) return null;

  if (mode === 'cancelled') {
    const supportUrl = buildWhatsAppSupportUrl(
      config.whatsappNumber,
      cancelledFolio ? `un problema al pagar el pedido ${cancelledFolio}` : 'el pago de mi pedido'
    );

    return (
      <div
        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white w-full sm:max-w-md rounded-t-[18px] sm:rounded-[12px] border border-[#eaebee] shadow-pixso-card overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b border-[#eaebee] flex items-center justify-between">
            <h3 className="text-xl font-semibold text-[#000000] tracking-tight">Pago no completado</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-9 h-9 rounded-[8px] border border-[#eaebee] text-[#666666] hover:text-[#000000] hover:border-[#999999] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 space-y-5 text-center">
            <div className="w-12 h-12 rounded-[12px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#000000] mb-1">
                No se realizó ningún cargo a tu cuenta
              </p>
              <p className="text-[14px] text-[#666666] leading-relaxed">
                Tu carrito sigue guardado exactamente como lo dejaste para que puedas intentar el pago nuevamente cuando gustes.
              </p>
            </div>
            <div className="space-y-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onRetryCheckout}
                className="w-full min-h-[46px] py-3 px-5 bg-[#121212] hover:bg-[#292929] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn transition-colors cursor-pointer"
              >
                Volver a intentar el pago
              </button>
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] py-2.5 px-4 bg-white border border-[#eaebee] text-[#333333] hover:text-[#000000] hover:border-[#999999] text-xs font-medium rounded-[12px] shadow-pixso-outline transition-colors flex items-center justify-center gap-1.5"
              >
                <Headphones className="w-4 h-4 text-[#15803d]" />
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
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-lg rounded-t-[18px] sm:rounded-[12px] max-h-[92dvh] flex flex-col overflow-hidden border border-[#eaebee] shadow-pixso-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#eaebee] flex items-center justify-between">
          <div>
            <h3 className="text-xl font-semibold text-[#000000] tracking-tight">
              {isPaid ? '¡Gracias por tu compra!' : 'Pedido reservado'}
            </h3>
            <p className="text-[13px] text-[#666666]">
              {isPaid
                ? 'Tu pago fue confirmado correctamente por Stripe'
                : 'Completa tu pago en OXXO para iniciar la preparación'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-[8px] border border-[#eaebee] text-[#666666] hover:text-[#000000] hover:border-[#999999] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div
            className={`rounded-[12px] p-5 text-center border ${
              isPaid
                ? 'bg-[#f0fdf4] border-[#bbf7d0]'
                : 'bg-[#fffbeb] border-[#fde68a]'
            }`}
          >
            {isPaid ? (
              <CheckCircle2 className="w-10 h-10 text-[#15803d] mx-auto mb-2" strokeWidth={1.6} />
            ) : (
              <Clock className="w-10 h-10 text-[#b45309] mx-auto mb-2" strokeWidth={1.6} />
            )}
            <div
              className={`text-xs font-semibold uppercase tracking-wide ${
                isPaid ? 'text-[#15803d]' : 'text-[#b45309]'
              }`}
            >
              {paymentStatusLabel}
            </div>
            <div className="font-mono text-2xl font-bold text-[#000000] mt-1">
              {session.folio}
            </div>
            <div className="text-sm font-medium text-[#4d4d4d] mt-1 tabular-nums">
              Total: {formatMXN(session.amountTotal)} {session.currency}
            </div>
          </div>

          {session.shippingAddress && (
            <div className="bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] p-4 text-[13px] space-y-1">
              <div className="text-xs font-semibold text-[#333333] uppercase tracking-wide">
                Dirección de entrega registrada
              </div>
              {session.customerName && (
                <div className="font-semibold text-[#000000]">{session.customerName}</div>
              )}
              <p className="text-[#4d4d4d] leading-relaxed">{session.shippingAddress}</p>
            </div>
          )}

          {isOxxo && session.oxxoVoucherUrl && (
            <a
              href={session.oxxoVoucherUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] py-3 px-5 bg-[#121212] hover:bg-[#292929] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn transition-colors flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4" />
              <span>Ver / Descargar ficha de pago OXXO</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <div className="bg-[#cfe7ed] border border-[#b4d7e0] rounded-[12px] p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-4 h-4 text-[#121212] shrink-0 mt-0.5" />
              <div className="text-[13px]">
                <div className="font-semibold text-[#000000]">
                  Notificaciones de envío por WhatsApp
                </div>
                <p className="text-[#333333] mt-0.5 leading-relaxed">
                  Activa nuestra línea de WhatsApp para recibir confirmación de preparación, tu número de guía de paquetería y soporte directo.
                </p>
              </div>
            </div>
            <a
              href={whatsappNotifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] py-3 px-4 bg-[#121212] hover:bg-[#292929] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn transition-colors flex items-center justify-center gap-2"
            >
              <span>Activar notificaciones por WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#333333] hover:text-[#000000] hover:underline inline-flex items-center gap-1.5"
            >
              <Headphones className="w-3.5 h-3.5 text-[#15803d]" />
              <span>¿Necesitas corregir un dato? Soporte WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#000000] underline cursor-pointer"
            >
              Volver a la tienda
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
