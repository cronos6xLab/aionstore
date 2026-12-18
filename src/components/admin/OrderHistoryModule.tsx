import { useMemo, useState } from 'react';
import {
  Calendar,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildCustomerFollowUpUrl,
  exportOrdersToCsv,
  formatMXN,
} from '../../lib/pricing';
import { deleteOrder, updateOrderStatusAndNotes } from '../../lib/storeService';
import type { Order, OrderStatus, PaymentStatus } from '../../types';

interface OrderHistoryModuleProps {
  orders: Order[];
  loading: boolean;
  onNotify: (msg: string) => void;
}

type HistoryStatusFilter = 'all' | 'pendiente' | 'enviado' | 'entregado' | 'cancelado';
type DateRangeFilter = 'all' | 'today' | '7d' | '30d';

const STATUS_EDIT_OPTIONS: Array<{ value: OrderStatus; label: string; style: string }> = [
  { value: 'pendiente', label: 'Pendiente', style: 'text-[#b45309] bg-[#fffbeb] border-[#fde68a]' },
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
  fallido: { label: 'Fallido', style: 'text-[#b91c1c] bg-[#fef2f2] border-[#fecaca]' },
  reembolsado: { label: 'Reembolsado', style: 'text-[#6d28d9] bg-[#f5f3ff] border-[#ddd6fe]' },
};

function getOrderDateObj(createdAt: Order['createdAt']): Date | null {
  if (!createdAt) return null;
  if (createdAt instanceof Date) return createdAt;
  if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    return new Date(createdAt.seconds * 1000);
  }
  return null;
}

