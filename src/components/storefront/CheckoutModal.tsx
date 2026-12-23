import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  Headphones,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  buildWhatsAppSupportUrl,
  calculateCartTotals,
  formatMXN,
  formatShippingAddressLine,
  MEXICAN_STATES,
} from '../../lib/pricing';
import {
  createCustomerOrder,
  generateCustomerAccessCode,
  isValidCustomerAccessCodeFormat,
  normalizeCustomerAccessCode,
  saveCustomerAccessCodeToDevice,
} from '../../lib/storeService';
import type {
  CartItem,
  CustomerCheckoutInput,
  PromoCode,
  ShippingAddress,
  StoreConfig,
} from '../../types';

export interface VerifiedStripeSession {
  sessionId: string;
  folio: string;
  paymentStatus: 'pendiente_pago' | 'oxxo_pendiente' | 'pagado' | 'fallido' | 'reembolsado';
  amountTotal: number;
  currency: string;
  customerName: string;
  shippingAddress: string;
  oxxoVoucherUrl?: string;
}

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  config: StoreConfig;
  appliedCoupon: PromoCode | null;
  customerAccessCode: string;
  onCustomerAccessCodeChange: (code: string) => void;
  onPaymentVerified: (session: VerifiedStripeSession) => void;
  onOpenPrivacy: () => void;
  onNotify: (msg: string) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POSTAL_REGEX = /^[0-9]{5}$/;

