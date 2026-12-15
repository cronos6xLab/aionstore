import { useMemo, useState } from 'react';
import {
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { buildCustomerFollowUpUrl, formatMXN } from '../../lib/pricing';
import { deleteOrder, updateOrderStatusAndNotes } from '../../lib/storeService';
import type { Order, OrderStatus, PaymentStatus } from '../../types';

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
  pendiente_pago: { label: 'Sin pagar', style: 'text-[#66615a] bg-[#f5f2ec] border-[#e8e2d8]' },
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

export function OrdersModule({ orders, loading, onNotify }: OrdersModuleProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [editStatus, setEditStatus] = useState<OrderStatus>('pendiente');
  const [editPaymentStatus, setEditPaymentStatus] = useState<PaymentStatus>('pendiente_pago');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingStripe, setSyncingStripe] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
        o.customerAddress.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const openDetail = (order: Order) => {
    setSelectedOrder(order);
    setEditStatus(order.status);
    setEditPaymentStatus(order.paymentStatus || 'pendiente_pago');
    setEditNotes(order.adminNotes || '');
    setConfirmDelete(false);
  };

  const handleSaveOrder = async () => {
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const nextPayment = selectedOrder.paymentStatus || selectedOrder.stripeSessionId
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

  const handleDeleteOrder = async () => {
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

  return (
    <div className="space-y-6">
      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-5">
          <div className="text-xs text-[#66615a] mb-1">Ingresos activos</div>
          <div className="font-mono text-2xl font-semibold text-[#111111] tabular-nums">
            {formatMXN(metrics.revenue)}
          </div>
          <div className="text-[11px] text-[#66615a] mt-1">Sin pedidos cancelados</div>
        </div>
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-5">
          <div className="text-xs text-[#66615a] mb-1">Pedidos totales</div>
          <div className="font-mono text-2xl font-semibold text-[#111111] tabular-nums">
            {metrics.totalOrders}
          </div>
          <div className="text-[11px] text-[#b45309] mt-1 tabular-nums">
            {metrics.newCount} sin revisar
          </div>
        </div>
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-5">
          <div className="text-xs text-[#66615a] mb-1">Ticket promedio</div>
          <div className="font-mono text-2xl font-semibold text-[#111111] tabular-nums">
            {formatMXN(metrics.avgTicket)}
          </div>
          <div className="text-[11px] text-[#66615a] mt-1">Por pedido confirmado</div>
        </div>
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-5">
          <div className="text-xs text-[#66615a] mb-1">En proceso</div>
          <div className="font-mono text-2xl font-semibold text-[#111111] tabular-nums">
            {metrics.pending}
          </div>
          <div className="text-[11px] text-[#66615a] mt-1">Pendientes, confirmados o preparando</div>
        </div>
      </div>

      {/* Filters + Search */}
      <div className="bg-white border border-[#e8e2d8] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#e8e2d8] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#66615a] hover:bg-[#f5f2ec]'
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
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    statusFilter === opt.value
                      ? 'bg-[#111111] text-white'
                      : 'text-[#66615a] hover:bg-[#f5f2ec]'
                  }`}
                >
                  {opt.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[#66615a] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar folio, cliente o teléfono..."
              className="w-full pl-9 pr-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs focus:outline-none focus:border-[#111111] focus:bg-white"
            />
          </div>
        </div>

        {/* Orders Table */}
        {loading ? (
          <div className="p-10 text-center text-xs text-[#66615a] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Cargando pedidos...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-[#111111] mb-1">
              {orders.length === 0
                ? 'Aún no hay pedidos registrados'
                : 'No hay pedidos que coincidan con el filtro'}
            </p>
            <p className="text-xs text-[#66615a]">
              {orders.length === 0
                ? 'Cuando un cliente confirme un pedido en la tienda aparecerá aquí en tiempo real.'
                : 'Prueba limpiando la búsqueda o seleccionando otro estado.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e8e2d8] bg-[#faf8f4] text-[11px] uppercase tracking-wider text-[#66615a]">
                  <th className="py-3 px-4 font-medium">Folio</th>
                  <th className="py-3 px-4 font-medium">Fecha</th>
                  <th className="py-3 px-4 font-medium">Cliente</th>
                  <th className="py-3 px-4 font-medium">Pago</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium">Estado</th>
                  <th className="py-3 px-4 font-medium text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0ebe2] text-sm">
                {filteredOrders.map((order) => {
                  const statusMeta = getStatusMeta(order.status);
                  const paymentMeta = order.paymentStatus
                    ? PAYMENT_STATUS_META[order.paymentStatus]
                    : null;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => openDetail(order)}
                      className="hover:bg-[#fcfaf7] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#111111] whitespace-nowrap">
                        {order.folio}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#66615a] whitespace-nowrap tabular-nums">
                        {formatOrderDate(order.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm font-medium text-[#111111]">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-[#66615a] font-mono">
                          {order.customerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {paymentMeta ? (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${paymentMeta.style}`}
                          >
                            {paymentMeta.label}
                          </span>
                        ) : (
                          <span className="text-xs text-[#66615a]">Manual</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-medium text-[#111111] whitespace-nowrap tabular-nums">
                        {formatMXN(order.total)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-[11px] font-medium border rounded ${statusMeta.style}`}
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
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#111111] hover:text-[#97783f] cursor-pointer"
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#e8e2d8] flex items-center justify-between">
              <div>
                <div className="font-mono text-sm font-semibold text-[#111111]">
                  {selectedOrder.folio}
                </div>
                <div className="text-xs text-[#66615a]">
                  {formatOrderDate(selectedOrder.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-9 h-9 rounded-full bg-[#f5f2ec] flex items-center justify-center hover:bg-[#e8e2d8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Customer & Shipping Data */}
              <div className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] uppercase tracking-wider text-[#66615a] font-medium">
                    Datos del cliente y envío
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyAddress(selectedOrder)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#97783f] hover:text-[#111111] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copiar envío</span>
                  </button>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#66615a]">Nombre</span>
                  <span className="font-medium text-[#111111] text-right">{selectedOrder.customerName}</span>
                </div>
                {selectedOrder.customerEmail && (
                  <div className="flex justify-between gap-4">
                    <span className="text-[#66615a]">Correo</span>
                    <span className="font-mono text-[#111111] text-right truncate">
                      {selectedOrder.customerEmail}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="text-[#66615a]">Teléfono / WhatsApp</span>
                  <span className="font-mono text-[#111111]">{selectedOrder.customerPhone}</span>
                </div>

                {selectedOrder.shippingAddress ? (
                  <div className="pt-2 mt-2 border-t border-[#ece6db] space-y-1">
                    <div className="text-[11px] font-medium text-[#97783f]">
                      Dirección verificada para paquetería
                    </div>
                    <p className="text-[#111111]">
                      {selectedOrder.shippingAddress.street} #{selectedOrder.shippingAddress.exteriorNumber}
                      {selectedOrder.shippingAddress.interiorNumber
                        ? ` Int. ${selectedOrder.shippingAddress.interiorNumber}`
                        : ''}
                    </p>
                    <p className="text-[#111111]">
                      Col. {selectedOrder.shippingAddress.neighborhood} · C.P.{' '}
                      <span className="font-mono font-medium">
                        {selectedOrder.shippingAddress.postalCode}
                      </span>
                    </p>
                    <p className="text-[#111111]">
                      {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.state}
                    </p>
                    {selectedOrder.shippingAddress.references && (
                      <p className="text-[#66615a]">
                        Ref: {selectedOrder.shippingAddress.references}
                      </p>
                    )}
                  </div>
                ) : (
                  selectedOrder.customerAddress && (
                    <div className="flex justify-between gap-4">
                      <span className="text-[#66615a] shrink-0">Dirección</span>
                      <span className="text-[#111111] text-right">
                        {selectedOrder.customerAddress}
                      </span>
                    </div>
                  )
                )}

                {selectedOrder.customerNotes && (
                  <div className="pt-2 mt-2 border-t border-[#ece6db]">
                    <span className="text-[#66615a] block mb-0.5">Notas del cliente:</span>
                    <p className="text-[#111111]">{selectedOrder.customerNotes}</p>
                  </div>
                )}
              </div>

              {/* Stripe Payment Status Box */}
              {selectedOrder.stripeSessionId && (
                <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#66615a] font-medium mb-1">
                      <CreditCard className="w-3.5 h-3.5 text-[#97783f]" />
                      <span>Pago en línea (Stripe)</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${
                          PAYMENT_STATUS_META[editPaymentStatus].style
                        }`}
                      >
                        {PAYMENT_STATUS_META[editPaymentStatus].label}
                      </span>
                      <span className="font-mono text-[10px] text-[#66615a] truncate max-w-[180px]">
                        {selectedOrder.stripeSessionId}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={syncingStripe}
                    onClick={handleVerifyStripeOrder}
                    className="px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] hover:border-[#111111] rounded-lg text-xs font-medium text-[#111111] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingStripe ? 'animate-spin' : ''}`} />
                    <span>Verificar en Stripe</span>
                  </button>
                </div>
              )}

              {/* Line Items Breakdown */}
              <div>
                <div className="text-xs uppercase tracking-wider text-[#66615a] font-medium mb-3">
                  Desglose del pedido ({selectedOrder.items.length})
                </div>
                <div className="divide-y divide-[#f0ebe2] border border-[#e8e2d8] rounded-xl overflow-hidden">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={item.id || idx} className="p-4 bg-white">
                      {item.type === 'individual' && (
                        <div className="flex justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-[#66615a]">
                              {item.aromaCodigo} · {item.aromaBrand}
                            </div>
                            <div className="text-sm font-medium text-[#111111]">
                              {item.aromaNombre}
                            </div>
                            <div className="text-xs text-[#66615a] mt-0.5">
                              {item.modelName} · {item.concentrationLabel}
                              {item.withFeromonas ? ' · +Feromonas' : ''} · ×{item.quantity}
                            </div>
                          </div>
                          <div className="font-mono text-sm font-medium text-[#111111] tabular-nums shrink-0">
                            {formatMXN(item.total)}
                          </div>
                        </div>
                      )}

                      {item.type === 'promo' && (
                        <div>
                          <div className="flex justify-between gap-3 mb-2">
                            <div>
                              <div className="text-xs font-medium text-[#97783f]">
                                Paquete {item.required}×{item.payFor} ({item.volume})
                              </div>
                              <div className="text-sm font-medium text-[#111111]">
                                {item.modelName} · {item.concentrationLabel}
                              </div>
                            </div>
                            <div className="font-mono text-sm font-medium text-[#111111] tabular-nums shrink-0">
                              {formatMXN(item.total)}
                            </div>
                          </div>
                          <div className="pl-3 border-l border-[#e8e2d8] space-y-1">
                            {item.aromas.map((a) => (
                              <div
                                key={a.codigo}
                                className="flex justify-between text-xs text-[#66615a]"
                              >
                                <span>
                                  <span className="font-mono text-[#111111]">{a.codigo}</span>{' '}
                                  {a.nombre}
                                  {a.withFeromonas ? ' (+Feromonas)' : ''}
                                </span>
                                <span className="font-mono text-[#111111]">×{a.quantity}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.type === 'bodycare' && (
                        <div className="flex justify-between gap-3">
                          <div>
                            <div className="text-sm font-medium text-[#111111]">
                              {item.productName}
                            </div>
                            <div className="text-xs text-[#66615a]">
                              Aroma: [{item.aromaCodigo}] {item.aromaNombre} · ×{item.quantity}
                            </div>
                          </div>
                          <div className="font-mono text-sm font-medium text-[#111111] tabular-nums shrink-0">
                            {formatMXN(item.total)}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#66615a]">
                  <span>Subtotal</span>
                  <span className="font-mono text-[#111111] tabular-nums">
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
                <div className="flex justify-between text-[#66615a]">
                  <span>Envío</span>
                  <span className="font-mono text-[#111111] tabular-nums">
                    {selectedOrder.freeShipping ? 'GRATIS' : formatMXN(selectedOrder.shippingCost)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#e8e2d8] text-sm font-semibold text-[#111111]">
                  <span>Total</span>
                  <span className="font-mono text-lg tabular-nums">
                    {formatMXN(selectedOrder.total)}
                  </span>
                </div>
              </div>

              {/* Admin Status & Internal Notes */}
              <div className="space-y-3 pt-2 border-t border-[#e8e2d8]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#111111] mb-1.5">
                      Estado del pedido
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
                      className="w-full px-3 py-2.5 bg-white border border-[#e8e2d8] rounded-lg text-sm focus:outline-none focus:border-[#111111]"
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
                      <label className="block text-xs font-medium text-[#111111] mb-1.5">
                        Estado del pago
                      </label>
                      <select
                        value={editPaymentStatus}
                        onChange={(e) => setEditPaymentStatus(e.target.value as PaymentStatus)}
                        className="w-full px-3 py-2.5 bg-white border border-[#e8e2d8] rounded-lg text-sm focus:outline-none focus:border-[#111111]"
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
                  <label className="block text-xs font-medium text-[#111111] mb-1.5">
                    Notas internas / Número de guía (se incluye al notificar envío)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Ej. Guía Estafeta #1234567890, comentarios internos..."
                    className="w-full px-3 py-2 bg-white border border-[#e8e2d8] rounded-lg text-sm focus:outline-none focus:border-[#111111] resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#e8e2d8] bg-[#fcfaf7] space-y-2.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveOrder}
                  className="flex-1 py-2.5 px-4 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
                <a
                  href={buildCustomerFollowUpUrl({
                    ...selectedOrder,
                    status: editStatus,
                    adminNotes: editNotes,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-[#1fa855] hover:bg-[#15803d] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Notificar WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-2 text-xs text-[#66615a] hover:text-[#b91c1c] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar pedido</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3 py-2 text-xs">
                  <span className="text-[#b91c1c]">¿Confirmar eliminación permanente?</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 text-[#66615a] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDeleteOrder}
                      className="px-3 py-1 bg-[#b91c1c] text-white rounded font-medium cursor-pointer"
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
