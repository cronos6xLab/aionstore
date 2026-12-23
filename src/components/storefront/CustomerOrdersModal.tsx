import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Headphones,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { CONCENTRATIONS } from '../../data/defaults';
import {
  buildWhatsAppSupportUrl,
  calculatePackageTotal,
  formatMXN,
  getCarrierTrackingUrl,
  getUnitBasePrice,
} from '../../lib/pricing';
import {
  clearCustomerAccessCodeFromDevice,
  generateCustomerAccessCode,
  getVerifiedPaymentSessionsFromBrowser,
  isValidCustomerAccessCodeFormat,
  normalizeCustomerAccessCode,
  saveCustomerAccessCodeToDevice,
  subscribeCustomerPortalOrders,
} from '../../lib/storeService';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  CartItem,
  CustomerPortalOrder,
  OrderStatus,
  PaymentStatus,
  PromoAromaSelection,
  StoreConfig,
} from '../../types';

interface CustomerOrdersModalProps {
  open: boolean;
  onClose: () => void;
  accessCode: string;
  onAccessCodeChange: (nextCode: string) => void;
  config: StoreConfig;
  aromas: Aroma[];
  bottles: BottleModel[];
  bodyCare: BodyCareProduct[];
  onReorderItems: (items: CartItem[]) => void;
  onNotify: (msg: string) => void;
}

const PROGRESS_STEPS: Array<{ key: string; label: string }> = [
  { key: 'recibido', label: 'Recibido' },
  { key: 'preparando', label: 'Preparando' },
  { key: 'enviado', label: 'Enviado' },
  { key: 'entregado', label: 'Entregado' },
];

function getProgressStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'entregado':
      return 3;
    case 'enviado':
      return 2;
    case 'confirmado':
    case 'preparando':
      return 1;
    case 'cancelado':
      return -1;
    default:
      return 0;
  }
}

function getPaymentBadge(paymentStatus: PaymentStatus): {
  label: string;
  className: string;
} {
  switch (paymentStatus) {
    case 'pagado':
      return { label: 'Pagado', className: 'bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]' };
    case 'oxxo_pendiente':
      return {
        label: 'OXXO pendiente',
        className: 'bg-[#fffbeb] text-[#92400e] border border-[#fde68a]',
      };
    case 'fallido':
      return {
        label: 'Pago fallido',
        className: 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]',
      };
    case 'reembolsado':
      return {
        label: 'Reembolsado',
        className: 'bg-[#eeeef0] text-[#5e5f6e] border border-[#d9d9de]',
      };
    default:
      return {
        label: 'Validando pago',
        className: 'bg-[#f7f7f8] text-[#5e5f6e] border border-[#d9d9de]',
      };
  }
}

