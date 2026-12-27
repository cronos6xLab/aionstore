import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Percent,
  ShoppingBag,
  Sparkles,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { trackSurfaceVisit } from '../lib/clientTelemetry';
import { db } from '../lib/firebase';
import { formatMXN } from '../lib/pricing';
import {
  normalizeAccessCode,
  subscribeCollaboratorSalesByChannel,
} from '../lib/storeService';
import type { Collaborator, CollaboratorSale, PromoCode } from '../types';

interface CollaboratorAppProps {
  onNavigateStore: () => void;
}

const LEGACY_SESSION_STORAGE_KEY = 'aion_colab_access_code';

type SalesFilter = 'all' | 'confirmed' | 'pending' | 'cancelled';

interface CollaboratorLoginResult {
  ok: boolean;
  collaborator?: Collaborator;
  linkedPromo?: PromoCode | null;
  channelId?: string;
  error?: string;
}

async function authenticateCollaboratorCode(
  accessCode: string
): Promise<CollaboratorLoginResult> {
  const resp = await fetch('/api/collaborator/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessCode }),
  });
  const data = (await resp.json().catch(() => null)) as {
    collaborator?: Collaborator;
    linkedPromo?: PromoCode | null;
    channelId?: string;
    error?: string;
  } | null;

  if (!resp.ok || !data?.collaborator || !data?.channelId) {
    return {
      ok: false,
      error: data?.error || 'Código de acceso no válido o expirado.',
    };
  }
  return {
    ok: true,
    collaborator: data.collaborator,
    linkedPromo: data.linkedPromo ?? null,
    channelId: data.channelId,
  };
}

function isSaleCancelledOrFailed(sale: CollaboratorSale): boolean {
  return (
    sale.orderStatus === 'cancelado' ||
    sale.paymentStatus === 'fallido' ||
    sale.paymentStatus === 'reembolsado'
  );
}

function isSaleConfirmed(sale: CollaboratorSale): boolean {
  if (isSaleCancelledOrFailed(sale)) return false;
  return (
    sale.paymentStatus === 'pagado' ||
    sale.orderStatus === 'confirmado' ||
    sale.orderStatus === 'preparando' ||
    sale.orderStatus === 'enviado' ||
    sale.orderStatus === 'entregado'
  );
}

