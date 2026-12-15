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
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#e8e2d8] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b border-[#e8e2d8] flex items-center justify-between">
            <h3 className="font-serif text-2xl text-[#111111]">Pago no completado</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-9 h-9 rounded-full bg-[#f5f2ec] flex items-center justify-center hover:bg-[#e8e2d8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 space-y-5 text-center">
            <div className="w-12 h-12 rounded-full bg-[#fffbeb] border border-[#fde68a] text-[#b45309] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-[#111111] mb-1">
                No se realizó ningún cargo a tu cuenta
              </p>
              <p className="text-xs text-[#66615a] leading-relaxed">
                Tu carrito sigue guardado exactamente como lo dejaste para que puedas intentar el pago nuevamente cuando gustes.
              </p>
            </div>
            <div className="space-y-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onRetryCheckout}
                className="w-full min-h-[46px] py-3 px-4 bg-[#111111] hover:bg-[#2a2a2a] text-white text-xs font-medium uppercase tracking-widest rounded-xl cursor-pointer"
              >
                Volver a intentar el pago
              </button>
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] py-2.5 px-4 border border-[#e8e2d8] text-[#111111] hover:bg-[#f5f2ec] text-xs font-medium rounded-xl flex items-center justify-center gap-1.5"
              >
                <Headphones className="w-3.5 h-3.5 text-[#1fa855]" />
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
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-[#e8e2d8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#e8e2d8] flex items-center justify-between">
          <div>
            <h3 className="font-serif text-2xl text-[#111111]">
              {isPaid ? '¡Gracias por tu compra!' : 'Pedido reservado'}
            </h3>
            <p className="text-xs text-[#66615a]">
              {isPaid
                ? 'Tu pago fue confirmado correctamente por Stripe'
                : 'Completa tu pago en OXXO para iniciar la preparación'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full bg-[#f5f2ec] flex items-center justify-center hover:bg-[#e8e2d8] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div
            className={`rounded-xl p-5 text-center border ${
              isPaid
                ? 'bg-[#f1f9f4] border-[#b7e2c7]'
                : 'bg-[#fffbeb] border-[#fde68a]'
            }`}
          >
            {isPaid ? (
              <CheckCircle2 className="w-10 h-10 text-[#166534] mx-auto mb-2" strokeWidth={1.6} />
            ) : (
              <Clock className="w-10 h-10 text-[#b45309] mx-auto mb-2" strokeWidth={1.6} />
            )}
            <div
              className={`text-xs uppercase tracking-widest font-medium ${
                isPaid ? 'text-[#166534]' : 'text-[#b45309]'
              }`}
            >
              {paymentStatusLabel}
            </div>
            <div className="font-mono text-2xl font-semibold text-[#111111] mt-1">
              {session.folio}
            </div>
            <div className="text-sm font-medium text-[#111111] mt-1 tabular-nums">
              Total: {formatMXN(session.amountTotal)} {session.currency}
            </div>
          </div>

          {session.shippingAddress && (
            <div className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl p-4 text-xs space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-[#97783f] font-medium">
                Dirección de entrega registrada
              </div>
              {session.customerName && (
                <div className="font-medium text-[#111111]">{session.customerName}</div>
              )}
              <p className="text-[#66615a] leading-relaxed">{session.shippingAddress}</p>
            </div>
          )}

          {isOxxo && session.oxxoVoucherUrl && (
            <a
              href={session.oxxoVoucherUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] py-3 px-4 bg-[#111111] hover:bg-[#2a2a2a] text-white text-xs font-medium uppercase tracking-widest rounded-xl flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4 text-[#d4b483]" />
              <span>Ver / Descargar ficha de pago OXXO</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          {/* Option 2: WhatsApp Notification & Support Channel */}
          <div className="bg-[#f8fbf9] border border-[#d6ecd9] rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-4 h-4 text-[#15803d] shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-semibold text-[#111111]">
                  Notificaciones de envío por WhatsApp
                </div>
                <p className="text-[#66615a] mt-0.5 leading-relaxed">
                  Activa nuestra línea de WhatsApp para recibir confirmación de preparación, tu número de guía de paquetería y soporte directo.
                </p>
              </div>
            </div>
            <a
              href={whatsappNotifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] py-3 px-4 bg-[#1fa855] hover:bg-[#15803d] text-white text-xs font-medium uppercase tracking-widest rounded-xl transition-colors flex items-center justify-center gap-2"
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
              className="text-xs text-[#66615a] hover:text-[#111111] inline-flex items-center gap-1.5"
            >
              <Headphones className="w-3.5 h-3.5 text-[#1fa855]" />
              <span>¿Necesitas corregir un dato? Soporte WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#111111] underline cursor-pointer"
            >
              Volver a la tienda
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
