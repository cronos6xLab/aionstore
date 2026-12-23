import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { buildCustomerFollowUpUrl, formatMXN } from '../../lib/pricing';
import { deleteOrder, updateOrderStatusAndNotes } from '../../lib/storeService';
import type { Order, OrderStatus, PaymentStatus } from '../../types';

const CARRIER_PRESETS = [
  'Estafeta',
  'DHL',
  'FedEx',
  'Redpack',
  'J&T Express',
  'Paquetexpress',
  'UPS',
  'Correos de México',
];

interface OrdersModuleProps {
  orders: Order[];
  loading: boolean;
  onNotify: (msg: string) => void;
}

const STATUS_OPTIONS: Array<{ value: OrderStatus; label: string; style: string }> = [
  { value: 'pendiente', label: 'Pendiente', style: 'text-[#b45309] bg-[#fffbeb] border-[#fde68a]' },
  { value: 'nuevo', label: 'Nuevo', style: 'text-[#b45309] bg-[#fffbeb] border-[#fde68a]' },
  { value: 'confirmado', label: 'Confirmado', style: 'text-[#1d4ed8] bg-[#eff6ff] border-[#bfdbfe]' },
  { value: 'preparando', label: 'En preparación', style: 'text-[#6d28d9] bg-[#f5f3ff] border-[#ddd6fe]' },
  { value: 'enviado', label: 'Enviado', style: 'text-[#0f766e] bg-[#f0fdfa] border-[#99f6e4]' },
  { value: 'entregado', label: 'Entregado', style: 'text-[#15803d] bg-[#f0fdf4] border-[#bbf7d0]' },
  { value: 'cancelado', label: 'Cancelado', style: 'text-[#b91c1c] bg-[#fef2f2] border-[#fecaca]' },
];

const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; style: string }
> = {
  pagado: { label: 'Pagado', style: 'text-[#15803d] bg-[#f0fdf4] border-[#bbf7d0]' },
  oxxo_pendiente: { label: 'OXXO pendiente', style: 'text-[#b45309] bg-[#fffbeb] border-[#fde68a]' },
  pendiente_pago: { label: 'Sin pagar', style: 'text-[#5e5f6e] bg-[#f7f7f8] border-[#d9d9de]' },
  fallido: { label: 'Expirado / Fallido', style: 'text-[#b91c1c] bg-[#fef2f2] border-[#fecaca]' },
  reembolsado: { label: 'Reembolsado', style: 'text-[#6d28d9] bg-[#f5f3ff] border-[#ddd6fe]' },
};

function formatOrderDate(createdAt: Order['createdAt']): string {
  if (!createdAt) return 'Reciente';
  let date: Date;
  if (createdAt instanceof Date) {
    date = createdAt;
  } else if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    date = new Date(createdAt.seconds * 1000);
  } else {
    return 'Reciente';
  }
  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusMeta(status: OrderStatus) {
  return STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];
}

function getOrderTimestampMs(createdAt: Order['createdAt']): number {
  if (!createdAt) return 0;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    return createdAt.seconds * 1000;
  }
  return 0;
}