function formatDateFull(createdAt: Order['createdAt']): string {
  const date = getOrderDateObj(createdAt);
  if (!date) return 'Reciente';
  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isPendingGroup(status: OrderStatus): boolean {
  return (
    status === 'pendiente' ||
    status === 'nuevo' ||
    status === 'confirmado' ||
    status === 'preparando'
  );
}

function getStatusBadge(status: OrderStatus) {
  if (status === 'nuevo') {
    return { label: 'Pendiente', style: 'text-[#b45309] bg-[#fffbeb] border-[#fde68a]' };
  }
  return (
    STATUS_EDIT_OPTIONS.find((s) => s.value === status) || STATUS_EDIT_OPTIONS[0]
  );
}

export function OrderHistoryModule({
  orders,
  loading,
  onNotify,
}: OrderHistoryModuleProps) {
  const [statusFilter, setStatusFilter] = useState<HistoryStatusFilter>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [search, setSearch] = useState('');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editStatus, setEditStatus] = useState<OrderStatus>('pendiente');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('pendiente_pago');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingStripe, setSyncingStripe] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const counts = useMemo(() => {
    return {
      all: orders.length,
      pendiente: orders.filter((o) => isPendingGroup(o.status)).length,
      enviado: orders.filter((o) => o.status === 'enviado').length,
      entregado: orders.filter((o) => o.status === 'entregado').length,
      cancelado: orders.filter((o) => o.status === 'cancelado').length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return orders.filter((o) => {
      if (statusFilter === 'pendiente' && !isPendingGroup(o.status)) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'pendiente' &&
        o.status !== statusFilter
      ) {
        return false;
      }

      if (dateFilter !== 'all') {
        const d = getOrderDateObj(o.createdAt);
        if (!d) return false;
        const ms = d.getTime();
        if (dateFilter === 'today' && ms < startOfToday.getTime()) return false;
        if (dateFilter === '7d' && ms < now - 7 * 86400000) return false;
        if (dateFilter === '30d' && ms < now - 30 * 86400000) return false;
      }

      if (!q) return true;
      const itemMatch = (o.items || []).some((item) => {
        if (item.type === 'individual') {
          return (
            item.aromaCodigo.toLowerCase().includes(q) ||
            item.aromaNombre.toLowerCase().includes(q)
          );
        }
        if (item.type === 'promo') {
          return item.aromas.some(
            (a) =>
              a.codigo.toLowerCase().includes(q) ||
              a.nombre.toLowerCase().includes(q)
          );
        }
        return (
          item.productName.toLowerCase().includes(q) ||
          item.aromaCodigo.toLowerCase().includes(q)
        );
      });

      return (
        o.folio.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerAddress.toLowerCase().includes(q) ||
        itemMatch
      );
    });
  }, [orders, statusFilter, dateFilter, search]);

  const filteredTotal = useMemo(
    () =>
      filteredOrders
        .filter((o) => o.status !== 'cancelado')
        .reduce((sum, o) => sum + (o.total || 0), 0),
    [filteredOrders]
  );

  const openDetail = (order: Order) => {
    setSelectedOrder(order);
    setEditStatus(order.status === 'nuevo' ? 'pendiente' : order.status);
    setEditPaymentStatus(order.paymentStatus || 'pendiente_pago');
    setEditNotes(order.adminNotes || '');
    setConfirmDelete(false);
  };

  const handleSave = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const nextPayment =
        selectedOrder.paymentStatus || selectedOrder.stripeSessionId
          ? editPaymentStatus
          : undefined;
      await updateOrderStatusAndNotes(selectedOrder.id, editStatus, editNotes, nextPayment);
      setSelectedOrder({
        ...selectedOrder,
        status: editStatus,
        paymentStatus: nextPayment ?? selectedOrder.paymentStatus,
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
      await updateOrderStatusAndNotes(selectedOrder.id, nextStatus, editNotes, verifiedPayment);
      setEditPaymentStatus(verifiedPayment);
      setEditStatus(nextStatus);
      setSelectedOrder({
        ...selectedOrder,
        status: nextStatus,
        paymentStatus: verifiedPayment,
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

  const handleDelete = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    try {
      await deleteOrder(selectedOrder.id);
      onNotify(`Pedido ${selectedOrder.folio} eliminado`);
      setSelectedOrder(null);
    } catch (err) {
      console.error(err);
      onNotify('Error al eliminar el pedido');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const csv = exportOrdersToCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aion-historial-pedidos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exportados ${filteredOrders.length} pedidos a CSV`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
            Historial de Pedidos
          </h2>
          <p className="text-xs text-[#5e5f6e] tabular-nums mt-0.5">
            {filteredOrders.length} pedidos mostrados · Monto acumulado{' '}
            <strong className="font-mono text-[#131316]">{formatMXN(filteredTotal)}</strong>
          </p>
        </div>
        <button
          type="button"
          disabled={filteredOrders.length === 0}
          onClick={handleExport}
          className="px-4 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline hover:bg-[#f7f7f8] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar historial CSV</span>
        </button>
      </div>

      {/* Filters & Complete Firebase Table */}
      <div className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card overflow-hidden">
        <div className="p-4 border-b border-[#eeeef0] space-y-3">
          {/* Primary Status Filters: Todos, Pendiente, Enviado, Entregado, Cancelado */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {(
                [
                  { id: 'all', label: `Todos (${counts.all})` },
                  { id: 'pendiente', label: `Pendiente (${counts.pendiente})` },
                  { id: 'enviado', label: `Enviado (${counts.enviado})` },
                  { id: 'entregado', label: `Entregado (${counts.entregado})` },
                  { id: 'cancelado', label: `Cancelado (${counts.cancelado})` },
                ] as Array<{ id: HistoryStatusFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#131316] text-white'
                      : 'bg-[#f7f7f8] text-[#5e5f6e] hover:text-[#131316]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full lg:w-auto">
              <div className="relative inline-flex items-center">
                <Calendar className="w-3.5 h-3.5 text-[#747686] absolute left-2.5 pointer-events-none" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as DateRangeFilter)}
                  className="pl-8 pr-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                >
                  <option value="all">Todas las fechas</option>
                  <option value="today">Hoy</option>
                  <option value="7d">Últimos 7 días</option>
                  <option value="30d">Últimos 30 días</option>
                </select>
              </div>

              <div className="relative flex-1 lg:w-64">
                <Search className="w-3.5 h-3.5 text-[#747686] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Folio, cliente, teléfono o aroma..."
                  className="w-full pl-8 pr-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                />
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-[#5e5f6e] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
            <span>Sincronizando historial de Firebase...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-[#131316] mb-1">
              {orders.length === 0
                ? 'Todavía no hay pedidos registrados en Firebase'
                : 'Sin pedidos para los filtros seleccionados'}
            </p>
            <p className="text-xs text-[#5e5f6e]">
              {orders.length === 0
                ? 'Cada pedido confirmado desde la tienda se registrará automáticamente aquí.'
                : 'Cambia el filtro de estado o limpia la búsqueda para ver todo el historial.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#eeeef0] bg-[#f7f7f8] text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e]">
                  <th className="py-3 px-4 font-medium">Folio</th>
                  <th className="py-3 px-4 font-medium">Fecha y hora</th>
                  <th className="py-3 px-4 font-medium">Cliente</th>
                  <th className="py-3 px-4 font-medium">Resumen</th>
                  <th className="py-3 px-4 font-medium">Pago</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium">Estado</th>
                  <th className="py-3 px-4 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eeeef0] text-sm">
                {filteredOrders.map((order) => {
                  const badge = getStatusBadge(order.status);
                  const paymentMeta = order.paymentStatus
                    ? PAYMENT_STATUS_META[order.paymentStatus]
                    : null;
                  const firstItem = order.items?.[0];
                  const firstLabel = !firstItem
                    ? '—'
                    : firstItem.type === 'individual'
                    ? `[${firstItem.aromaCodigo}] ${firstItem.aromaNombre}`
                    : firstItem.type === 'promo'
                    ? `Paquete ${firstItem.required}×${firstItem.payFor} (${firstItem.volume})`
                    : `${firstItem.productName}`;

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
                        {formatDateFull(order.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm font-medium text-[#131316]">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-[#5e5f6e] font-mono">
                          {order.customerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <div className="text-xs text-[#131316] truncate">{firstLabel}</div>
                        {(order.items?.length || 0) > 1 && (
                          <div className="text-[11px] text-[#5e5f6e]">
                            +{order.items.length - 1}{' '}
                            {order.items.length - 1 === 1 ? 'artículo más' : 'artículos más'}
                          </div>
                        )}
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
                          className={`inline-block px-2.5 py-0.5 text-[11px] font-medium border rounded-[6px] ${badge.style}`}
                        >
                          {badge.label}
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
                          <span>Detalle</span>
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

      {/* Order Detail Drawer */}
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
                  {formatDateFull(selectedOrder.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Cerrar detalle"
                className="w-9 h-9 rounded-[8px] bg-[#f7f7f8] border border-[#d9d9de] flex items-center justify-center text-[#131316] hover:bg-[#eeeef0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Customer & Shipping Info */}
              <div className="bg-[#f7f7f8] border border-[#d9d9de] rounded-[12px] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium">
                    Información del cliente y envío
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
                  <span className="text-[#5e5f6e]">Cliente</span>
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
                      <span className="text-[#5e5f6e] shrink-0">Entrega</span>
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

              {selectedOrder.stripeSessionId && (
                <div className="bg-white border border-[#d9d9de] rounded-[12px] p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium mb-1">
                      <CreditCard className="w-3.5 h-3.5 text-[#6c47ff]" />
                      <span>Pago en línea (Stripe)</span>
                    </div>
                    <span
                      className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded-[6px] ${
                        PAYMENT_STATUS_META[editPaymentStatus].style
                      }`}
                    >
                      {PAYMENT_STATUS_META[editPaymentStatus].label}
                    </span>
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

              {/* Items Detail */}
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5e5f6e] font-medium mb-3">
                  Productos del pedido ({selectedOrder.items.length})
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

              {/* Totals */}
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

              {/* Status & Notes Update */}
              <div className="space-y-3 pt-2 border-t border-[#eeeef0]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#131316] mb-1.5">
                      Estado del pedido
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                      className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                    >
                      {STATUS_EDIT_OPTIONS.map((opt) => (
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
                        className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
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

                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1.5">
                    Notas administrativas / Número de guía
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Número de guía, comprobante de pago o seguimiento interno..."
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#eeeef0] bg-[#f7f7f8] space-y-2.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex-1 py-2.5 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {saving ? 'Guardando...' : 'Actualizar estado'}
                </button>
                <a
                  href={buildCustomerFollowUpUrl({
                    ...selectedOrder,
                    status: editStatus,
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
                      onClick={handleDelete}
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
