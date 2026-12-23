import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
  Share2,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { formatMXN } from '../../lib/pricing';
import {
  deleteCollaborator,
  generateCollaboratorAccessCode,
  normalizeAccessCode,
  saveCollaborator,
  syncHistoricalOrdersToCollaboratorSales,
} from '../../lib/storeService';
import type { Collaborator, Order, PromoCode } from '../../types';

interface CollaboratorsModuleProps {
  collaborators: Collaborator[];
  promoCodes: PromoCode[];
  orders: Order[];
  loading: boolean;
  onNotify: (msg: string) => void;
}

interface CollaboratorFormState {
  name: string;
  promoCode: string;
  commissionRate: string;
  accessCode: string;
  active: boolean;
  notes: string;
}

function isOrderCancelledOrFailed(order: Order): boolean {
  return (
    order.status === 'cancelado' ||
    order.paymentStatus === 'fallido' ||
    order.paymentStatus === 'reembolsado'
  );
}

function isOrderConfirmedForCommission(order: Order): boolean {
  if (isOrderCancelledOrFailed(order)) return false;
  return (
    order.paymentStatus === 'pagado' ||
    order.status === 'confirmado' ||
    order.status === 'preparando' ||
    order.status === 'enviado' ||
    order.status === 'entregado'
  );
}