export function OrdersModule({ orders, loading, onNotify }: OrdersModuleProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editStatus, setEditStatus] = useState<OrderStatus>('pendiente');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('pendiente_pago');
  const [editTrackingCarrier, setEditTrackingCarrier] = useState('');
  const [editTrackingNumber, setEditTrackingNumber] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingStripe, setSyncingStripe] = useState(false);
  const [batchSyncingStripe, setBatchSyncingStripe] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const channelCacheRef = useRef<Record<string, string>>({});
  const autoStripeSyncedRef = useRef(false);

  const resolveCollabChannelId = async (promoCode?: string): Promise<string | undefined> => {
    const clean = (promoCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (clean.length < 2) return undefined;
    if (channelCacheRef.current[clean]) {
      return channelCacheRef.current[clean];
    }
    try {
      const user = auth.currentUser;
      if (!user) return undefined;
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/collaborator/channels', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ promoCodes: [clean] }),
      });
      if (!resp.ok) return undefined;
      const data = (await resp.json().catch(() => null)) as {
        channels?: Record<string, string>;
      } | null;
      const ch = data?.channels?.[clean];
      if (ch) {
        channelCacheRef.current[clean] = ch;
        return ch;
      }
    } catch {
      // Non-blocking fallback
    }
    return undefined;
  };

  const metrics = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'cancelado');
    const revenue = activeOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const avgTicket = activeOrders.length > 0 ? revenue / activeOrders.length : 0;
    const pending = orders.filter((o) =>
      ['pendiente', 'nuevo', 'confirmado', 'preparando'].includes(o.status)
    ).length;
    const newCount = orders.filter(
      (o) => o.status === 'pendiente' || o.status === 'nuevo'
    ).length;
    return { revenue, totalOrders: orders.length, avgTicket, pending, newCount };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.folio.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.customerEmail || '').toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerAddress.toLowerCase().includes(q) ||
        (o.customerAccessCode || '').toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const pendingStripeOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        Boolean(o.stripeSessionId) &&
        o.status !== 'cancelado' &&
        (o.paymentStatus === 'pendiente_pago' || o.paymentStatus === 'oxxo_pendiente')
    );
  }, [orders]);

  const syncPendingStripeOrders = async (silent: boolean) => {
    const now = Date.now();
    const maxAgeMs = 72 * 60 * 60 * 1000;
    const candidates = (
      silent
        ? pendingStripeOrders.filter((o) => {
            const ts = getOrderTimestampMs(o.createdAt);
            return ts === 0 || now - ts <= maxAgeMs;
          })
        : pendingStripeOrders
    ).slice(0, silent ? 10 : 25);

    if (candidates.length === 0) {
      if (!silent) {
        onNotify('No hay pedidos pendientes de pago en Stripe por verificar');
      }
      return;
    }

    if (!silent) setBatchSyncingStripe(true);
    let updatedCount = 0;
    let paidCount = 0;

    try {
      for (const order of candidates) {
        if (!order.stripeSessionId) continue;
        try {
          const resp = await fetch(
            `/api/stripe/verify-session?session_id=${encodeURIComponent(order.stripeSessionId)}`
          );
          if (!resp.ok) continue;
          const data = (await resp.json().catch(() => null)) as {
            paymentStatus?: PaymentStatus;
          } | null;
          const verifiedPayment = data?.paymentStatus;
          if (!verifiedPayment || verifiedPayment === order.paymentStatus) continue;

          const nextStatus: OrderStatus =
            verifiedPayment === 'pagado' &&
            (order.status === 'pendiente' || order.status === 'nuevo')
              ? 'confirmado'
              : order.status;

          const collabChannelId = await resolveCollabChannelId(order.couponCode);
          await updateOrderStatusAndNotes(
            order.id,
            nextStatus,
            order.adminNotes || '',
            verifiedPayment,
            {
              trackingCarrier: order.trackingCarrier || '',
              trackingNumber: order.trackingNumber || '',
              collabChannelId,
            }
          );
          updatedCount += 1;
          if (verifiedPayment === 'pagado') paidCount += 1;
        } catch {
          // Continue verifying remaining sessions
        }
      }

      if (updatedCount > 0) {
        onNotify(
          paidCount > 0
            ? `Stripe sincronizado: ${paidCount} pago(s) confirmado(s)`
            : `Stripe sincronizado: ${updatedCount} pedido(s) actualizado(s)`
        );
      } else if (!silent) {
        onNotify(`Verificados ${candidates.length} pedido(s) en Stripe: sin cambios recientes`);
      }
    } finally {
      if (!silent) setBatchSyncingStripe(false);
    }
  };

  // Silent one-time auto-sync of recent pending Stripe orders when admin opens Orders
  useEffect(() => {
    if (loading || autoStripeSyncedRef.current || pendingStripeOrders.length === 0) return;
    autoStripeSyncedRef.current = true;
    void syncPendingStripeOrders(true);
  }, [loading, pendingStripeOrders.length]);

  const openDetail = (order: Order) => {
    setSelectedOrder(order);
    setEditStatus(order.status);
    setEditPaymentStatus(order.paymentStatus || 'pendiente_pago');
    setEditTrackingCarrier(order.trackingCarrier || '');
    setEditTrackingNumber(order.trackingNumber || '');
    setEditNotes(order.adminNotes || '');
    setConfirmDelete(false);
  };

  const handleSaveOrder = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const nextPayment =
        selectedOrder.paymentStatus || selectedOrder.stripeSessionId
          ? editPaymentStatus
          : undefined;
      const collabChannelId = await resolveCollabChannelId(selectedOrder.couponCode);
      const cleanCarrier = editTrackingCarrier.trim();
      const cleanNumber = editTrackingNumber.trim();
      await updateOrderStatusAndNotes(selectedOrder.id, editStatus, editNotes, nextPayment, {
        trackingCarrier: cleanCarrier,
        trackingNumber: cleanNumber,
        collabChannelId,
      });
      setSelectedOrder({
        ...selectedOrder,
        status: editStatus,
        paymentStatus: nextPayment ?? selectedOrder.paymentStatus,
        trackingCarrier: cleanCarrier,
        trackingNumber: cleanNumber,
        adminNotes: editNotes,
      });
      onNotify(`Pedido ${selectedOrder.folio} actualizado`);
    } catch (err) {
      console.error(err);
      onNotify('Error al actualizar el pedido');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyStripeOrder = async () => {
    if (!selectedOrder?.stripeSessionId) return;
    setSyncingStripe(true);
    try {
      const resp = await fetch(
        `/api/stripe/verify-session?session_id=${encodeURIComponent(selectedOrder.stripeSessionId)}`
      );
      const data = await resp.json();
      if (!resp.ok || !data?.paymentStatus) {
        onNotify(data?.error || 'No se pudo consultar Stripe');
        return;
      }
      const verifiedPayment = data.paymentStatus as PaymentStatus;
      const nextStatus: OrderStatus =
        verifiedPayment === 'pagado' &&
        (editStatus === 'pendiente' || editStatus === 'nuevo')
          ? 'confirmado'
          : editStatus;

      const collabChannelId = await resolveCollabChannelId(selectedOrder.couponCode);
      const cleanCarrier = editTrackingCarrier.trim();
      const cleanNumber = editTrackingNumber.trim();
      await updateOrderStatusAndNotes(
        selectedOrder.id,
        nextStatus,
        editNotes,
        verifiedPayment,
        {
          trackingCarrier: cleanCarrier,
          trackingNumber: cleanNumber,
          collabChannelId,
        }
      );
      setEditPaymentStatus(verifiedPayment);
      setEditStatus(nextStatus);
      setSelectedOrder({
        ...selectedOrder,
        status: nextStatus,
        paymentStatus: verifiedPayment,
        trackingCarrier: cleanCarrier,
        trackingNumber: cleanNumber,
        adminNotes: editNotes,
      });
      onNotify(`Stripe verificado: ${PAYMENT_STATUS_META[verifiedPayment].label}`);
    } catch {
      onNotify('Error al conectar con Stripe');
    } finally {
      setSyncingStripe(false);
    }
  };

  const handleCopyAddress = async (order: Order) => {
    const lines = [
      `Destinatario: ${order.customerName}`,
      `Teléfono: ${order.customerPhone}`,
      order.customerEmail ? `Correo: ${order.customerEmail}` : '',
      `Dirección: ${order.customerAddress}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      onNotify('Datos de envío copiados para guía');
    } catch {
      onNotify('No se pudo copiar automáticamente');
    }
  };

  const handleDeleteOrder = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const collabChannelId = await resolveCollabChannelId(selectedOrder.couponCode);
      await deleteOrder(selectedOrder.id, collabChannelId);
      onNotify(`Pedido ${selectedOrder.folio} eliminado`);
      setSelectedOrder(null);
    } catch (err) {
      console.error(err);
      onNotify('Error al eliminar el pedido');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Metrics Row — Clerk Obsidian Dark Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white">
          <div className="text-xs text-[#9394a1] mb-1.5">Ingresos activos</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums tracking-[-0.02em]">
            {formatMXN(metrics.revenue)}
          </div>
          <div className="text-[11px] text-[#9394a1] mt-1.5">Sin pedidos cancelados</div>
        </div>
        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white">
          <div className="text-xs text-[#9394a1] mb-1.5">Pedidos totales</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums tracking-[-0.02em]">
            {metrics.totalOrders}
          </div>
          <div className="text-[11px] text-[#5de3ff] font-mono mt-1.5 tabular-nums">
            {metrics.newCount} sin revisar
          </div>
        </div>
        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white">
          <div className="text-xs text-[#9394a1] mb-1.5">Ticket promedio</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums tracking-[-0.02em]">
            {formatMXN(metrics.avgTicket)}
          </div>
          <div className="text-[11px] text-[#9394a1] mt-1.5">Por pedido confirmado</div>
        </div>
        <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white">
          <div className="text-xs text-[#9394a1] mb-1.5">En proceso</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums tracking-[-0.02em]">
            {metrics.pending}
          </div>
          <div className="text-[11px] text-[#9394a1] mt-1.5">Pendientes, confirmados o preparando</div>
        </div>
      </div>

      {/* Filters + Search */}
      <div className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card overflow-hidden">
        <div className="p-4 border-b border-[#eeeef0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === 'all'
                  ? 'bg-[#131316] text-white'
                  : 'text-[#5e5f6e] hover:bg-[#f7f7f8] hover:text-[#131316]'
              }`}
            >
              Todos ({orders.length})
            </button>
            {STATUS_OPTIONS.map((opt) => {
              const count = orders.filter((o) => o.status === opt.value).length;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    statusFilter === opt.value
                      ? 'bg-[#131316] text-white'
                      : 'text-[#5e5f6e] hover:bg-[#f7f7f8] hover:text-[#131316]'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              disabled={batchSyncingStripe || pendingStripeOrders.length === 0}
              onClick={() => void syncPendingStripeOrders(false)}
              className="px-3 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
              title="Consultar en Stripe el estado real de pagos pendientes"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#6c47ff] ${batchSyncingStripe ? 'animate-spin' : ''}`}
              />
              <span>
                {batchSyncingStripe
                  ? 'Sincronizando...'
                  : `Sincronizar Stripe${
                      pendingStripeOrders.length > 0 ? ` (${pendingStripeOrders.length})` : ''
                    }`}
              </span>
            </button>

            <div className="relative w-full lg:w-64">
              <Search className="w-4 h-4 text-[#747686] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar folio, cliente o teléfono..."
                className="w-full pl-9 pr-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-xs text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Orders Table */}
        {loading ? (
          <div className="p-10 text-center text-xs text-[#5e5f6e] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
            <span>Cargando pedidos...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#131316] mb-1">
              {orders.length === 0
                ? 'Aún no hay pedidos registrados'
                : 'No hay pedidos que coincidan con el filtro'}
            </p>
            <p className="text-xs text-[#5e5f6e]">
              {orders.length === 0
                ? 'Cuando un cliente confirme un pedido en la tienda aparecerá aquí en tiempo real.'
                : 'Prueba limpiando la búsqueda o seleccionando otro estado.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#eeeef0] bg-[#f7f7f8] text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e]">
                  <th className="py-3 px-4 font-medium">Folio</th>
                  <th className="py-3 px-4 font-medium">Fecha</th>
                  <th className="py-3 px-4 font-medium">Cliente</th>
                  <th className="py-3 px-4 font-medium">Pago</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium">Estado</th>
                  <th className="py-3 px-4 font-medium text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeeef0] text-sm">
                {filteredOrders.map((order) => {
                  const statusMeta = getStatusMeta(order.status);
                  const paymentMeta = order.paymentStatus
                    ? PAYMENT_STATUS_META[order.paymentStatus]
                    : null;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => openDetail(order)}
                      className="hover:bg-[#f7f7f8]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#131316] whitespace-nowrap">
                        {order.folio}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5e5f6e] whitespace-nowrap tabular-nums">
                        {formatOrderDate(order.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm font-medium text-[#131316]">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-[#5e5f6e] font-mono">
                          {order.customerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {paymentMeta ? (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded-[6px] ${paymentMeta.style}`}
                          >
                            {paymentMeta.label}
                          </span>
                        ) : (
                          <span className="text-xs text-[#5e5f6e]">Manual</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-semibold text-[#131316] whitespace-nowrap tabular-nums">
                        {formatMXN(order.total)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-[11px] font-medium border rounded-[6px] ${statusMeta.style}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(order);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#131316] hover:text-[#6c47ff] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Slide-Over Panel */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/55 backdrop-blur-[2px] flex justify-end"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full flex flex-col shadow-clerk-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#eeeef0] flex items-center justify-between">
              <div>
                <div className="font-mono text-sm font-semibold text-[#131316]">
                  {selectedOrder.folio}
                </div>
                <div className="text-xs text-[#5e5f6e]">
                  {formatOrderDate(selectedOrder.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-9 h-9 rounded-[8px] bg-[#f7f7f8] border border-[#d9d9de] flex items-center justify-center text-[#131316] hover:bg-[#eeeef0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Customer & Shipping Data */}
              <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium">
                    Datos del cliente y envío
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyAddress(selectedOrder)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6c47ff] hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copiar envío</span>
                  </button>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#5e5f6e]">Nombre</span>
                  <span className="font-medium text-[#131316] text-right">{selectedOrder.customerName}</span>
                </div>
                {selectedOrder.customerEmail && (
                  <div className="flex justify-between gap-4">
                    <span className="text-[#5e5f6e]">Correo</span>
                    <span className="font-mono text-[#131316] text-right truncate">
                      {selectedOrder.customerEmail}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="text-[#5e5f6e]">Teléfono / WhatsApp</span>
                  <span className="font-mono text-[#131316]">{selectedOrder.customerPhone}</span>
                </div>
                {selectedOrder.customerAccessCode && (
                  <div className="flex items-center justify-between gap-4 pt-1">
                    <span className="text-[#5e5f6e]">Código de cliente</span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            selectedOrder.customerAccessCode || ''
                          );
                          onNotify('Código de cliente copiado');
                        } catch {
                          onNotify('No se pudo copiar automáticamente');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#6c47ff] bg-white border border-[#d9d9de] hover:border-[#6c47ff] px-2 py-0.5 rounded-[5px] cursor-pointer transition-colors"
                      title="Copiar código para compartir con el cliente"
                    >
                      <span>{selectedOrder.customerAccessCode}</span>
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {selectedOrder.shippingAddress ? (
                  <div className="pt-2 mt-2 border-t border-[#d9d9de] space-y-1">
                    <div className="text-[11px] font-medium text-[#6c47ff]">
                      Dirección verificada para paquetería
                    </div>
                    <p className="text-[#131316]">
                      {selectedOrder.shippingAddress.street} #{selectedOrder.shippingAddress.exteriorNumber}
                      {selectedOrder.shippingAddress.interiorNumber
                        ? ` Int. ${selectedOrder.shippingAddress.interiorNumber}`
                        : ''}
                    </p>
                    <p className="text-[#131316]">
                      Col. {selectedOrder.shippingAddress.neighborhood} · C.P.{' '}
                      <span className="font-mono font-medium">
                        {selectedOrder.shippingAddress.postalCode}
                      </span>
                    </p>
                    <p className="text-[#131316]">
                      {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.state}
                    </p>
                    {selectedOrder.shippingAddress.references && (
                      <p className="text-[#5e5f6e]">
                        Ref: {selectedOrder.shippingAddress.references}
                      </p>
                    )}
                  </div>
                ) : (
                  selectedOrder.customerAddress && (
                    <div className="flex justify-between gap-4">
                      <span className="text-[#5e5f6e] shrink-0">Dirección</span>
                      <span className="text-[#131316] text-right">
                        {selectedOrder.customerAddress}
                      </span>
                    </div>
                  )
                )}

                {selectedOrder.customerNotes && (
                  <div className="pt-2 mt-2 border-t border-[#d9d9de]">
                    <span className="text-[#5e5f6e] block mb-0.5">Notas del cliente:</span>
                    <p className="text-[#131316]">{selectedOrder.customerNotes}</p>
                  </div>
                )}
              </div>

              {/* Stripe Payment Status Box */}
              {selectedOrder.stripeSessionId && (
                <div className="bg-white border border-[#d9d9de] rounded-[12px] p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium mb-1">
                      <CreditCard className="w-3.5 h-3.5 text-[#6c47ff]" />
                      <span>Pago en línea (Stripe)</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded-[6px] ${
                          PAYMENT_STATUS_META[editPaymentStatus].style
                        }`}
                      >
                        {PAYMENT_STATUS_META[editPaymentStatus].label}
                      </span>
                      <span className="font-mono text-[10px] text-[#747686] truncate max-w-[180px]">
                        {selectedOrder.stripeSessionId}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={syncingStripe}
                    onClick={handleVerifyStripeOrder}
                    className="px-3 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingStripe ? 'animate-spin' : ''}`} />
                    <span>Verificar en Stripe</span>
                  </button>
                </div>
              )}

              {/* Line Items Breakdown */}
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium mb-3">
                  Desglose del pedido ({selectedOrder.items.length})
                </div>
                <div className="divide-y divide-[#eeeef0] border border-[#d9d9de] rounded-[12px] overflow-hidden">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={item.id || idx} className="p-4 bg-white">
                      {item.type === 'individual' && (
                        <div className="flex justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-[#5e5f6e]">
                              {item.aromaCodigo} · {item.aromaBrand}
                            </div>
                            <div className="text-sm font-semibold text-[#131316]">
                              {item.aromaNombre}
                            </div>
                            <div className="text-xs text-[#5e5f6e] mt-0.5">
                              {item.modelName} · {item.concentrationLabel}
                              {item.withFeromonas ? ' · +Feromonas' : ''} · ×{item.quantity}
                            </div>
                          </div>
                          <div className="font-mono text-sm font-semibold text-[#131316] tabular-nums shrink-0">
                            {formatMXN(item.total)}
                          </div>
                        </div>
                      )}

                      {item.type === 'promo' && (
                        <div>
                          <div className="flex justify-between gap-3 mb-2">
                            <div>
                              <div className="text-xs font-medium text-[#6c47ff]">
                                Paquete {item.required}×{item.payFor} ({item.volume})
                              </div>
                              <div className="text-sm font-semibold text-[#131316]">
                                {item.modelName} · {item.concentrationLabel}
                              </div>
                            </div>
                            <div className="font-mono text-sm font-semibold text-[#131316] tabular-nums shrink-0">
                              {formatMXN(item.total)}
                            </div>
                          </div>
                          <div className="pl-3 border-l-2 border-[#eeeef0] space-y-1">
                            {item.aromas.map((a) => (
                              <div
                                key={a.codigo}
                                className="flex justify-between text-xs text-[#5e5f6e]"
                              >
                                <span>
                                  <span className="font-mono text-[#131316]">{a.codigo}</span>{' '}
                                  {a.nombre}
                                  {a.withFeromonas ? ' (+Feromonas)' : ''}
                                </span>
                                <span className="font-mono text-[#131316]">×{a.quantity}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.type === 'bodycare' && (
                        <div className="flex justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-[#131316]">
                              {item.productName}
                            </div>
                            <div className="text-xs text-[#5e5f6e]">
                              Aroma: [{item.aromaCodigo}] {item.aromaNombre} · ×{item.quantity}
                            </div>
                          </div>
                          <div className="font-mono text-sm font-semibold text-[#131316] tabular-nums shrink-0">
                            {formatMXN(item.total)}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#5e5f6e]">
                  <span>Subtotal</span>
                  <span className="font-mono text-[#131316] tabular-nums">
                    {formatMXN(selectedOrder.subtotal)}
                  </span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-[#15803d]">
                    <span>Descuento ({selectedOrder.couponCode || 'Cupón'})</span>
                    <span className="font-mono tabular-nums">
                      -{formatMXN(selectedOrder.discount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#5e5f6e]">
                  <span>Envío</span>
                  <span className="font-mono text-[#131316] tabular-nums">
                    {selectedOrder.freeShipping ? 'GRATIS' : formatMXN(selectedOrder.shippingCost)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#d9d9de] text-sm font-semibold text-[#131316]">
                  <span>Total</span>
                  <span className="font-mono text-lg tabular-nums">
                    {formatMXN(selectedOrder.total)}
                  </span>
                </div>
              </div>

              {/* Admin Status, Tracking & Private Notes */}
              <div className="space-y-4 pt-2 border-t border-[#eeeef0]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#131316] mb-1.5">
                      Estado del pedido
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                      className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(selectedOrder.paymentStatus || selectedOrder.stripeSessionId) && (
                    <div>
                      <label className="block text-xs font-medium text-[#131316] mb-1.5">
                        Estado del pago
                      </label>
                      <select
                        value={editPaymentStatus}
                        onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                        className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                      >
                        {(Object.keys(PAYMENT_STATUS_META) as PaymentStatus[]).map((ps) => (
                          <option key={ps} value={ps}>
                            {PAYMENT_STATUS_META[ps].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Dedicated Customer-Visible Shipping Tracking */}
                <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-3.5 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium">
                    <Truck className="w-3.5 h-3.5 text-[#6c47ff]" />
                    <span>Envío y número de guía (visible para el cliente)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#131316] mb-1">
                        Paquetería
                      </label>
                      <input
                        type="text"
                        list="aion-carrier-presets"
                        maxLength={60}
                        value={editTrackingCarrier}
                        onChange={(e) => setEditTrackingCarrier(e.target.value)}
                        placeholder="Ej. Estafeta, DHL, FedEx"
                        className="w-full px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20"
                      />
                      <datalist id="aion-carrier-presets">
                        {CARRIER_PRESETS.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#131316] mb-1">
                        Número de guía
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={editTrackingNumber}
                        onChange={(e) => setEditTrackingNumber(e.target.value)}
                        placeholder="Ej. 12345678901234"
                        className="w-full px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] font-mono text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#747686]">
                    Al guardar, esta guía se sincroniza al portal "Mis pedidos" del cliente y se incluye automáticamente en el mensaje de WhatsApp.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1.5">
                    Notas internas (privado — solo visible para el administrador)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Comentarios internos de preparación, incidencias o recordatorios..."
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#eeeef0] bg-[#f7f7f8] space-y-2.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveOrder}
                  className="flex-1 py-2.5 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
                <a
                  href={buildCustomerFollowUpUrl({
                    ...selectedOrder,
                    status: editStatus,
                    trackingCarrier: editTrackingCarrier.trim(),
                    trackingNumber: editTrackingNumber.trim(),
                    adminNotes: editNotes,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-[#1fa855] hover:bg-[#15803d] text-white text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Notificar WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-2 text-xs text-[#5e5f6e] hover:text-[#b91c1c] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar pedido</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3 py-2 text-xs">
                  <span className="text-[#b91c1c]">¿Confirmar eliminación permanente?</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 text-[#5e5f6e] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDeleteOrder}
                      className="px-3 py-1 bg-[#b91c1c] text-white rounded-[6px] font-medium cursor-pointer"
                    >
                      Sí, eliminar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