function formatSaleDate(createdAt: CollaboratorSale['createdAt']): string {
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

function getStatusDisplay(sale: CollaboratorSale): {
  label: string;
  tone: 'confirmed' | 'pending' | 'cancelled';
} {
  if (sale.orderStatus === 'cancelado') {
    return { label: 'Cancelado', tone: 'cancelled' };
  }
  if (sale.paymentStatus === 'reembolsado') {
    return { label: 'Reembolsado', tone: 'cancelled' };
  }
  if (sale.paymentStatus === 'fallido') {
    return { label: 'Pago fallido', tone: 'cancelled' };
  }
  if (sale.orderStatus === 'entregado') {
    return { label: 'Entregado · Confirmada', tone: 'confirmed' };
  }
  if (sale.orderStatus === 'enviado') {
    return { label: 'Enviado · Confirmada', tone: 'confirmed' };
  }
  if (sale.paymentStatus === 'pagado') {
    return { label: 'Pagado · Confirmada', tone: 'confirmed' };
  }
  if (sale.orderStatus === 'confirmado' || sale.orderStatus === 'preparando') {
    return { label: 'Confirmado', tone: 'confirmed' };
  }
  if (sale.paymentStatus === 'oxxo_pendiente') {
    return { label: 'OXXO pendiente', tone: 'pending' };
  }
  return { label: 'Pendiente de pago', tone: 'pending' };
}

export default function CollaboratorApp({ onNavigateStore }: CollaboratorAppProps) {
  const [accessInput, setAccessInput] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [collaborator, setCollaborator] = useState<Collaborator | null>(null);
  const [linkedPromo, setLinkedPromo] = useState<PromoCode | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [sales, setSales] = useState<CollaboratorSale[]>([]);
  const [booting, setBooting] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesError, setSalesError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<SalesFilter>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout((window as unknown as { __aionColabToast?: number }).__aionColabToast);
    (window as unknown as { __aionColabToast?: number }).__aionColabToast = window.setTimeout(
      () => setToast(null),
      2600
    );
  };

  useEffect(() => {
    trackSurfaceVisit('collab');
  }, []);

  // Auto-authenticate if opened with ?code=... and immediately scrub the URL bar
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        // Clear any legacy secret previously persisted in browser storage
        try {
          window.sessionStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
        } catch {
          // Ignore storage restrictions
        }

        const urlParams = new URLSearchParams(window.location.search);
        const queryCode = urlParams.get('code');
        if (queryCode !== null) {
          urlParams.delete('code');
          const remaining = urlParams.toString();
          const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
          window.history.replaceState({}, '', cleanUrl);
        }

        const candidate = normalizeAccessCode(queryCode || '');
        if (candidate.length >= 6) {
          try {
            const authRes = await authenticateCollaboratorCode(candidate);
            if (!cancelled && authRes.ok && authRes.collaborator && authRes.channelId) {
              setCollaborator(authRes.collaborator);
              setLinkedPromo(authRes.linkedPromo ?? null);
              setChannelId(authRes.channelId);
              setActiveCode(authRes.collaborator.accessCode);
            } else if (!cancelled && queryCode && authRes.error) {
              setErrorMsg(authRes.error);
            }
          } catch {
            if (!cancelled && queryCode) {
              setErrorMsg(
                'No se pudo verificar el código en este momento. Inténtalo de nuevo en unos segundos.'
              );
            }
          }
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  // Real-time listener on collaborator profile (reflects admin commissionRate or active changes live)
  useEffect(() => {
    if (!activeCode) return;
    let activePromoSnapshot = collaborator?.promoCode || '';
    const unsub = onSnapshot(
      doc(db, 'collaborators', activeCode),
      (snap) => {
        if (!snap.exists()) {
          setCollaborator(null);
          setLinkedPromo(null);
          setChannelId(null);
          setActiveCode(null);
          setErrorMsg('Tu código de acceso ya no es válido o fue actualizado por el administrador.');
          return;
        }
        const data = { id: snap.id, ...(snap.data() as Omit<Collaborator, 'id'>) };
        if (!data.active) {
          setCollaborator(null);
          setLinkedPromo(null);
          setChannelId(null);
          setActiveCode(null);
          setErrorMsg('Tu acceso se encuentra pausado temporalmente. Contacta al administrador.');
          return;
        }
        setCollaborator(data);
        if (
          activePromoSnapshot &&
          data.promoCode.trim().toUpperCase() !== activePromoSnapshot.trim().toUpperCase()
        ) {
          activePromoSnapshot = data.promoCode;
          void authenticateCollaboratorCode(activeCode).then((res) => {
            if (res.ok && res.channelId) {
              setChannelId(res.channelId);
              setLinkedPromo(res.linkedPromo ?? null);
            }
          });
        } else {
          activePromoSnapshot = data.promoCode;
        }
      },
      () => {
        // Keep current collaborator state if offline momentarily
      }
    );
    return unsub;
  }, [activeCode]);

  // Real-time listener on PII-free scoped collaboratorChannels/{channelId}/sales
  useEffect(() => {
    if (!channelId) {
      setSales([]);
      setSalesError('');
      return;
    }
    setSalesLoading(true);
    setSalesError('');
    const unsub = subscribeCollaboratorSalesByChannel(
      channelId,
      (list) => {
        setSales(list);
        setSalesError('');
        setSalesLoading(false);
      },
      (err) => {
        const msg = err?.message || '';
        setSalesError(
          msg.includes('resource-exhausted') || msg.includes('Quota')
            ? 'No se pudieron consultar tus ventas temporalmente porque se alcanzó el límite diario de la base de datos.'
            : 'No se pudieron cargar tus ventas en este momento. Intenta recargar en unos segundos.'
        );
        setSalesLoading(false);
      }
    );
    return unsub;
  }, [channelId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const normalized = normalizeAccessCode(accessInput);
    if (normalized.length < 6) {
      setErrorMsg('Ingresa un código de acceso válido (mínimo 6 caracteres).');
      return;
    }

    setSubmitting(true);
    try {
      const authRes = await authenticateCollaboratorCode(normalized);
      if (!authRes.ok || !authRes.collaborator || !authRes.channelId) {
        setErrorMsg(
          authRes.error || 'Código de acceso no encontrado. Verifica que esté escrito correctamente.'
        );
        return;
      }
      setCollaborator(authRes.collaborator);
      setLinkedPromo(authRes.linkedPromo ?? null);
      setChannelId(authRes.channelId);
      setActiveCode(authRes.collaborator.accessCode);
      setAccessInput('');
    } catch {
      setErrorMsg('No se pudo verificar el código. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = () => {
    try {
      window.sessionStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
    setCollaborator(null);
    setLinkedPromo(null);
    setChannelId(null);
    setActiveCode(null);
    setSales([]);
    setFilter('all');
  };

  const metrics = useMemo(() => {
    const rate = collaborator?.commissionRate ?? 20;
    let validCount = 0;
    let confirmedCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;
    let confirmedCommission = 0;
    let pendingCommission = 0;
    let totalNetSales = 0;

    for (const sale of sales) {
      if (isSaleCancelledOrFailed(sale)) {
        cancelledCount += 1;
        continue;
      }
      const comm = (sale.netSale * rate) / 100;
      validCount += 1;
      totalNetSales += sale.netSale;
      if (isSaleConfirmed(sale)) {
        confirmedCount += 1;
        confirmedCommission += comm;
      } else {
        pendingCount += 1;
        pendingCommission += comm;
      }
    }

    return {
      rate,
      validCount,
      confirmedCount,
      pendingCount,
      cancelledCount,
      confirmedCommission,
      pendingCommission,
      totalNetSales,
    };
  }, [sales, collaborator?.commissionRate]);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      if (filter === 'all') return true;
      if (filter === 'cancelled') return isSaleCancelledOrFailed(s);
      if (filter === 'confirmed') return isSaleConfirmed(s);
      return !isSaleCancelledOrFailed(s) && !isSaleConfirmed(s);
    });
  }, [sales, filter]);

  const copyValue = async (value: string, label: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify(label);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      notify('No se pudo copiar al portapapeles');
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#f7f7f8] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-[#5e5f6e]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
          <span>Cargando portal de colaboradores...</span>
        </div>
      </div>
    );
  }

  // Login Screen — Clerk Auth Card on Hero Halo Canvas
  if (!collaborator) {
    return (
      <div className="min-h-screen bg-[#f7f7f8] bg-clerk-hero-halo flex items-center justify-center p-5">
        <div className="max-w-[420px] w-full bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-deep p-7 sm:p-8">
          <div className="mb-6">
            <BrandLogo variant="light" className="h-10 mb-4" />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eeeef0] text-[11px] font-mono font-medium text-[#6c47ff]">
              <Sparkles className="w-3 h-3" />
              <span>PORTAL DE COLABORADORES</span>
            </span>
          </div>

          <h1 className="text-2xl font-bold text-[#131316] tracking-[-0.025em] mb-2">
            Consulta tus ventas y ganancias
          </h1>
          <p className="text-[13px] text-[#5e5f6e] leading-relaxed mb-6">
            Ingresa el código de acceso privado que recibiste del equipo de Aion Parfum para ver los pedidos realizados con tu cupón promocional y tu comisión acumulada.
          </p>

          {errorMsg && (
            <div className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3.5 py-2.5 mb-4">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="colab-access-code"
                className="block text-xs font-medium text-[#131316] mb-1.5"
              >
                Código de acceso
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#747686] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="colab-access-code"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={accessInput}
                  onChange={(e) => setAccessInput(e.target.value.toUpperCase())}
                  placeholder="AION-XXXX-XXXX"
                  className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] text-base sm:text-sm font-mono uppercase tracking-[0.04em] text-[#131316] placeholder:text-[#9394a1] focus:border-[#6c47ff] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Entrar a mi panel</span>
            </button>
          </form>

          <button
            type="button"
            onClick={onNavigateStore}
            className="w-full mt-4 py-2 text-[13px] font-medium text-[#5e5f6e] hover:text-[#131316] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ir a la tienda Aion Parfum</span>
          </button>
        </div>
      </div>
    );
  }

  // Collaborator Dashboard
  const storeUrl = window.location.origin;

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#131316] flex flex-col">
      {/* Top Navigation */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#d9d9de] sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onNavigateStore}
              className="cursor-pointer shrink-0"
              aria-label="Ir a Aion Parfum"
            >
              <BrandLogo variant="light" className="h-7 sm:h-8" />
            </button>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#eeeef0] text-[11px] font-mono text-[#6c47ff] font-medium">
              COLABORADORES
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateStore}
              className="px-3 py-1.5 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline cursor-pointer transition-colors"
            >
              Tienda
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-1.5 bg-[#131316] hover:bg-[#212126] text-white text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Welcome + Promo Code Share Card */}
        <section className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6c47ff]">
              Panel personal · Aion Colab
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#131316] tracking-[-0.025em]">
              Hola, {collaborator.name}
            </h1>
            <p className="text-[13px] text-[#5e5f6e] leading-relaxed max-w-xl">
              Comparte tu código promocional con tus clientes. Cada compra realizada con él les otorga{' '}
              <strong className="text-[#131316]">
                {linkedPromo
                  ? linkedPromo.type === 'percent'
                    ? `${linkedPromo.discount}% de descuento`
                    : `${formatMXN(linkedPromo.discount)} de descuento`
                  : 'su descuento promocional'}
              </strong>{' '}
              y te genera un <strong className="text-[#131316]">{collaborator.commissionRate}%</strong> de ganancia sobre la venta neta.
            </p>
          </div>

          <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 shrink-0 md:min-w-[270px] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#747686]">
                Tu código promocional
              </span>
              {linkedPromo && !linkedPromo.active && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e]">
                  Pausado
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-mono text-xl font-bold text-[#131316] tracking-[0.04em]">
                <Tag className="w-4 h-4 text-[#6c47ff]" />
                <span>{collaborator.promoCode}</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  copyValue(
                    collaborator.promoCode,
                    `Código ${collaborator.promoCode} copiado`,
                    'promo'
                  )
                }
                className="px-3 py-1.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedKey === 'promo' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'promo' ? 'Copiado' : 'Copiar'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                copyValue(
                  `Te comparto mi código ${collaborator.promoCode} para obtener ${
                    linkedPromo
                      ? linkedPromo.type === 'percent'
                        ? `${linkedPromo.discount}% de descuento`
                        : `${formatMXN(linkedPromo.discount)} de descuento`
                      : 'un descuento especial'
                  } en Aion Parfum: ${storeUrl}`,
                  'Mensaje para compartir copiado',
                  'share-msg'
                )
              }
              className="w-full py-2 px-3 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedKey === 'share-msg' ? (
                <Check className="w-3.5 h-3.5 text-[#059669]" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-[#5e5f6e]" />
              )}
              <span>Copiar mensaje con enlace de tienda</span>
            </button>
          </div>
        </section>

        {/* 4 Obsidian Dark KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5de3ff]">
                Ganancia confirmada
              </span>
              <TrendingUp className="w-4 h-4 text-[#5de3ff] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#5de3ff] tracking-[-0.03em] mt-2 tabular-nums">
              {formatMXN(metrics.confirmedCommission)}
            </div>
            <div className="text-xs text-[#9394a1] mt-1">
              {metrics.confirmedCount}{' '}
              {metrics.confirmedCount === 1 ? 'venta confirmada' : 'ventas confirmadas'}
            </div>
          </div>

          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#9394a1]">
                Por confirmar
              </span>
              <Clock className="w-4 h-4 text-[#9394a1] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-white tracking-[-0.03em] mt-2 tabular-nums">
              {formatMXN(metrics.pendingCommission)}
            </div>
            <div className="text-xs text-[#9394a1] mt-1">
              {metrics.pendingCount}{' '}
              {metrics.pendingCount === 1 ? 'pedido en proceso' : 'pedidos en proceso'}
            </div>
          </div>

          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#9394a1]">
                Usos del código
              </span>
              <ShoppingBag className="w-4 h-4 text-[#9394a1] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-white tracking-[-0.03em] mt-2 tabular-nums">
              {metrics.validCount}
            </div>
            <div className="text-xs text-[#9394a1] mt-1 tabular-nums">
              Venta neta: {formatMXN(metrics.totalNetSales)}
            </div>
          </div>

          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#9394a1]">
                Tu comisión
              </span>
              <Percent className="w-4 h-4 text-[#5de3ff] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-white tracking-[-0.03em] mt-2 tabular-nums">
              {metrics.rate}%
            </div>
            <div className="text-xs text-[#9394a1] mt-1">Sobre venta neta</div>
          </div>
        </section>

        {/* Sales History Section */}
        <section className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#eeeef0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                Pedidos con tu código {collaborator.promoCode}
              </h2>
              <p className="text-xs text-[#5e5f6e] mt-0.5">
                Actualización en tiempo real cada vez que un cliente usa tu código en la tienda.
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: `Todas (${sales.length})` },
                  { id: 'confirmed', label: `Confirmadas (${metrics.confirmedCount})` },
                  { id: 'pending', label: `Pendientes (${metrics.pendingCount})` },
                  { id: 'cancelled', label: `Canceladas (${metrics.cancelledCount})` },
                ] as Array<{ id: SalesFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    filter === tab.id
                      ? 'bg-[#131316] text-white'
                      : 'bg-[#f7f7f8] text-[#5e5f6e] hover:text-[#131316]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {salesLoading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-sm text-[#5e5f6e]">
              <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
              <span>Consultando ventas...</span>
            </div>
          ) : salesError ? (
            <div className="p-8 text-center">
              <div className="max-w-md mx-auto text-xs text-[#92400e] bg-[#fef3c7] border border-[#fde68a] rounded-[8px] px-4 py-3">
                {salesError}
              </div>
            </div>
          ) : filteredSales.length === 0 ? (
            <div className="p-10 text-center">
              <div className="w-11 h-11 rounded-[12px] bg-[#f7f7f8] border border-[#d9d9de] flex items-center justify-center mx-auto mb-3">
                <ShoppingBag className="w-5 h-5 text-[#747686]" />
              </div>
              <div className="text-sm font-semibold text-[#131316]">
                {sales.length === 0
                  ? 'Aún no hay compras registradas con tu código'
                  : 'No hay ventas en esta categoría'}
              </div>
              <p className="text-xs text-[#5e5f6e] max-w-sm mx-auto mt-1">
                {sales.length === 0
                  ? `Cuando un cliente compre en Aion Parfum usando el cupón ${collaborator.promoCode}, aparecerá aquí automáticamente con tu comisión calculada.`
                  : 'Prueba seleccionando otra pestaña para ver el resto de tus movimientos.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eeeef0]">
              {filteredSales.map((sale) => {
                const cancelled = isSaleCancelledOrFailed(sale);
                const statusInfo = getStatusDisplay(sale);
                const commissionAmount = cancelled
                  ? 0
                  : (sale.netSale * metrics.rate) / 100;

                return (
                  <div
                    key={sale.id}
                    className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#f7f7f8]/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#131316]">
                          {sale.folio}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            statusInfo.tone === 'confirmed'
                              ? 'bg-[#ecfdf5] text-[#047857]'
                              : statusInfo.tone === 'pending'
                              ? 'bg-[#fef3c7] text-[#92400e]'
                              : 'bg-[#fef2f2] text-[#b91c1c]'
                          }`}
                        >
                          {statusInfo.label}
                        </span>
                        <span className="text-xs text-[#747686]">
                          {formatSaleDate(sale.createdAt)}
                        </span>
                      </div>

                      <p className="text-[13px] text-[#5e5f6e] line-clamp-2">
                        {sale.itemsSummary}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#747686] tabular-nums">
                        <span>
                          Venta neta:{' '}
                          <strong className="text-[#131316]">{formatMXN(sale.netSale)}</strong>
                        </span>
                        {sale.discount > 0 && (
                          <span>Descuento cliente: -{formatMXN(sale.discount)}</span>
                        )}
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between border-t sm:border-t-0 border-[#eeeef0] pt-2.5 sm:pt-0">
                      <span className="text-[11px] font-mono uppercase tracking-[0.05em] text-[#747686]">
                        Tu ganancia ({metrics.rate}%)
                      </span>
                      <span
                        className={`text-lg font-bold tabular-nums ${
                          cancelled
                            ? 'text-[#9394a1] line-through'
                            : statusInfo.tone === 'confirmed'
                            ? 'text-[#047857]'
                            : 'text-[#131316]'
                        }`}
                      >
                        {cancelled ? formatMXN(0) : `+${formatMXN(commissionAmount)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="px-5 sm:px-6 py-3.5 bg-[#f7f7f8] border-t border-[#eeeef0] text-[11px] text-[#747686]">
            La comisión se calcula sobre la venta neta de productos tras aplicar el descuento del cupón (sin incluir costos de envío). Por privacidad, los datos personales de los compradores no se muestran en este portal.
          </div>
        </section>
      </main>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-[#212126] text-white text-xs font-medium px-4 py-2.5 rounded-[8px] shadow-clerk-dark-elevated border border-white/10 whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