export function CheckoutModal({
  open,
  onClose,
  items,
  config,
  appliedCoupon,
  customerAccessCode,
  onCustomerAccessCodeChange,
  onPaymentVerified,
  onOpenPrivacy,
  onNotify,
}: CheckoutModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [street, setStreet] = useState('');
  const [exteriorNumber, setExteriorNumber] = useState('');
  const [interiorNumber, setInteriorNumber] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [references, setReferences] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [useCustomCode, setUseCustomCode] = useState(false);
  const [customCodeInput, setCustomCodeInput] = useState('');

  const [pendingStripeSession, setPendingStripeSession] = useState<{
    sessionId: string;
    url: string;
    folio: string;
    total: number;
    addressLine: string;
    customerAccessCode: string;
  } | null>(null);

  if (!open) return null;

  const totals = calculateCartTotals(items, appliedCoupon, config);
  const supportUrl = buildWhatsAppSupportUrl(
    config.whatsappNumber,
    'mi pedido y datos de envío'
  );

  const validateForm = (): { ok: true; customer: CustomerCheckoutInput } | { ok: false; message: string } => {
    const cleanName = customerName.trim();
    const cleanEmail = customerEmail.trim().toLowerCase();
    const cleanPhone = customerPhone.trim();
    const phoneDigits = cleanPhone.replace(/[^0-9]/g, '');

    if (cleanName.length < 3 || !cleanName.includes(' ')) {
      return { ok: false, message: 'Ingresa tu nombre y apellido completos para la guía de envío.' };
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return { ok: false, message: 'Ingresa un correo electrónico válido para tu comprobante de pago.' };
    }
    if (phoneDigits.length < 10) {
      return { ok: false, message: 'Ingresa un teléfono / WhatsApp válido de 10 dígitos.' };
    }

    const cleanPostal = postalCode.replace(/[^0-9]/g, '');
    const shippingAddress: ShippingAddress = {
      street: street.trim(),
      exteriorNumber: exteriorNumber.trim(),
      interiorNumber: interiorNumber.trim(),
      neighborhood: neighborhood.trim(),
      postalCode: cleanPostal,
      city: city.trim(),
      state: stateName.trim(),
      references: references.trim(),
    };

    if (shippingAddress.street.length < 2) {
      return { ok: false, message: 'Ingresa el nombre de la calle.' };
    }
    if (shippingAddress.exteriorNumber.length < 1) {
      return { ok: false, message: 'Ingresa el número exterior (o escribe S/N).' };
    }
    if (shippingAddress.neighborhood.length < 2) {
      return { ok: false, message: 'Ingresa la colonia o fraccionamiento.' };
    }
    if (!POSTAL_REGEX.test(shippingAddress.postalCode)) {
      return { ok: false, message: 'El código postal debe tener exactamente 5 dígitos.' };
    }
    if (shippingAddress.city.length < 2) {
      return { ok: false, message: 'Ingresa la ciudad o municipio.' };
    }
    if (shippingAddress.state.length < 2) {
      return { ok: false, message: 'Selecciona el estado de la República.' };
    }
    if (shippingAddress.references.length < 3) {
      return {
        ok: false,
        message: 'Agrega referencias del domicilio (color de fachada, entre calles) para evitar errores de entrega.',
      };
    }

    const customerAddress = formatShippingAddressLine(shippingAddress);

    return {
      ok: true,
      customer: {
        customerName: cleanName,
        customerEmail: cleanEmail,
        customerPhone: cleanPhone,
        customerAddress,
        shippingAddress,
        customerNotes: customerNotes.trim(),
      },
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const validation = validateForm();
    if (!validation.ok) {
      setError(validation.message);
      return;
    }

    let effectiveCustomerCode = '';
    if (useCustomCode && customCodeInput.trim()) {
      const normalized = normalizeCustomerAccessCode(customCodeInput);
      if (!isValidCustomerAccessCodeFormat(normalized)) {
        setError(
          'El código personal debe tener formato válido (ej. CLI-7K4M-9X2P) o deja el campo vacío para generar uno nuevo.'
        );
        return;
      }
      effectiveCustomerCode = normalized;
    } else if (isValidCustomerAccessCodeFormat(customerAccessCode)) {
      effectiveCustomerCode = normalizeCustomerAccessCode(customerAccessCode);
    } else {
      effectiveCustomerCode = generateCustomerAccessCode();
    }

    setSubmitting(true);
    try {
      const couponCode = appliedCoupon?.code || '';
      let resp: Response;
      try {
        resp = await fetch('/api/stripe/create-checkout-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer: validation.customer,
            items,
            couponCode,
          }),
        });
      } catch {
        setError(
          'No se pudo contactar al servidor de pagos. Verifica tu conexión a internet e inténtalo nuevamente.'
        );
        return;
      }

      const contentType = resp.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      const data = isJson ? await resp.json().catch(() => null) : null;

      if (!isJson || !data) {
        setError(
          `El servidor de pagos (/api/stripe) devolvió una respuesta no válida (HTTP ${resp.status}). Si desplegaste en Vercel, asegúrate de subir la carpeta /api y volver a desplegar con STRIPE_SECRET_KEY configurada.`
        );
        return;
      }

      if (!resp.ok || !data?.url || !data?.sessionId) {
        setError(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `Stripe no pudo iniciar el cobro (HTTP ${resp.status}). Verifica tu configuración e inténtalo nuevamente.`
        );
        return;
      }

      saveCustomerAccessCodeToDevice(effectiveCustomerCode);
      onCustomerAccessCodeChange(effectiveCustomerCode);

      try {
        await createCustomerOrder({
          folio: data.folio,
          customer: data.customer || validation.customer,
          items: data.items || items,
          subtotal: data.totals?.subtotal ?? totals.subtotal,
          discount: data.totals?.discount ?? totals.discount,
          couponCode: data.couponCode ?? couponCode,
          shippingCost: data.totals?.shippingCost ?? totals.shippingCost,
          freeShipping: data.totals?.freeShipping ?? totals.freeShipping,
          total: data.totals?.total ?? totals.total,
          paymentMethod: 'stripe',
          stripeSessionId: data.sessionId,
          customerAccessCode: effectiveCustomerCode,
        });
      } catch (fsErr) {
        console.error('Order Firestore save warning:', fsErr);
      }

      try {
        sessionStorage.setItem(
          'aion_pending_checkout',
          JSON.stringify({
            sessionId: data.sessionId,
            folio: data.folio,
            customerName: validation.customer.customerName,
            shippingAddress: validation.customer.customerAddress,
            total: data.totals?.total ?? totals.total,
          })
        );
      } catch {
        // Ignore storage restrictions
      }

      const isInIframe = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();

      setPendingStripeSession({
        sessionId: data.sessionId,
        url: data.url,
        folio: data.folio,
        total: data.totals?.total ?? totals.total,
        addressLine: validation.customer.customerAddress,
        customerAccessCode: effectiveCustomerCode,
      });

      if (!isInIframe) {
        window.location.assign(data.url);
      } else {
        onNotify(`Pedido ${data.folio} listo para pagar en Stripe`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyInlineSession = async () => {
    if (!pendingStripeSession) return;
    setVerifying(true);
    setError('');
    try {
      const resp = await fetch(
        `/api/stripe/verify-session?session_id=${encodeURIComponent(pendingStripeSession.sessionId)}`
      );
      const contentType = resp.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await resp.json().catch(() => null)
        : null;
      if (!resp.ok || !data) {
        setError(
          (typeof data?.error === 'string' && data.error) ||
            'No se pudo verificar el estado del pago todavía.'
        );
        return;
      }
      if (data.paymentStatus === 'pagado' || data.paymentStatus === 'oxxo_pendiente') {
        setPendingStripeSession(null);
        onClose();
        onPaymentVerified(data as VerifiedStripeSession);
      } else {
        setError(
          'Tu pago aún aparece como pendiente en Stripe. Completa el pago en la pestaña de Stripe y vuelve a presionar verificar.'
        );
      }
    } catch {
      setError('No se pudo consultar Stripe en este momento.');
    } finally {
      setVerifying(false);
    }
  };

  const handleCloseAll = () => {
    setError('');
    setPendingStripeSession(null);
    onClose();
  };

  const inputClass =
    'w-full min-h-[42px] px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-all';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={handleCloseAll}
    >
      <div
        className="bg-white w-full sm:max-w-2xl rounded-t-[16px] sm:rounded-[16px] max-h-[94dvh] flex flex-col overflow-hidden border border-[#d9d9de] shadow-clerk-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#d9d9de]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-4 border-b border-[#d9d9de] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-xl font-semibold text-[#131316] tracking-[-0.015em]">
              {pendingStripeSession ? 'Completa tu pago en Stripe' : 'Datos de envío y pago'}
            </h3>
            <p className="text-xs text-[#5e5f6e] mt-0.5">
              {pendingStripeSession
                ? `Pedido ${pendingStripeSession.folio} registrado · Pago cifrado con Stripe`
                : 'Completa tu dirección exacta para garantizar la entrega sin errores.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] hover:border-[#9394a1] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {pendingStripeSession ? (
          <div className="p-6 overflow-y-auto space-y-5">
            <div className="bg-[#212126] bg-clerk-dark-radial text-white rounded-[16px] shadow-clerk-dark p-6 text-center space-y-2">
              <div className="w-11 h-11 rounded-[8px] bg-[#2f3037] shadow-clerk-dark-elevated text-[#5de3ff] flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <div className="font-mono text-[11px] font-medium text-[#5de3ff] tracking-[0.08em] uppercase">
                Folio reservado · {pendingStripeSession.folio}
              </div>
              <div className="text-4xl font-bold text-white tabular-nums tracking-[-0.03em]">
                {formatMXN(pendingStripeSession.total)}
              </div>
              <p className="text-xs text-[#9394a1] max-w-md mx-auto leading-relaxed">
                Envío a: <span className="font-medium text-white">{pendingStripeSession.addressLine}</span>
              </p>
              {pendingStripeSession.customerAccessCode && (
                <div className="pt-2 mt-2 border-t border-white/10 inline-flex items-center gap-2 text-xs text-[#9394a1]">
                  <KeyRound className="w-3.5 h-3.5 text-[#5de3ff]" />
                  <span>Código para ver tus pedidos:</span>
                  <span className="font-mono font-semibold text-white">
                    {pendingStripeSession.customerAccessCode}
                  </span>
                </div>
              )}
            </div>

            {error && (
              <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-4 py-3">
                {error}
              </p>
            )}

            <div className="space-y-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              <a
                href={pendingStripeSession.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] py-3 px-5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                <span>Abrir pasarela segura de Stripe</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <button
                type="button"
                disabled={verifying}
                onClick={handleVerifyInlineSession}
                className="w-full min-h-[44px] py-2.5 px-4 bg-white border border-[#d9d9de] hover:border-[#9394a1] text-[#131316] text-sm font-medium rounded-[6px] shadow-clerk-outline transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {verifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
                    <span>Verificando pago en Stripe...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#6c47ff]" />
                    <span>Ya realicé mi pago · Confirmar pedido</span>
                  </>
                )}
              </button>

              <a
                href={buildWhatsAppSupportUrl(
                  config.whatsappNumber,
                  `el pago de mi pedido ${pendingStripeSession.folio}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[40px] py-2 px-4 bg-[#f7f7f8] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] text-xs font-medium rounded-[6px] transition-colors flex items-center justify-center gap-1.5"
              >
                <Headphones className="w-4 h-4 text-[#15803d]" />
                <span>¿Necesitas ayuda? Soporte por WhatsApp</span>
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
              {/* Collapsible Order Summary on Mobile, Always Open on Desktop */}
              <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setSummaryOpen((v) => !v)}
                  className="sm:hidden w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-[#5e5f6e]">
                    <span>
                      {items.length} {items.length === 1 ? 'artículo' : 'artículos'} ·{' '}
                      {totals.freeShipping
                        ? 'Envío gratis'
                        : `Envío ${formatMXN(totals.shippingCost)}`}
                    </span>
                    {summaryOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="text-lg font-bold text-[#131316] tabular-nums">
                    {formatMXN(totals.total)}
                  </span>
                </button>

                <div
                  className={`${
                    summaryOpen ? 'block' : 'hidden'
                  } sm:block p-4 pt-3 sm:pt-4 border-t sm:border-t-0 border-[#d9d9de] space-y-2`}
                >
                  {items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3">
                      <span className="text-[#131316] truncate">
                        {item.type === 'individual'
                          ? `[${item.aromaCodigo}] ${item.aromaNombre} ×${item.quantity}`
                          : item.type === 'promo'
                          ? `Paquete ${item.required}×${item.payFor} (${item.volume})`
                          : `${item.productName} (${item.aromaCodigo}) ×${item.quantity}`}
                      </span>
                      <span className="font-mono text-[#131316] font-medium tabular-nums shrink-0">
                        {formatMXN(item.total)}
                      </span>
                    </div>
                  ))}
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-[#15803d] font-medium pt-1 border-t border-[#d9d9de]">
                      <span>Cupón {appliedCoupon?.code}</span>
                      <span className="font-mono tabular-nums">-{formatMXN(totals.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#5e5f6e]">
                    <span>Envío a domicilio</span>
                    <span className="font-mono tabular-nums text-[#131316] font-medium">
                      {totals.freeShipping ? 'GRATIS' : formatMXN(totals.shippingCost)}
                    </span>
                  </div>
                  <div className="hidden sm:flex justify-between items-baseline pt-2 border-t border-[#d9d9de] font-semibold text-[#131316]">
                    <span>Total a pagar</span>
                    <span className="text-2xl font-bold tabular-nums tracking-[-0.025em]">
                      {formatMXN(totals.total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 1: Contact Details */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6c47ff]">
                  <User className="w-3.5 h-3.5" />
                  <span>1. Datos de contacto y notificaciones</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Nombre completo de quien recibe *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      enterKeyHint="next"
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nombre y apellidos (ej. Mariana López Hernández)"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Correo electrónico *
                    </label>
                    <input
                      type="email"
                      inputMode="email"
                      required
                      autoComplete="email"
                      enterKeyHint="next"
                      maxLength={160}
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      className={inputClass}
                    />
                    <span className="text-[11px] text-[#747686] mt-1 block">
                      Para tu recibo oficial de Stripe
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Teléfono / WhatsApp (10 dígitos) *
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
                      className={inputClass}
                    />
                    <span className="text-[11px] text-[#747686] mt-1 block">
                      Para paquetería y avisos por WhatsApp
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Full Structured Shipping Address */}
              <div className="space-y-3 pt-4 border-t border-[#eeeef0]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6c47ff]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>2. Dirección de entrega completa</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Calle *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="address-line1"
                      enterKeyHint="next"
                      maxLength={160}
                      value={street}
                      onChange={(e) => setStreet(e.target.value)}
                      placeholder="Ej. Av. Paseo de la Reforma"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Núm. exterior *
                    </label>
                    <input
                      type="text"
                      required
                      enterKeyHint="next"
                      maxLength={30}
                      value={exteriorNumber}
                      onChange={(e) => setExteriorNumber(e.target.value)}
                      placeholder="Ej. 245 (o S/N)"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Núm. interior / Depto (opcional)
                    </label>
                    <input
                      type="text"
                      autoComplete="address-line2"
                      enterKeyHint="next"
                      maxLength={30}
                      value={interiorNumber}
                      onChange={(e) => setInteriorNumber(e.target.value)}
                      placeholder="Ej. Depto 4B, Torre Norte"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Colonia / Fraccionamiento *
                    </label>
                    <input
                      type="text"
                      required
                      enterKeyHint="next"
                      maxLength={120}
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Ej. Col. Juárez"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Código Postal *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      autoComplete="postal-code"
                      enterKeyHint="next"
                      maxLength={5}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
                      placeholder="5 dígitos"
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Ciudad / Municipio *
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="address-level2"
                      enterKeyHint="next"
                      maxLength={100}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Ej. Monterrey"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Estado *
                    </label>
                    <select
                      required
                      autoComplete="address-level1"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Selecciona un estado...</option>
                      {MEXICAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Referencias del domicilio (entre calles, fachada, horario) *
                    </label>
                    <input
                      type="text"
                      required
                      enterKeyHint="next"
                      maxLength={300}
                      value={references}
                      onChange={(e) => setReferences(e.target.value)}
                      placeholder="Ej. Casa color crema, reja negra, entre calle Hidalgo y Allende"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Notas adicionales del pedido (opcional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Indicaciones especiales, aroma alternativo o mensaje de regalo..."
                      className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-all resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Passwordless Customer Access Code */}
              <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#131316]">
                    <KeyRound className="w-3.5 h-3.5 text-[#6c47ff] shrink-0" />
                    <span>Código personal para tu historial de pedidos</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUseCustomCode((prev) => !prev);
                      setError('');
                    }}
                    className="text-xs font-medium text-[#6c47ff] hover:underline cursor-pointer"
                  >
                    {useCustomCode
                      ? 'Usar código automático'
                      : customerAccessCode
                      ? 'Cambiar código'
                      : '¿Ya tienes un código?'}
                  </button>
                </div>

                {useCustomCode ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={customCodeInput}
                      onChange={(e) => setCustomCodeInput(e.target.value.toUpperCase())}
                      placeholder="Ej. CLI-7K4M-9X2P"
                      maxLength={24}
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      className={`${inputClass} font-mono uppercase tracking-[0.06em] bg-white`}
                    />
                    <p className="text-[11px] text-[#5e5f6e] leading-relaxed">
                      Ingresa el código de otro dispositivo para guardar este pedido junto a tu historial anterior.
                    </p>
                  </div>
                ) : customerAccessCode ? (
                  <p className="text-xs text-[#5e5f6e] leading-relaxed">
                    Este pedido se vinculará automáticamente a tu código{' '}
                    <span className="font-mono font-semibold text-[#131316] bg-white px-1.5 py-0.5 rounded-[4px] border border-[#d9d9de]">
                      {customerAccessCode}
                    </span>{' '}
                    para que puedas consultarlo desde cualquier dispositivo sin iniciar sesión.
                  </p>
                ) : (
                  <p className="text-xs text-[#5e5f6e] leading-relaxed">
                    Al continuar generaremos un código personal único (sin correo ni contraseña) para que puedas consultar tus pedidos desde cualquier celular o navegador.
                  </p>
                )}
              </div>

              {error && (
                <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-4 py-3">
                  {error}
                </p>
              )}
            </div>

            <div className="px-5 sm:px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#d9d9de] bg-[#f7f7f8] space-y-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-3 px-5 bg-[#6c47ff] hover:bg-[#5b38eb] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Conectando con Stripe...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Pagar de forma segura · {formatMXN(totals.total)}</span>
                  </>
                )}
              </button>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5e5f6e]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#6c47ff] shrink-0" />
                  <span>
                    Pago cifrado con Stripe ·{' '}
                    <button
                      type="button"
                      onClick={onOpenPrivacy}
                      className="text-[#131316] underline hover:text-[#6c47ff] cursor-pointer"
                    >
                      Aviso de Privacidad
                    </button>
                  </span>
                </span>
                <a
                  href={supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#131316] hover:text-[#6c47ff] font-medium"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#15803d]" />
                  <span>Soporte por WhatsApp</span>
                </a>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