export function CollaboratorsModule({
  collaborators,
  promoCodes,
  orders,
  loading,
  onNotify,
}: CollaboratorsModuleProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCollab, setEditingCollab] = useState<Collaborator | null>(null);
  const [form, setForm] = useState<CollaboratorFormState>({
    name: '',
    promoCode: '',
    commissionRate: '20',
    accessCode: '',
    active: true,
    notes: '',
  });
  const [customPromoMode, setCustomPromoMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [revealedCodes, setRevealedCodes] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const portalUrl = `${window.location.origin}/aioncolab`;

  const promoByCode = useMemo(() => {
    const map = new Map<string, PromoCode>();
    promoCodes.forEach((p) => map.set(p.code.trim().toUpperCase(), p));
    return map;
  }, [promoCodes]);

  const statsByCollaborator = useMemo(() => {
    const map = new Map<
      string,
      {
        validOrders: number;
        confirmedOrders: number;
        pendingOrders: number;
        netSales: number;
        confirmedCommission: number;
        pendingCommission: number;
      }
    >();

    for (const collab of collaborators) {
      const targetCode = collab.promoCode.trim().toUpperCase();
      let validOrders = 0;
      let confirmedOrders = 0;
      let pendingOrders = 0;
      let netSales = 0;
      let confirmedCommission = 0;
      let pendingCommission = 0;

      for (const order of orders) {
        if ((order.couponCode || '').trim().toUpperCase() !== targetCode) continue;
        if (isOrderCancelledOrFailed(order)) continue;

        const net = Math.max(0, (order.subtotal || 0) - (order.discount || 0));
        const commission = (net * (collab.commissionRate || 0)) / 100;
        validOrders += 1;
        netSales += net;

        if (isOrderConfirmedForCommission(order)) {
          confirmedOrders += 1;
          confirmedCommission += commission;
        } else {
          pendingOrders += 1;
          pendingCommission += commission;
        }
      }

      map.set(collab.id, {
        validOrders,
        confirmedOrders,
        pendingOrders,
        netSales,
        confirmedCommission,
        pendingCommission,
      });
    }

    return map;
  }, [collaborators, orders]);

  const globalKpis = useMemo(() => {
    let activeCount = 0;
    let totalOrders = 0;
    let totalConfirmedComm = 0;
    let totalPendingComm = 0;

    for (const c of collaborators) {
      if (c.active) activeCount += 1;
      const st = statsByCollaborator.get(c.id);
      if (st) {
        totalOrders += st.validOrders;
        totalConfirmedComm += st.confirmedCommission;
        totalPendingComm += st.pendingCommission;
      }
    }

    return {
      activeCount,
      totalCount: collaborators.length,
      totalOrders,
      totalConfirmedComm,
      totalPendingComm,
    };
  }, [collaborators, statsByCollaborator]);

  const assignedPromoCodes = useMemo(() => {
    const map = new Map<string, string>();
    collaborators.forEach((c) => {
      map.set(c.promoCode.trim().toUpperCase(), c.name);
    });
    return map;
  }, [collaborators]);

  const copyText = async (text: string, label: string, idKey?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(label);
      if (idKey) {
        setCopiedId(idKey);
        window.setTimeout(() => setCopiedId((prev) => (prev === idKey ? null : prev)), 1800);
      }
    } catch {
      onNotify('No se pudo copiar al portapapeles');
    }
  };

  const openCreateModal = () => {
    const firstUnassigned =
      promoCodes.find((p) => !assignedPromoCodes.has(p.code.toUpperCase())) || promoCodes[0];
    setEditingCollab(null);
    setFormError('');
    setCustomPromoMode(!firstUnassigned);
    setForm({
      name: '',
      promoCode: firstUnassigned?.code || '',
      commissionRate: '20',
      accessCode: generateCollaboratorAccessCode(),
      active: true,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (collab: Collaborator) => {
    const existsInList = promoCodes.some(
      (p) => p.code.toUpperCase() === collab.promoCode.toUpperCase()
    );
    setEditingCollab(collab);
    setFormError('');
    setCustomPromoMode(!existsInList);
    setForm({
      name: collab.name,
      promoCode: collab.promoCode,
      commissionRate: String(collab.commissionRate),
      accessCode: collab.accessCode,
      active: collab.active,
      notes: collab.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const parsedRate = Number(form.commissionRate);
    if (Number.isNaN(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      setFormError('El porcentaje de comisión debe estar entre 0% y 100%.');
      return;
    }

    setSaving(true);
    try {
      await saveCollaborator(
        {
          name: form.name,
          promoCode: form.promoCode,
          commissionRate: parsedRate,
          accessCode: form.accessCode,
          active: form.active,
          notes: form.notes,
        },
        editingCollab
      );
      onNotify(
        editingCollab
          ? `Colaborador "${form.name.trim()}" actualizado`
          : `Colaborador "${form.name.trim()}" creado`
      );
      setModalOpen(false);
    } catch (err) {
      console.error(err);
      setFormError(
        err instanceof Error ? err.message : 'No se pudo guardar el colaborador.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (collab: Collaborator) => {
    try {
      await saveCollaborator(
        {
          name: collab.name,
          promoCode: collab.promoCode,
          commissionRate: collab.commissionRate,
          accessCode: collab.accessCode,
          active: !collab.active,
          notes: collab.notes || '',
        },
        collab
      );
      onNotify(
        !collab.active
          ? `Acceso activado para ${collab.name}`
          : `Acceso pausado para ${collab.name}`
      );
    } catch (err) {
      console.error(err);
      onNotify('No se pudo actualizar el estado del colaborador');
    }
  };

  const handleDelete = async (collab: Collaborator) => {
    setDeletingId(collab.id);
    try {
      await deleteCollaborator(collab.id);
      setConfirmDeleteId(null);
      onNotify(`Colaborador "${collab.name}" eliminado`);
    } catch (err) {
      console.error(err);
      onNotify('No se pudo eliminar el colaborador');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSyncHistory = async () => {
    setSyncing(true);
    try {
      const uniqueCodes = Array.from(
        new Set(
          orders
            .map((o) =>
              (o.couponCode || '')
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9_-]/g, '')
            )
            .filter((code) => code.length >= 2)
        )
      );

      if (uniqueCodes.length === 0) {
        onNotify('No hay pedidos previos con código promocional para sincronizar');
        return;
      }

      const user = auth.currentUser;
      if (!user) {
        onNotify('Tu sesión de administrador no está activa');
        return;
      }
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/collaborator/channels', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ promoCodes: uniqueCodes }),
      });
      const data = (await resp.json().catch(() => null)) as {
        channels?: Record<string, string>;
        error?: string;
      } | null;

      if (!resp.ok || !data?.channels) {
        onNotify(data?.error || 'No se pudieron obtener los canales privados de colaboradores');
        return;
      }

      const count = await syncHistoricalOrdersToCollaboratorSales(orders, data.channels);
      if (count === 0) {
        onNotify('No hay pedidos previos con código promocional para sincronizar');
      } else {
        onNotify(`${count} venta(s) con cupón sincronizadas al portal de colaboradores`);
      }
    } catch (err) {
      console.error(err);
      onNotify('Error al sincronizar el historial de ventas');
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyInvite = (collab: Collaborator) => {
    const linkedPromo = promoByCode.get(collab.promoCode.toUpperCase());
    const discountLabel = linkedPromo
      ? linkedPromo.type === 'percent'
        ? `${linkedPromo.discount}% de descuento`
        : `${formatMXN(linkedPromo.discount)} de descuento`
      : 'descuento especial';

    const message = [
      `Hola ${collab.name}, aquí tienes tus datos de colaborador en Aion Parfum:`,
      ``,
      `• Tu código promocional para clientes: ${collab.promoCode} (${discountLabel})`,
      `• Tu comisión por venta neta: ${collab.commissionRate}%`,
      `• Panel de colaboradores: ${portalUrl}`,
      `• Tu código de acceso privado: ${collab.accessCode}`,
    ].join('\n');

    void copyText(message, `Invitación copiada para ${collab.name}`, `invite-${collab.id}`);
  };

  const maskCode = (code: string) => {
    if (code.length <= 6) return '••••••';
    return `${code.slice(0, 5)}••••${code.slice(-3)}`;
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
            Colaboradores y comisiones
          </h1>
          <p className="text-[13px] text-[#5e5f6e] mt-1">
            Asigna códigos promocionales, define el porcentaje de ganancia individual y genera accesos privados para <span className="font-mono text-[#6c47ff]">/aioncolab</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => copyText(portalUrl, 'Enlace del portal /aioncolab copiado', 'portal-url')}
            className="min-h-[38px] px-3 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {copiedId === 'portal-url' ? (
              <Check className="w-3.5 h-3.5 text-[#059669]" />
            ) : (
              <ExternalLink className="w-3.5 h-3.5 text-[#5e5f6e]" />
            )}
            <span>Copiar /aioncolab</span>
          </button>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncHistory}
            className="min-h-[38px] px-3 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#5e5f6e] ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Sincronizando...' : 'Sincronizar ventas'}</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[38px] px-4 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo colaborador</span>
          </button>
        </div>
      </div>

      {/* Obsidian Dark KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#9394a1]">
            Colaboradores
          </div>
          <div className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] mt-2 tabular-nums">
            {globalKpis.activeCount}
            <span className="text-sm font-normal text-[#9394a1] ml-1.5">
              / {globalKpis.totalCount}
            </span>
          </div>
          <div className="text-xs text-[#9394a1] mt-1">Con acceso activo</div>
        </div>

        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#9394a1]">
            Ventas con código
          </div>
          <div className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] mt-2 tabular-nums">
            {globalKpis.totalOrders}
          </div>
          <div className="text-xs text-[#9394a1] mt-1">Pedidos válidos</div>
        </div>

        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5de3ff]">
            Comisión confirmada
          </div>
          <div className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#5de3ff] mt-2 tabular-nums">
            {formatMXN(globalKpis.totalConfirmedComm)}
          </div>
          <div className="text-xs text-[#9394a1] mt-1">Pagados o confirmados</div>
        </div>

        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-4 sm:p-5 text-white">
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#9394a1]">
            Comisión pendiente
          </div>
          <div className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] mt-2 tabular-nums">
            {formatMXN(globalKpis.totalPendingComm)}
          </div>
          <div className="text-xs text-[#9394a1] mt-1">Por confirmar pago</div>
        </div>
      </div>

      {/* Collaborators List */}
      {loading ? (
        <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-10 flex items-center justify-center gap-2 text-sm text-[#5e5f6e]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
          <span>Cargando colaboradores...</span>
        </div>
      ) : collaborators.length === 0 ? (
        <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-10 text-center">
          <div className="w-12 h-12 rounded-[12px] bg-[#f7f7f8] border border-[#d9d9de] flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5 text-[#6c47ff]" />
          </div>
          <h2 className="text-base font-semibold text-[#131316]">
            Aún no has registrado colaboradores
          </h2>
          <p className="text-[13px] text-[#5e5f6e] max-w-md mx-auto mt-1 mb-5">
            Vincula cualquiera de tus códigos promocionales existentes a un colaborador, establece su porcentaje de ganancia (20% por defecto) y compártele su código de acceso para entrar a <span className="font-mono text-[#131316]">/aioncolab</span>.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[40px] px-4 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Crear primer colaborador</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {collaborators.map((collab) => {
            const linkedPromo = promoByCode.get(collab.promoCode.toUpperCase());
            const stats = statsByCollaborator.get(collab.id) || {
              validOrders: 0,
              confirmedOrders: 0,
              pendingOrders: 0,
              netSales: 0,
              confirmedCommission: 0,
              pendingCommission: 0,
            };
            const isRevealed = Boolean(revealedCodes[collab.id]);

            return (
              <div
                key={collab.id}
                className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  {/* Top Row: Name + Status + Commission */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-[#131316] truncate">
                          {collab.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(collab)}
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                            collab.active
                              ? 'bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]'
                              : 'bg-[#eeeef0] text-[#5e5f6e] border border-[#d9d9de]'
                          }`}
                        >
                          {collab.active ? 'Activo' : 'Pausado'}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#6c47ff]/[0.08] text-[#6c47ff] font-mono text-xs font-semibold">
                          <Tag className="w-3 h-3" />
                          <span>{collab.promoCode}</span>
                        </span>
                        {linkedPromo ? (
                          <span className="text-xs text-[#5e5f6e]">
                            Cliente recibe{' '}
                            <strong className="text-[#131316]">
                              {linkedPromo.type === 'percent'
                                ? `${linkedPromo.discount}%`
                                : formatMXN(linkedPromo.discount)}
                            </strong>
                            {!linkedPromo.active && (
                              <span className="text-[#b45309] ml-1">(Cupón inactivo)</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs text-[#b45309]">
                            Cupón no encontrado en Promociones
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#131316] text-white font-mono text-sm font-semibold tabular-nums">
                        <Percent className="w-3.5 h-3.5 text-[#5de3ff]" />
                        <span>{collab.commissionRate}%</span>
                      </div>
                      <div className="text-[11px] text-[#747686] mt-1">Comisión</div>
                    </div>
                  </div>

                  {/* Access Code Box */}
                  <div className="bg-[#f7f7f8] border border-[#d9d9de]/80 rounded-[10px] px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#6c47ff] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#747686]">
                          Código de acceso /aioncolab
                        </div>
                        <div className="font-mono text-xs sm:text-[13px] font-semibold text-[#131316] truncate">
                          {isRevealed ? collab.accessCode : maskCode(collab.accessCode)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedCodes((prev) => ({
                            ...prev,
                            [collab.id]: !prev[collab.id],
                          }))
                        }
                        aria-label={isRevealed ? 'Ocultar código' : 'Mostrar código'}
                        className="p-1.5 rounded-[6px] text-[#5e5f6e] hover:text-[#131316] hover:bg-white cursor-pointer"
                      >
                        {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            collab.accessCode,
                            `Código de acceso de ${collab.name} copiado`,
                            `code-${collab.id}`
                          )
                        }
                        aria-label="Copiar código de acceso"
                        className="p-1.5 rounded-[6px] text-[#5e5f6e] hover:text-[#131316] hover:bg-white cursor-pointer"
                      >
                        {copiedId === `code-${collab.id}` ? (
                          <Check className="w-4 h-4 text-[#059669]" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Performance Metrics */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-[#f7f7f8] rounded-[10px] p-3">
                      <div className="text-[11px] text-[#747686]">Ventas</div>
                      <div className="text-base font-bold text-[#131316] tabular-nums mt-0.5">
                        {stats.validOrders}
                      </div>
                      <div className="text-[11px] text-[#5e5f6e] tabular-nums truncate">
                        {formatMXN(stats.netSales)}
                      </div>
                    </div>
                    <div className="bg-[#ecfdf5]/70 border border-[#a7f3d0]/60 rounded-[10px] p-3">
                      <div className="text-[11px] text-[#047857]">Confirmada</div>
                      <div className="text-base font-bold text-[#047857] tabular-nums mt-0.5">
                        {formatMXN(stats.confirmedCommission)}
                      </div>
                      <div className="text-[11px] text-[#059669] tabular-nums">
                        {stats.confirmedOrders} ped.
                      </div>
                    </div>
                    <div className="bg-[#f7f7f8] rounded-[10px] p-3">
                      <div className="text-[11px] text-[#747686]">Pendiente</div>
                      <div className="text-base font-bold text-[#131316] tabular-nums mt-0.5">
                        {formatMXN(stats.pendingCommission)}
                      </div>
                      <div className="text-[11px] text-[#5e5f6e] tabular-nums">
                        {stats.pendingOrders} ped.
                      </div>
                    </div>
                  </div>

                  {collab.notes && (
                    <p className="text-xs text-[#5e5f6e] bg-[#f7f7f8] rounded-[8px] px-3 py-2">
                      {collab.notes}
                    </p>
                  )}
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-[#eeeef0] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(collab)}
                    className="px-3 py-1.5 bg-[#f7f7f8] hover:bg-[#eeeef0] text-[#131316] text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedId === `invite-${collab.id}` ? (
                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5 text-[#6c47ff]" />
                    )}
                    <span>Copiar invitación</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(collab)}
                      className="px-3 py-1.5 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#5e5f6e]" />
                      <span>Editar</span>
                    </button>

                    {confirmDeleteId === collab.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === collab.id}
                          onClick={() => handleDelete(collab)}
                          className="px-2.5 py-1.5 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-medium rounded-[6px] cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === collab.id ? '...' : 'Confirmar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#5e5f6e] hover:text-[#131316] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(collab.id)}
                        aria-label={`Eliminar a ${collab.name}`}
                        className="p-1.5 rounded-[6px] text-[#747686] hover:text-[#dc2626] hover:bg-[#fef2f2] cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Collaborator Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="bg-white rounded-[16px] border border-[#d9d9de] shadow-clerk-modal w-full max-w-lg max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#eeeef0] flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#131316] tracking-[-0.02em]">
                  {editingCollab ? 'Editar colaborador' : 'Nuevo colaborador'}
                </h2>
                <p className="text-xs text-[#5e5f6e] mt-0.5">
                  Configura su código promocional, porcentaje de ganancia y acceso al portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                className="p-1.5 rounded-[6px] text-[#5e5f6e] hover:text-[#131316] hover:bg-[#f7f7f8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {formError && (
                <div className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3.5 py-2.5">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1.5">
                  Nombre del colaborador *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ej. Sofía Hernández"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] text-base sm:text-sm text-[#131316] focus:border-[#6c47ff] focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#131316]">
                    Código promocional asignado *
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomPromoMode((v) => !v)}
                    className="text-[11px] font-medium text-[#6c47ff] hover:underline cursor-pointer"
                  >
                    {customPromoMode ? 'Elegir de la lista' : 'Escribir manualmente'}
                  </button>
                </div>

                {!customPromoMode && promoCodes.length > 0 ? (
                  <select
                    required
                    value={form.promoCode}
                    onChange={(e) => setForm((f) => ({ ...f, promoCode: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] text-base sm:text-sm text-[#131316] focus:border-[#6c47ff] focus:outline-none"
                  >
                    <option value="">Selecciona un cupón...</option>
                    {promoCodes.map((p) => {
                      const owner = assignedPromoCodes.get(p.code.toUpperCase());
                      const isOtherOwner =
                        owner &&
                        (!editingCollab ||
                          editingCollab.promoCode.toUpperCase() !== p.code.toUpperCase());
                      return (
                        <option key={p.id} value={p.code}>
                          {p.code} — {p.type === 'percent' ? `${p.discount}% dto.` : formatMXN(p.discount)}
                          {!p.active ? ' (Inactivo)' : ''}
                          {isOtherOwner ? ` [Asignado a ${owner}]` : ''}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={30}
                    value={form.promoCode}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        promoCode: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                      }))
                    }
                    placeholder="Ej. PECH10"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] text-base sm:text-sm font-mono uppercase text-[#131316] focus:border-[#6c47ff] focus:outline-none"
                  />
                )}
                <p className="text-[11px] text-[#747686] mt-1">
                  Usa uno de los cupones de "Corporal y promociones". El cliente recibe el descuento configurado en ese cupón.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1.5">
                    Porcentaje de comisión (%) *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      required
                      min={0}
                      max={100}
                      step="0.5"
                      value={form.commissionRate}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, commissionRate: e.target.value }))
                      }
                      className="w-full pl-3.5 pr-9 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] text-base sm:text-sm font-mono text-[#131316] focus:border-[#6c47ff] focus:outline-none"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#747686]">
                      %
                    </span>
                  </div>
                  <p className="text-[11px] text-[#747686] mt-1">
                    Por defecto 20%. Puedes ajustarlo por colaborador.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1.5">
                    Código de acceso privado *
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      minLength={6}
                      maxLength={32}
                      value={form.accessCode}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          accessCode: normalizeAccessCode(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2.5 bg-[#f7f7f8] border border-[#d9d9de] rounded-[8px] text-base sm:text-xs font-mono uppercase text-[#131316] focus:border-[#6c47ff] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      title="Generar nuevo código"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          accessCode: generateCollaboratorAccessCode(),
                        }))
                      }
                      className="px-2.5 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] rounded-[8px] text-[#131316] shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-[#747686] mt-1">
                    {editingCollab
                      ? 'Si lo regeneras, el código anterior dejará de funcionar.'
                      : 'Clave única para iniciar sesión en /aioncolab.'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1.5">
                  Notas internas (opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Ej. Contacto WhatsApp, método de pago de comisiones, acuerdos..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[#d9d9de] rounded-[8px] text-base sm:text-sm text-[#131316] focus:border-[#6c47ff] focus:outline-none resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                  className="w-4 h-4 rounded accent-[#6c47ff]"
                />
                <span className="text-xs font-medium text-[#131316]">
                  Permitir acceso activo al portal /aioncolab
                </span>
              </label>

              <div className="pt-3 border-t border-[#eeeef0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#5e5f6e] hover:text-[#131316] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[38px] px-5 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingCollab ? 'Guardar cambios' : 'Crear colaborador'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