function formatOrderDate(createdAt: CustomerPortalOrder['createdAt']): string {
  if (!createdAt) return 'Reciente';
  let date: Date | null = null;
  if (createdAt instanceof Date) {
    date = createdAt;
  } else if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    date = new Date(createdAt.seconds * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return 'Reciente';
  return date.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CustomerOrdersModal({
  open,
  onClose,
  accessCode,
  onAccessCodeChange,
  config,
  aromas,
  bottles,
  bodyCare,
  onReorderItems,
  onNotify,
}: CustomerOrdersModalProps) {
  const [codeInput, setCodeInput] = useState('');
  const [switchingCode, setSwitchingCode] = useState(false);
  const [inputError, setInputError] = useState('');
  const [orders, setOrders] = useState<CustomerPortalOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !accessCode) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }
    setLoadingOrders(true);
    const unsub = subscribeCustomerPortalOrders(
      accessCode,
      (list) => {
        setOrders(list);
        setLoadingOrders(false);
      },
      () => {
        setLoadingOrders(false);
      }
    );
    return unsub;
  }, [open, accessCode]);

  if (!open) return null;

  const browserVerifiedSessions = getVerifiedPaymentSessionsFromBrowser();

  const handleSubmitCode = (e: FormEvent) => {
    e.preventDefault();
    setInputError('');
    const normalized = normalizeCustomerAccessCode(codeInput);
    if (!isValidCustomerAccessCodeFormat(normalized)) {
      setInputError('Ingresa un código válido (ej. CLI-7K9P-4M2X, mínimo 10 caracteres).');
      return;
    }
    saveCustomerAccessCodeToDevice(normalized);
    onAccessCodeChange(normalized);
    setCodeInput('');
    setSwitchingCode(false);
    onNotify(`Historial conectado con el código ${normalized}`);
  };

  const handleGenerateNewCode = () => {
    const newCode = generateCustomerAccessCode();
    saveCustomerAccessCodeToDevice(newCode);
    onAccessCodeChange(newCode);
    setSwitchingCode(false);
    setInputError('');
    onNotify(`Código personal ${newCode} generado y guardado`);
  };

  const handleClearDevice = () => {
    clearCustomerAccessCodeFromDevice();
    onAccessCodeChange('');
    setOrders([]);
    setSwitchingCode(false);
    onNotify('Código desconectado de este dispositivo');
  };

  const handleCopyCode = async () => {
    if (!accessCode) return;
    try {
      await navigator.clipboard.writeText(accessCode);
      setCopiedCode(true);
      onNotify(`Código ${accessCode} copiado`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onNotify('No se pudo copiar el código');
    }
  };

  const handleCopyTracking = async (orderId: string, trackingNumber: string) => {
    try {
      await navigator.clipboard.writeText(trackingNumber);
      setCopiedTrackingId(orderId);
      onNotify(`Guía ${trackingNumber} copiada`);
      window.setTimeout(() => setCopiedTrackingId(null), 1800);
    } catch {
      onNotify('No se pudo copiar la guía');
    }
  };

  const findAvailableAromaByName = (rawName: string): Aroma | null => {
    const clean = rawName
      .replace(/^\[[^\]]+\]\s*/, '')
      .trim()
      .toLowerCase();
    if (!clean) return null;
    return (
      aromas.find((a) => a.available && a.nombre.trim().toLowerCase() === clean) ||
      aromas.find((a) => a.available && a.nombre.trim().toLowerCase().includes(clean)) ||
      null
    );
  };

  const handleReorderOrder = (order: CustomerPortalOrder) => {
    const rebuilt: CartItem[] = [];
    let skippedCount = 0;

    for (const item of order.itemsSummary || []) {
      const spec = item.reorderSpec;

      if (spec?.type === 'individual' && spec.size && spec.concentrationKey && spec.aromaNombre) {
        const aroma = findAvailableAromaByName(spec.aromaNombre);
        if (!aroma) {
          skippedCount += 1;
          continue;
        }
        const bottle =
          bottles.find((b) => b.active && b.id === spec.modelId && b.size === spec.size) ||
          bottles.find((b) => b.active && b.size === spec.size);
        if (!bottle) {
          skippedCount += 1;
          continue;
        }
        const concMeta =
          CONCENTRATIONS.find((c) => c.key === spec.concentrationKey) || CONCENTRATIONS[0];
        const baseUnit = getUnitBasePrice(config, spec.size, concMeta.key, bottle);
        const withFeromonas = Boolean(spec.withFeromonas);
        const unitPrice = Number(
          (withFeromonas ? baseUnit * (1 + config.feromonasRate) : baseUnit).toFixed(2)
        );
        const qty = Math.max(1, Math.min(20, Math.round(item.quantity || 1)));
        rebuilt.push({
          id: `ind_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: 'individual',
          size: spec.size,
          modelId: bottle.id,
          modelName: bottle.name,
          modelImage: bottle.image,
          concentrationKey: concMeta.key,
          concentrationLabel: concMeta.label,
          aromaCodigo: aroma.codigo,
          aromaNombre: aroma.nombre,
          aromaBrand: aroma.brand,
          withFeromonas,
          quantity: qty,
          unitPrice,
          total: Number((unitPrice * qty).toFixed(2)),
        });
      } else if (
        spec?.type === 'promo' &&
        spec.volume &&
        spec.concentrationKey &&
        Array.isArray(spec.promoAromas)
      ) {
        const pkgRule = config.packages[spec.volume];
        const bottle =
          bottles.find((b) => b.active && b.id === spec.modelId && b.size === spec.volume) ||
          bottles.find((b) => b.active && b.size === spec.volume);
        if (!pkgRule?.active || !bottle) {
          skippedCount += 1;
          continue;
        }
        const selections: PromoAromaSelection[] = [];
        let missingAroma = false;
        for (const pa of spec.promoAromas) {
          const aroma = findAvailableAromaByName(pa.nombre);
          if (!aroma) {
            missingAroma = true;
            break;
          }
          selections.push({
            codigo: aroma.codigo,
            nombre: aroma.nombre,
            brand: aroma.brand,
            quantity: Math.max(1, Math.round(pa.quantity || 1)),
            withFeromonas: Boolean(pa.withFeromonas),
          });
        }
        const totalUnits = selections.reduce((s, a) => s + a.quantity, 0);
        if (missingAroma || totalUnits !== pkgRule.required) {
          skippedCount += 1;
          continue;
        }
        const concMeta =
          CONCENTRATIONS.find((c) => c.key === spec.concentrationKey) || CONCENTRATIONS[0];
        const basePrice = getUnitBasePrice(config, spec.volume, concMeta.key, bottle);
        const total = Number(
          calculatePackageTotal(basePrice, pkgRule.payFor, config.feromonasRate, selections).toFixed(
            2
          )
        );
        rebuilt.push({
          id: `promo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: 'promo',
          volume: spec.volume,
          modelId: bottle.id,
          modelName: bottle.name,
          modelImage: bottle.image,
          concentrationKey: concMeta.key,
          concentrationLabel: concMeta.label,
          required: pkgRule.required,
          payFor: pkgRule.payFor,
          basePrice,
          aromas: selections,
          total,
        });
      } else if (spec?.type === 'bodycare' && spec.productId && spec.aromaNombre) {
        const product = bodyCare.find((p) => p.active && p.id === spec.productId);
        const aroma = findAvailableAromaByName(spec.aromaNombre);
        if (!product || !aroma) {
          skippedCount += 1;
          continue;
        }
        const qty = Math.max(1, Math.min(20, Math.round(item.quantity || 1)));
        const unitPrice = Number(product.price.toFixed(2));
        rebuilt.push({
          id: `bc_${product.id}_${aroma.codigo}_${Date.now()}`,
          type: 'bodycare',
          productId: product.id,
          productName: product.name,
          productImage: product.image,
          aromaCodigo: aroma.codigo,
          aromaNombre: aroma.nombre,
          quantity: qty,
          unitPrice,
          total: Number((unitPrice * qty).toFixed(2)),
        });
      } else {
        // Legacy fallback for orders placed before reorderSpec existed (best-effort individual match)
        const aroma = findAvailableAromaByName(item.label);
        const is100 = item.detail.includes('100ml');
        const fallbackSize = is100 ? '100ml' : '30ml';
        const bottle = bottles.find((b) => b.active && b.size === fallbackSize);
        if (aroma && bottle) {
          const concMeta =
            CONCENTRATIONS.find((c) =>
              item.detail.toLowerCase().includes(c.label.toLowerCase())
            ) || CONCENTRATIONS[0];
          const withFeromonas = item.detail.toLowerCase().includes('feromonas');
          const baseUnit = getUnitBasePrice(config, fallbackSize, concMeta.key, bottle);
          const unitPrice = Number(
            (withFeromonas ? baseUnit * (1 + config.feromonasRate) : baseUnit).toFixed(2)
          );
          const qty = Math.max(1, Math.min(20, Math.round(item.quantity || 1)));
          rebuilt.push({
            id: `ind_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            type: 'individual',
            size: fallbackSize,
            modelId: bottle.id,
            modelName: bottle.name,
            modelImage: bottle.image,
            concentrationKey: concMeta.key,
            concentrationLabel: concMeta.label,
            aromaCodigo: aroma.codigo,
            aromaNombre: aroma.nombre,
            aromaBrand: aroma.brand,
            withFeromonas,
            quantity: qty,
            unitPrice,
            total: Number((unitPrice * qty).toFixed(2)),
          });
        } else {
          skippedCount += 1;
        }
      }
    }

    if (rebuilt.length === 0) {
      onNotify('Los artículos de este pedido ya no están disponibles. Configura uno nuevo.');
      return;
    }

    onReorderItems(rebuilt);
    if (skippedCount > 0) {
      onNotify(
        `Se añadieron ${rebuilt.length} al carrito (${skippedCount} ya no disponible)`
      );
    } else {
      onNotify(
        rebuilt.length === 1
          ? 'Pedido añadido al carrito'
          : `${rebuilt.length} artículos añadidos al carrito`
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-2xl rounded-t-[16px] sm:rounded-[16px] max-h-[92dvh] flex flex-col overflow-hidden border border-[#d9d9de] shadow-clerk-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-[#d9d9de]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#d9d9de] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[8px] bg-[#131316] text-[#5de3ff] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-semibold text-[#131316] tracking-[-0.015em] truncate">
                Mis pedidos
              </h3>
              <p className="text-xs text-[#5e5f6e] truncate">
                Accede con tu código personal sin correo ni contraseña
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* No active code OR user clicked "Cambiar código" */}
          {!accessCode || switchingCode ? (
            <div className="space-y-5">
              <div className="bg-[#f7f7f8] border border-[#d9d9de]/80 rounded-[14px] p-5 space-y-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium text-[#6c47ff] uppercase tracking-[0.06em]">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{switchingCode ? 'Cambiar de código' : 'Acceso rápido con código'}</span>
                  </div>
                  <h4 className="text-base font-semibold text-[#131316]">
                    {switchingCode
                      ? 'Ingresa otro código personal'
                      : 'Consulta tu historial desde cualquier dispositivo'}
                  </h4>
                  <p className="text-xs text-[#5e5f6e] leading-relaxed">
                    Si ya compraste en otro celular o navegador, escribe el código que te dimos al finalizar tu pedido para recuperar todo tu historial.
                  </p>
                </div>

                {inputError && (
                  <div className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3 py-2">
                    {inputError}
                  </div>
                )}

                <form onSubmit={handleSubmitCode} className="space-y-3">
                  <div>
                    <label
                      htmlFor="customer-access-code-input"
                      className="block text-xs font-medium text-[#131316] mb-1"
                    >
                      Tu código personal
                    </label>
                    <input
                      id="customer-access-code-input"
                      type="text"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="Ej. CLI-7K9P-4M2X"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] font-mono text-base sm:text-sm uppercase tracking-[0.05em] text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="flex-1 min-h-[42px] px-4 py-2.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet cursor-pointer transition-colors"
                    >
                      Ver historial
                    </button>
                    {switchingCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setSwitchingCode(false);
                          setInputError('');
                        }}
                        className="min-h-[42px] px-4 py-2.5 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {!switchingCode && (
                <div className="bg-white border border-dashed border-[#d9d9de] rounded-[14px] p-5 text-center space-y-3">
                  <div className="w-10 h-10 rounded-[10px] bg-[#6c47ff]/[0.08] text-[#6c47ff] flex items-center justify-center mx-auto">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#131316]">
                      ¿Es tu primera vez aquí?
                    </div>
                    <p className="text-xs text-[#5e5f6e] mt-1 max-w-sm mx-auto leading-relaxed">
                      Al comprar te asignamos un código automáticamente, o puedes generar el tuyo ahora mismo para tenerlo listo y guardado.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateNewCode}
                    className="min-h-[40px] px-4 py-2 bg-[#131316] hover:bg-[#212126] text-white text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#5de3ff]" />
                    <span>Generar mi código personal ahora</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Active Personal Pass Card — Obsidian Dark */}
              <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5de3ff]">
                      Tu código personal Aion
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-[0.05em] text-white mt-0.5 break-all">
                      {accessCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="min-h-[38px] px-3.5 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode ? 'Código copiado' : 'Copiar código'}</span>
                  </button>
                </div>

                <p className="text-xs text-[#9394a1] leading-relaxed">
                  Guarda este código: si cambias de celular o navegador, solo ingrésalo en <strong className="text-white">Mis pedidos</strong> para recuperar tu historial al instante.
                </p>

                <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setCodeInput('');
                      setInputError('');
                      setSwitchingCode(true);
                    }}
                    className="text-[#5de3ff] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Ingresar otro código</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearDevice}
                    className="text-[#9394a1] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Desconectar en este dispositivo</span>
                  </button>
                </div>
              </div>

              {/* Orders History List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#131316]">
                    Historial de pedidos ({orders.length})
                  </h4>
                  <span className="text-[11px] font-mono text-[#747686]">
                    Actualización en vivo
                  </span>
                </div>

                {loadingOrders ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#5e5f6e]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
                    <span>Buscando pedidos de {accessCode}...</span>
                  </div>
                ) : orders.length === 0 ? (
                  <div className="bg-[#f7f7f8] border border-[#d9d9de]/80 rounded-[14px] p-8 text-center space-y-2.5">
                    <div className="w-11 h-11 rounded-[12px] bg-white border border-[#d9d9de] flex items-center justify-center mx-auto">
                      <ShoppingBag className="w-5 h-5 text-[#747686]" />
                    </div>
                    <div className="text-sm font-semibold text-[#131316]">
                      Aún no hay pedidos con este código
                    </div>
                    <p className="text-xs text-[#5e5f6e] max-w-sm mx-auto leading-relaxed">
                      Cada compra que realices mientras este código esté activo aparecerá aquí con sus aromas y estado de envío. Si compraste con otro código, toca &ldquo;Ingresar otro código&rdquo;.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {orders.map((order) => {
                      const cachedSession = browserVerifiedSessions[order.folio.toUpperCase()];
                      const effectivePaymentStatus: PaymentStatus =
                        order.paymentStatus === 'pendiente_pago' && cachedSession?.paymentStatus
                          ? cachedSession.paymentStatus
                          : order.paymentStatus;
                      const effectiveOrderStatus: OrderStatus =
                        order.orderStatus === 'pendiente' && effectivePaymentStatus === 'pagado'
                          ? 'confirmado'
                          : order.orderStatus;
                      const stepIdx = getProgressStepIndex(effectiveOrderStatus);
                      const isCancelled = effectiveOrderStatus === 'cancelado';
                      const paymentBadge = getPaymentBadge(effectivePaymentStatus);
                      const supportUrl = buildWhatsAppSupportUrl(
                        config.whatsappNumber,
                        `mi pedido ${order.folio} (código ${accessCode})`
                      );
                      const trackingNum = (order.trackingNumber || '').trim();
                      const trackingCarrier = (order.trackingCarrier || '').trim();
                      const trackingUrl = trackingNum
                        ? getCarrierTrackingUrl(trackingCarrier, trackingNum)
                        : '';

                      return (
                        <div
                          key={order.id}
                          className="bg-white border border-[#d9d9de]/90 rounded-[14px] p-4 sm:p-5 shadow-clerk-card space-y-4"
                        >
                          {/* Top Row */}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-bold text-[#131316]">
                                  {order.folio}
                                </span>
                                <span
                                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${paymentBadge.className}`}
                                >
                                  {paymentBadge.label}
                                </span>
                              </div>
                              <div className="text-xs text-[#747686] mt-0.5 flex items-center gap-1.5">
                                <Clock className="w-3 h-3" />
                                <span>{formatOrderDate(order.createdAt)}</span>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-base font-bold text-[#131316] tabular-nums">
                                {formatMXN(order.total)}
                              </div>
                              <div className="text-[11px] text-[#747686]">MXN</div>
                            </div>
                          </div>

                          {/* Visual Status Stepper */}
                          {isCancelled ? (
                            <div className="bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] rounded-[8px] px-3 py-2 text-xs font-medium">
                              Pedido cancelado
                            </div>
                          ) : (
                            <div className="bg-[#f7f7f8] rounded-[10px] p-3">
                              <div className="grid grid-cols-4 gap-1.5">
                                {PROGRESS_STEPS.map((s, idx) => {
                                  const completed = idx <= stepIdx;
                                  const isCurrent = idx === stepIdx;
                                  return (
                                    <div key={s.key} className="space-y-1.5">
                                      <div
                                        className={`h-1.5 rounded-full transition-colors ${
                                          completed ? 'bg-[#6c47ff]' : 'bg-[#d9d9de]'
                                        }`}
                                      />
                                      <div
                                        className={`text-[11px] flex items-center gap-1 truncate ${
                                          isCurrent
                                            ? 'font-semibold text-[#131316]'
                                            : completed
                                            ? 'text-[#5e5f6e]'
                                            : 'text-[#9394a1]'
                                        }`}
                                      >
                                        {completed && (
                                          <CheckCircle2 className="w-3 h-3 text-[#6c47ff] shrink-0" />
                                        )}
                                        <span className="truncate">{s.label}</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Dedicated Carrier Tracking Card */}
                          {trackingNum && (
                            <div className="bg-[#f5f3ff] border border-[#ddd6fe] rounded-[10px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="min-w-0">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6c47ff] uppercase tracking-[0.04em]">
                                  <Truck className="w-3.5 h-3.5 shrink-0" />
                                  <span>{trackingCarrier || 'Guía de envío'}</span>
                                </div>
                                <div className="font-mono text-sm font-bold text-[#131316] break-all mt-0.5">
                                  {trackingNum}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCopyTracking(order.id, trackingNum)}
                                  className="min-h-[34px] px-2.5 py-1.5 bg-white border border-[#d9d9de] hover:border-[#6c47ff] text-[#131316] text-xs font-medium rounded-[6px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedTrackingId === order.id ? (
                                    <Check className="w-3.5 h-3.5 text-[#15803d]" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span>{copiedTrackingId === order.id ? 'Copiada' : 'Copiar'}</span>
                                </button>
                                {trackingUrl && trackingUrl.startsWith('https://') && (
                                  <a
                                    href={trackingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[34px] px-3 py-1.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] inline-flex items-center gap-1"
                                  >
                                    <span>Rastrear</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Items Ordered */}
                          <div className="space-y-2">
                            {order.itemsSummary.map((item, idx) => (
                              <div
                                key={idx}
                                className="flex items-start justify-between gap-3 text-xs border-b border-[#eeeef0] last:border-b-0 pb-2 last:pb-0"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#131316]">
                                    {item.quantity > 1 ? `${item.quantity}× ` : ''}
                                    {item.label.replace(/^\[[^\]]+\]\s*/, '')}
                                  </div>
                                  {item.detail && (
                                    <div className="text-[#5e5f6e] mt-0.5 leading-snug">
                                      {item.detail.replace(/\[[^\]]+\]\s*/g, '')}
                                    </div>
                                  )}
                                </div>
                                <span className="font-mono text-[#131316] font-medium tabular-nums shrink-0">
                                  {formatMXN(item.total)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Destination & Totals Footer */}
                          <div className="pt-2.5 border-t border-[#eeeef0] flex flex-col gap-2.5 text-xs">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#5e5f6e]">
                              {order.destinationSummary && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-[#747686]" />
                                  <span>{order.destinationSummary}</span>
                                </span>
                              )}
                              {order.couponCode && order.discount > 0 && (
                                <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                                  <Tag className="w-3 h-3" />
                                  <span>
                                    {order.couponCode} (-{formatMXN(order.discount)})
                                  </span>
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1">
                                <Truck className="w-3.5 h-3.5 text-[#747686]" />
                                <span>
                                  {order.freeShipping
                                    ? 'Envío gratis'
                                    : `Envío ${formatMXN(order.shippingCost)}`}
                                </span>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleReorderOrder(order)}
                                className="min-h-[34px] px-3 py-1.5 bg-[#131316] hover:bg-[#212126] text-white text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-[#5de3ff]" />
                                <span>Volver a pedir</span>
                              </button>

                              <a
                                href={supportUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[#6c47ff] hover:underline font-medium shrink-0"
                              >
                                <Headphones className="w-3.5 h-3.5" />
                                <span>Soporte WhatsApp</span>
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
