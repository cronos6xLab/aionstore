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
        className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          className="bg-white w-full sm:max-w-md rounded-t-[16px] sm:rounded-[16px] border border-[#d9d9de] shadow-clerk-modal overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b border-[#d9d9de] flex items-center justify-between">
            <h3 className="text-lg font-semibold text-[#131316] tracking-[-0.015em]">
              Pago no completado
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-8 h-8 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 space-y-5 text-center">
            <div className="w-12 h-12 rounded-[12px] bg-[#fffbeb] border border-[#fde68a] text-[#b45309] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#131316] mb-1">
                No se realizó ningún cargo a tu cuenta
              </p>
              <p className="text-sm text-[#5e5f6e] leading-relaxed">
                Tu carrito sigue guardado exactamente como lo dejaste para que puedas intentar el pago nuevamente cuando gustes.
              </p>
            </div>
            <div className="space-y-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onRetryCheckout}
                className="w-full min-h-[44px] py-2.5 px-5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors cursor-pointer"
              >
                Volver a intentar el pago
              </button>
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] py-2 px-4 bg-white border border-[#d9d9de] text-[#131316] hover:border-[#9394a1] text-xs font-medium rounded-[6px] shadow-clerk-outline transition-colors flex items-center justify-center gap-1.5"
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
      className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[16px] max-h-[92dvh] flex flex-col overflow-hidden border border-[#d9d9de] shadow-clerk-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#d9d9de] flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-[#131316] tracking-[-0.015em]">
              {isPaid ? '¡Gracias por tu compra!' : 'Pedido reservado'}
            </h3>
            <p className="text-xs text-[#5e5f6e]">
              {isPaid
                ? 'Tu pago fue confirmado correctamente por Stripe'
                : 'Completa tu pago en OXXO para iniciar la preparación'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] flex items-center justify-center transition-colors cursor-pointer shrink-0"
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
            <div className="font-mono text-2xl font-bold text-[#131316] mt-1">
              {session.folio}
            </div>
            <div className="text-sm font-medium text-[#5e5f6e] mt-1 tabular-nums">
              Total: {formatMXN(session.amountTotal)} {session.currency}
            </div>
          </div>

          {session.shippingAddress && (
            <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 text-xs space-y-1">
              <div className="font-mono text-[11px] font-medium text-[#6c47ff] tracking-[0.06em] uppercase">
                Dirección de entrega registrada
              </div>
              {session.customerName && (
                <div className="font-semibold text-[#131316] text-sm">{session.customerName}</div>
              )}
              <p className="text-[#5e5f6e] leading-relaxed">{session.shippingAddress}</p>
            </div>
          )}

          {customerAccessCode && (
            <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#6c47ff] tracking-[0.06em] uppercase">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    <span>Tu código personal de pedidos</span>
                  </div>
                  <div className="font-mono text-xl font-bold text-[#131316] tracking-[0.04em] mt-1">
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
                  className="px-3 py-2 bg-white border border-[#d9d9de] hover:border-[#9394a1] text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803d]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#6c47ff]" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-[#5e5f6e] leading-relaxed">
                Guarda este código para consultar el estado y el historial de tus pedidos desde cualquier celular o navegador, sin crear cuenta ni contraseña.
              </p>
              {onOpenMyOrders && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMyOrders();
                  }}
                  className="w-full min-h-[38px] py-2 px-3 bg-white border border-[#d9d9de] hover:border-[#6c47ff] text-[#131316] hover:text-[#6c47ff] text-xs font-medium rounded-[6px] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
              className="w-full min-h-[44px] py-2.5 px-5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors flex items-center justify-center gap-2"
            >
              <Receipt className="w-4 h-4" />
              <span>Ver / Descargar ficha de pago OXXO</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <div className="bg-[#212126] bg-clerk-dark-radial text-white rounded-[16px] shadow-clerk-dark p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-4 h-4 text-[#5de3ff] shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-semibold text-white">
                  Notificaciones de envío por WhatsApp
                </div>
                <p className="text-[#9394a1] mt-0.5 leading-relaxed">
                  Activa nuestra línea de WhatsApp para recibir confirmación de preparación, tu número de guía de paquetería y soporte directo.
                </p>
              </div>
            </div>
            <a
              href={whatsappNotifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[42px] py-2.5 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors flex items-center justify-center gap-2"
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
              className="text-xs font-medium text-[#5e5f6e] hover:text-[#131316] hover:underline inline-flex items-center gap-1.5"
            >
              <Headphones className="w-3.5 h-3.5 text-[#15803d]" />
              <span>¿Necesitas corregir un dato? Soporte WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 py-2 text-xs font-medium text-[#131316] underline cursor-pointer"
            >
              Volver a la tienda
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
