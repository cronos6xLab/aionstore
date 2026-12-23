import { useEffect, useState, type FormEvent } from 'react';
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
  Receipt,
  RotateCcw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  buildWhatsAppSupportUrl,
  calculateCartTotals,
  formatMXN,
  formatShippingAddressLine,
  getTotalCartUnits,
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
const SHIPPING_DRAFT_KEY = 'aion_shipping_draft_v1';

interface ShippingDraft {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  street: string;
  exteriorNumber: string;
  interiorNumber: string;
  neighborhood: string;
  postalCode: string;
  city: string;
  stateName: string;
  references: string;
}

type FieldKey =
  | 'customerName'
  | 'customerEmail'
  | 'customerPhone'
  | 'street'
  | 'exteriorNumber'
  | 'neighborhood'
  | 'postalCode'
  | 'city'
  | 'stateName'
  | 'customCode';

function loadShippingDraft(): Partial<ShippingDraft> {
  try {
    const raw = window.localStorage.getItem(SHIPPING_DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<ShippingDraft>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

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
  const initialDraft = loadShippingDraft();
  const [customerName, setCustomerName] = useState(initialDraft.customerName || '');
  const [customerEmail, setCustomerEmail] = useState(initialDraft.customerEmail || '');
  const [customerPhone, setCustomerPhone] = useState(initialDraft.customerPhone || '');

  const [street, setStreet] = useState(initialDraft.street || '');
  const [exteriorNumber, setExteriorNumber] = useState(initialDraft.exteriorNumber || '');
  const [interiorNumber, setInteriorNumber] = useState(initialDraft.interiorNumber || '');
  const [neighborhood, setNeighborhood] = useState(initialDraft.neighborhood || '');
  const [postalCode, setPostalCode] = useState(initialDraft.postalCode || '');
  const [city, setCity] = useState(initialDraft.city || '');
  const [stateName, setStateName] = useState(initialDraft.stateName || '');
  const [references, setReferences] = useState(initialDraft.references || '');
  const [customerNotes, setCustomerNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldKey, string>>>({});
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

  useEffect(() => {
    try {
      const draft: ShippingDraft = {
        customerName,
        customerEmail,
        customerPhone,
        street,
        exteriorNumber,
        interiorNumber,
        neighborhood,
        postalCode,
        city,
        stateName,
        references,
      };
      const hasAny = Object.values(draft).some((v) => v.trim().length > 0);
      if (hasAny) {
        window.localStorage.setItem(SHIPPING_DRAFT_KEY, JSON.stringify(draft));
      } else {
        window.localStorage.removeItem(SHIPPING_DRAFT_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [
    customerName,
    customerEmail,
    customerPhone,
    street,
    exteriorNumber,
    interiorNumber,
    neighborhood,
    postalCode,
    city,
    stateName,
    references,
  ]);

  if (!open) return null;

  const totals = calculateCartTotals(items, appliedCoupon, config);
  const totalUnits = getTotalCartUnits(items);
  const supportUrl = buildWhatsAppSupportUrl(
    config.whatsappNumber,
    'mi pedido y datos de envío'
  );
  const hasSavedDraftData = Boolean(
    customerName ||
      customerEmail ||
      customerPhone ||
      street ||
      exteriorNumber ||
      neighborhood ||
      postalCode ||
      city ||
      stateName ||
      references
  );

  const clearFieldError = (key: FieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleClearDraft = () => {
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setStreet('');
    setExteriorNumber('');
    setInteriorNumber('');
    setNeighborhood('');
    setPostalCode('');
    setCity('');
    setStateName('');
    setReferences('');
    setCustomerNotes('');
    setFieldErrors({});
    setError('');
    try {
      window.localStorage.removeItem(SHIPPING_DRAFT_KEY);
    } catch {
      // Ignore
    }
    onNotify('Datos de envío limpiados');
  };

  const validateForm = ():
    | { ok: true; customer: CustomerCheckoutInput }
    | {
        ok: false;
        message: string;
        errors: Partial<Record<FieldKey, string>>;
        firstField: FieldKey;
      } => {
    const errors: Partial<Record<FieldKey, string>> = {};
    const cleanName = customerName.trim();
    const cleanEmail = customerEmail.trim().toLowerCase();
    const cleanPhone = customerPhone.trim();
    const phoneDigits = cleanPhone.replace(/[^0-9]/g, '');

    if (cleanName.length < 3 || !cleanName.includes(' ')) {
      errors.customerName = 'Ingresa tu nombre y apellido completos para la guía de envío.';
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      errors.customerEmail = 'Ingresa un correo electrónico válido para tu comprobante.';
    }
    if (phoneDigits.length < 10) {
      errors.customerPhone = 'Ingresa un teléfono / WhatsApp de al menos 10 dígitos.';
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
      errors.street = 'Ingresa el nombre de la calle.';
    }
    if (shippingAddress.exteriorNumber.length < 1) {
      errors.exteriorNumber = 'Ingresa el número exterior (o escribe S/N).';
    }
    if (shippingAddress.neighborhood.length < 2) {
      errors.neighborhood = 'Ingresa la colonia o fraccionamiento.';
    }
    if (!POSTAL_REGEX.test(shippingAddress.postalCode)) {
      errors.postalCode = 'El código postal debe tener exactamente 5 dígitos.';
    }
    if (shippingAddress.city.length < 2) {
      errors.city = 'Ingresa la ciudad o municipio.';
    }
    if (shippingAddress.state.length < 2) {
      errors.stateName = 'Selecciona tu estado.';
    }

    const orderedKeys: FieldKey[] = [
      'customerName',
      'customerEmail',
      'customerPhone',
      'street',
      'exteriorNumber',
      'neighborhood',
      'postalCode',
      'city',
      'stateName',
    ];
    const firstField = orderedKeys.find((k) => Boolean(errors[k]));
    if (firstField) {
      return {
        ok: false,
        message: errors[firstField] || 'Revisa los campos marcados en rojo.',
        errors,
        firstField,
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

  const focusField = (field: FieldKey) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(`checkout-field-${field}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const validation = validateForm();
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      setError(validation.message);
      focusField(validation.firstField);
      return;
    }

    let effectiveCustomerCode = '';
    if (useCustomCode && customCodeInput.trim()) {
      const normalized = normalizeCustomerAccessCode(customCodeInput);
      if (!isValidCustomerAccessCodeFormat(normalized)) {
        const msg =
          'El código personal debe tener formato válido (ej. CLI-7K4M-9X2P) o deja el campo vacío para generar uno nuevo.';
        setFieldErrors({ customCode: msg });
        setError(msg);
        focusField('customCode');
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
            customerAccessCode: effectiveCustomerCode,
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
          'No pudimos abrir la pasarela de pago en este momento. Intenta nuevamente en unos segundos o escríbenos por WhatsApp para ayudarte.'
        );
        return;
      }

      if (!resp.ok || !data?.url || !data?.sessionId) {
        setError(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : 'No pudimos iniciar el cobro en este momento. Por favor intenta de nuevo o contáctanos por WhatsApp.'
        );
        return;
      }

      saveCustomerAccessCodeToDevice(effectiveCustomerCode);
      onCustomerAccessCodeChange(effectiveCustomerCode);

      try {
        await createCustomerOrder({
          orderId: data.orderId,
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
          collabChannelId: data.collabChannelId || '',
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
    'w-full min-h-[42px] px-3 py-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#9D9488] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white transition-all';

  const getFieldClass = (key: FieldKey, extra = '') =>
    `${inputClass} ${
      fieldErrors[key]
        ? 'border-[#b91c1c] bg-[#fef2f2]/40 focus:border-[#b91c1c] focus:ring-[#b91c1c]/20'
        : ''
    } ${extra}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={handleCloseAll}
    >
      <div
        className="bg-white w-full sm:max-w-2xl rounded-t-[18px] sm:rounded-[18px] max-h-[94dvh] flex flex-col overflow-hidden border border-[#E6DFD5] shadow-boutique-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#D8CFC2]" aria-hidden="true" />
        </div>

        <div className="px-5 sm:px-6 py-4 border-b border-[#E6DFD5] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-2xl font-semibold text-[#161412] leading-tight">
              {pendingStripeSession ? 'Completa tu pago en Stripe' : 'Datos de envío y pago'}
            </h3>
            <p className="text-xs text-[#5C564E] mt-0.5">
              {pendingStripeSession
                ? `Pedido ${pendingStripeSession.folio} registrado · Pago cifrado con Stripe`
                : 'Completa tu dirección exacta para garantizar una entrega sin contratiempos.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-[8px] border border-[#E6DFD5] text-[#5C564E] hover:text-[#161412] hover:border-[#C5B9A7] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {pendingStripeSession ? (
          <div className="p-6 overflow-y-auto space-y-5">
            <div className="bg-[#1B1815] bg-atelier-dark-radial text-white rounded-[16px] shadow-boutique-dark p-6 text-center space-y-2">
              <div className="w-11 h-11 rounded-[10px] bg-[#2B251F] shadow-boutique-dark-elevated text-[#D4B47A] flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <div className="font-mono text-[11px] font-medium text-[#D4B47A] tracking-[0.08em] uppercase">
                Folio reservado · {pendingStripeSession.folio}
              </div>
              <div className="text-4xl font-bold text-white tabular-nums tracking-[-0.03em]">
                {formatMXN(pendingStripeSession.total)}
              </div>
              <p className="text-xs text-[#C5B9A7] max-w-md mx-auto leading-relaxed">
                Envío a:{' '}
                <span className="font-medium text-white">
                  {pendingStripeSession.addressLine}
                </span>
              </p>
              {pendingStripeSession.customerAccessCode && (
                <div className="pt-2 mt-2 border-t border-white/10 inline-flex items-center gap-2 text-xs text-[#C5B9A7]">
                  <KeyRound className="w-3.5 h-3.5 text-[#D4B47A]" />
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
                className="w-full min-h-[46px] py-3 px-5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold transition-colors flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                <span>Abrir pasarela segura de Stripe</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <button
                type="button"
                disabled={verifying}
                onClick={handleVerifyInlineSession}
                className="w-full min-h-[44px] py-2.5 px-4 bg-white border border-[#E6DFD5] hover:border-[#C5B9A7] text-[#161412] text-sm font-medium rounded-[8px] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {verifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#8C6A3B]" />
                    <span>Verificando pago en Stripe...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#8C6A3B]" />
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
                className="w-full min-h-[40px] py-2 px-4 bg-[#FAF8F4] border border-[#E6DFD5] text-[#5C564E] hover:text-[#161412] text-xs font-medium rounded-[8px] transition-colors flex items-center justify-center gap-1.5"
              >
                <Headphones className="w-4 h-4 text-[#1F6B48]" />
                <span>¿Necesitas ayuda? Soporte por WhatsApp</span>
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 overflow-hidden">
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
              {/* Collapsible Order Summary on Mobile, Always Open on Desktop */}
              <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-[12px] overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setSummaryOpen((v) => !v)}
                  className="sm:hidden w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-[#5C564E]">
                    <span>
                      {totalUnits} {totalUnits === 1 ? 'unidad' : 'unidades'} ·{' '}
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
                  <span className="text-lg font-bold text-[#161412] tabular-nums">
                    {formatMXN(totals.total)}
                  </span>
                </button>

                <div
                  className={`${
                    summaryOpen ? 'block' : 'hidden'
                  } sm:block p-4 pt-3 sm:pt-4 border-t sm:border-t-0 border-[#E6DFD5] space-y-2`}
                >
                  {items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3">
                      <span className="text-[#161412] truncate">
                        {item.type === 'individual'
                          ? `${item.aromaNombre} ×${item.quantity}`
                          : item.type === 'promo'
                          ? `Paquete ${item.required}×${item.payFor} (${item.volume})`
                          : `${item.productName} (${item.aromaNombre}) ×${item.quantity}`}
                      </span>
                      <span className="text-[#161412] font-medium tabular-nums shrink-0">
                        {formatMXN(item.total)}
                      </span>
                    </div>
                  ))}
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-[#1F6B48] font-medium pt-1 border-t border-[#E6DFD5]">
                      <span>Cupón {appliedCoupon?.code}</span>
                      <span className="tabular-nums">-{formatMXN(totals.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#5C564E]">
                    <span>Envío a domicilio</span>
                    <span className="tabular-nums text-[#161412] font-medium">
                      {totals.freeShipping ? 'GRATIS' : formatMXN(totals.shippingCost)}
                    </span>
                  </div>
                  <div className="hidden sm:flex justify-between items-baseline pt-2 border-t border-[#E6DFD5] font-semibold text-[#161412]">
                    <span>Total a pagar</span>
                    <span className="text-2xl font-bold tabular-nums tracking-[-0.02em]">
                      {formatMXN(totals.total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 1: Contact Details */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#8C6A3B]">
                    <User className="w-3.5 h-3.5" />
                    <span>1. Datos de contacto</span>
                  </div>
                  {hasSavedDraftData && (
                    <button
                      type="button"
                      onClick={handleClearDraft}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7D766C] hover:text-[#161412] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Limpiar datos guardados</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-field-customerName"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Nombre completo de quien recibe *
                    </label>
                    <input
                      id="checkout-field-customerName"
                      type="text"
                      required
                      autoComplete="name"
                      enterKeyHint="next"
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        clearFieldError('customerName');
                      }}
                      placeholder="Nombre y apellidos (ej. Mariana López Hernández)"
                      aria-invalid={Boolean(fieldErrors.customerName)}
                      className={getFieldClass('customerName')}
                    />
                    {fieldErrors.customerName && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.customerName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-field-customerEmail"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Correo electrónico *
                    </label>
                    <input
                      id="checkout-field-customerEmail"
                      type="email"
                      inputMode="email"
                      required
                      autoComplete="email"
                      enterKeyHint="next"
                      maxLength={160}
                      value={customerEmail}
                      onChange={(e) => {
                        setCustomerEmail(e.target.value);
                        clearFieldError('customerEmail');
                      }}
                      placeholder="correo@ejemplo.com"
                      aria-invalid={Boolean(fieldErrors.customerEmail)}
                      className={getFieldClass('customerEmail')}
                    />
                    {fieldErrors.customerEmail ? (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.customerEmail}</p>
                    ) : (
                      <span className="text-[11px] text-[#7D766C] mt-1 block">
                        Para tu recibo oficial de pago
                      </span>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-field-customerPhone"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Teléfono / WhatsApp (10 dígitos) *
                    </label>
                    <input
                      id="checkout-field-customerPhone"
                      type="tel"
                      inputMode="tel"
                      required
                      autoComplete="tel"
                      enterKeyHint="next"
                      maxLength={30}
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        clearFieldError('customerPhone');
                      }}
                      placeholder="Ej. 81 1234 5678"
                      aria-invalid={Boolean(fieldErrors.customerPhone)}
                      className={getFieldClass('customerPhone')}
                    />
                    {fieldErrors.customerPhone ? (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.customerPhone}</p>
                    ) : (
                      <span className="text-[11px] text-[#7D766C] mt-1 block">
                        Para paquetería y avisos por WhatsApp
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 2: Structured Shipping Address */}
              <div className="space-y-3 pt-4 border-t border-[#EFE9DF]">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#8C6A3B]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>2. Dirección de entrega</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor="checkout-field-street"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Calle *
                    </label>
                    <input
                      id="checkout-field-street"
                      type="text"
                      required
                      autoComplete="address-line1"
                      enterKeyHint="next"
                      maxLength={160}
                      value={street}
                      onChange={(e) => {
                        setStreet(e.target.value);
                        clearFieldError('street');
                      }}
                      placeholder="Ej. Av. Paseo de la Reforma"
                      aria-invalid={Boolean(fieldErrors.street)}
                      className={getFieldClass('street')}
                    />
                    {fieldErrors.street && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.street}</p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="checkout-field-exteriorNumber"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Núm. exterior *
                    </label>
                    <input
                      id="checkout-field-exteriorNumber"
                      type="text"
                      required
                      enterKeyHint="next"
                      maxLength={30}
                      value={exteriorNumber}
                      onChange={(e) => {
                        setExteriorNumber(e.target.value);
                        clearFieldError('exteriorNumber');
                      }}
                      placeholder="Ej. 245 (o S/N)"
                      aria-invalid={Boolean(fieldErrors.exteriorNumber)}
                      className={getFieldClass('exteriorNumber')}
                    />
                    {fieldErrors.exteriorNumber && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">
                        {fieldErrors.exteriorNumber}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-[#161412] mb-1">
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
                    <label
                      htmlFor="checkout-field-neighborhood"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Colonia / Fraccionamiento *
                    </label>
                    <input
                      id="checkout-field-neighborhood"
                      type="text"
                      required
                      enterKeyHint="next"
                      maxLength={120}
                      value={neighborhood}
                      onChange={(e) => {
                        setNeighborhood(e.target.value);
                        clearFieldError('neighborhood');
                      }}
                      placeholder="Ej. Col. Juárez"
                      aria-invalid={Boolean(fieldErrors.neighborhood)}
                      className={getFieldClass('neighborhood')}
                    />
                    {fieldErrors.neighborhood && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.neighborhood}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-field-postalCode"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Código Postal *
                    </label>
                    <input
                      id="checkout-field-postalCode"
                      type="text"
                      inputMode="numeric"
                      required
                      autoComplete="postal-code"
                      enterKeyHint="next"
                      maxLength={5}
                      value={postalCode}
                      onChange={(e) => {
                        setPostalCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 5));
                        clearFieldError('postalCode');
                      }}
                      placeholder="5 dígitos"
                      aria-invalid={Boolean(fieldErrors.postalCode)}
                      className={getFieldClass('postalCode', 'font-mono tabular-nums')}
                    />
                    {fieldErrors.postalCode && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.postalCode}</p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="checkout-field-city"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Ciudad / Municipio *
                    </label>
                    <input
                      id="checkout-field-city"
                      type="text"
                      required
                      autoComplete="address-level2"
                      enterKeyHint="next"
                      maxLength={100}
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        clearFieldError('city');
                      }}
                      placeholder="Ej. Monterrey"
                      aria-invalid={Boolean(fieldErrors.city)}
                      className={getFieldClass('city')}
                    />
                    {fieldErrors.city && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.city}</p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="checkout-field-stateName"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Estado *
                    </label>
                    <select
                      id="checkout-field-stateName"
                      required
                      autoComplete="address-level1"
                      value={stateName}
                      onChange={(e) => {
                        setStateName(e.target.value);
                        clearFieldError('stateName');
                      }}
                      aria-invalid={Boolean(fieldErrors.stateName)}
                      className={getFieldClass('stateName')}
                    >
                      <option value="">Selecciona un estado...</option>
                      {MEXICAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.stateName && (
                      <p className="text-[11px] text-[#b91c1c] mt-1">{fieldErrors.stateName}</p>
                    )}
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor="checkout-field-references"
                      className="block text-xs font-medium text-[#161412] mb-1"
                    >
                      Referencias del domicilio (opcional)
                    </label>
                    <input
                      id="checkout-field-references"
                      type="text"
                      enterKeyHint="next"
                      maxLength={300}
                      value={references}
                      onChange={(e) => setReferences(e.target.value)}
                      placeholder="Ej. Casa color crema, reja negra, entre calle Hidalgo y Allende"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-[#161412] mb-1">
                      Notas adicionales del pedido (opcional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Indicaciones especiales, aroma alternativo o mensaje de regalo..."
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#E6DFD5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#9D9488] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white transition-all resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Passwordless Customer Access Code */}
              <div className="bg-[#FAF8F4] border border-[#E6DFD5] rounded-[12px] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#161412]">
                    <KeyRound className="w-3.5 h-3.5 text-[#8C6A3B] shrink-0" />
                    <span>Código personal para tu historial de pedidos</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUseCustomCode((prev) => !prev);
                      setError('');
                      clearFieldError('customCode');
                    }}
                    className="text-xs font-medium text-[#8C6A3B] hover:underline cursor-pointer"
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
                      id="checkout-field-customCode"
                      type="text"
                      value={customCodeInput}
                      onChange={(e) => {
                        setCustomCodeInput(e.target.value.toUpperCase());
                        clearFieldError('customCode');
                      }}
                      placeholder="Ej. CLI-7K4M-9X2P"
                      maxLength={24}
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-invalid={Boolean(fieldErrors.customCode)}
                      className={getFieldClass(
                        'customCode',
                        'font-mono uppercase tracking-[0.06em] bg-white'
                      )}
                    />
                    {fieldErrors.customCode && (
                      <p className="text-[11px] text-[#b91c1c]">{fieldErrors.customCode}</p>
                    )}
                    <p className="text-[11px] text-[#5C564E] leading-relaxed">
                      Ingresa el código de otro dispositivo para guardar este pedido junto a tu historial anterior.
                    </p>
                  </div>
                ) : customerAccessCode ? (
                  <p className="text-xs text-[#5C564E] leading-relaxed">
                    Este pedido se vinculará automáticamente a tu código{' '}
                    <span className="font-mono font-semibold text-[#161412] bg-white px-1.5 py-0.5 rounded-[5px] border border-[#E6DFD5]">
                      {customerAccessCode}
                    </span>{' '}
                    para que puedas consultarlo desde cualquier dispositivo sin iniciar sesión.
                  </p>
                ) : (
                  <p className="text-xs text-[#5C564E] leading-relaxed">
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

            <div className="px-5 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#E6DFD5] bg-[#FAF8F4] space-y-2.5">
              {/* Accepted Payment Methods Strip */}
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#5C564E]">
                <span className="inline-flex items-center gap-1 text-[#161412]">
                  <CreditCard className="w-3.5 h-3.5 text-[#8C6A3B]" />
                  <span>Tarjeta crédito / débito</span>
                </span>
                <span className="text-[#D8CFC2]" aria-hidden="true">·</span>
                <span>Apple Pay / Google Pay</span>
                <span className="text-[#D8CFC2]" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#161412]">
                  <Receipt className="w-3.5 h-3.5 text-[#8C6A3B]" />
                  <span>Efectivo OXXO</span>
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] py-3 px-5 bg-[#161412] hover:bg-[#2B2621] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium rounded-[8px] shadow-boutique-card transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#D4B47A]" />
                    <span>Conectando con Stripe...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 text-[#D4B47A]" />
                    <span>Pagar de forma segura · {formatMXN(totals.total)}</span>
                  </>
                )}
              </button>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5C564E]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#8C6A3B] shrink-0" />
                  <span>
                    Pago cifrado con Stripe ·{' '}
                    <button
                      type="button"
                      onClick={onOpenPrivacy}
                      className="text-[#161412] underline hover:text-[#8C6A3B] cursor-pointer"
                    >
                      Aviso de Privacidad
                    </button>
                  </span>
                </span>
                <a
                  href={supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#161412] hover:text-[#8C6A3B] font-medium"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#1F6B48]" />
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
