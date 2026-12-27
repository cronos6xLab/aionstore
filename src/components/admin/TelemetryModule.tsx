import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  HardDrive,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { syncAromasCatalogSnapshot } from '../../lib/storeService';
import type {
  AdminTelemetryPayload,
  Aroma,
  SiteTelemetryDay,
} from '../../types';

interface TelemetryModuleProps {
  aromas: Aroma[];
  onNotify: (msg: string) => void;
}

type PeriodOption = 1 | 7 | 14 | 30;

function formatNum(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('es-MX');
}

function formatDateShort(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthNames = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  const mIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return `${parts[2]} ${monthNames[mIdx]}`;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs <= 0) return `${mins} min`;
  return `${hrs} h ${String(mins).padStart(2, '0')} min`;
}

function formatClockTime(iso: string | number | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'number' ? new Date(iso) : new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sumProcesses(d: SiteTelemetryDay): number {
  return (
    d.aromaSearches +
    d.apiCatalogMediaCalls +
    d.apiCatalogAromasCalls +
    d.apiCollabLoginCalls +
    d.apiCheckoutCalls +
    d.ordersCreated +
    d.reviewsSubmitted
  );
}

function sumPageViews(d: SiteTelemetryDay): number {
  return (
    d.pageViewsInicio +
    d.pageViewsPerfumes +
    d.pageViewsBodyCare +
    d.pageViewsReviews +
    d.pageViewsCollab +
    d.pageViewsAdmin
  );
}

function aggregateDays(days: SiteTelemetryDay[]): SiteTelemetryDay {
  const acc: SiteTelemetryDay = {
    dateKey: days[0]?.dateKey || '',
    visits: 0,
    uniqueVisitors: 0,
    pageViewsInicio: 0,
    pageViewsPerfumes: 0,
    pageViewsBodyCare: 0,
    pageViewsReviews: 0,
    pageViewsCollab: 0,
    pageViewsAdmin: 0,
    aromaSearches: 0,
    aromaCacheHits: 0,
    apiCatalogMediaCalls: 0,
    apiCatalogAromasCalls: 0,
    apiCollabLoginCalls: 0,
    apiCheckoutCalls: 0,
    ordersCreated: 0,
    reviewsSubmitted: 0,
    rateLimitBlocks: 0,
    estFirestoreReads: 0,
    estFirestoreWrites: 0,
    readsFromMedia: 0,
    readsFromAromas: 0,
    readsFromAdmin: 0,
    readsFromCollab: 0,
    readsFromOrdersAndCoupons: 0,
    readsSavedByCache: 0,
    updatedAt: days[0]?.updatedAt || null,
  };
  for (const d of days) {
    acc.visits += d.visits;
    acc.uniqueVisitors += d.uniqueVisitors;
    acc.pageViewsInicio += d.pageViewsInicio;
    acc.pageViewsPerfumes += d.pageViewsPerfumes;
    acc.pageViewsBodyCare += d.pageViewsBodyCare;
    acc.pageViewsReviews += d.pageViewsReviews;
    acc.pageViewsCollab += d.pageViewsCollab;
    acc.pageViewsAdmin += d.pageViewsAdmin;
    acc.aromaSearches += d.aromaSearches;
    acc.aromaCacheHits += d.aromaCacheHits;
    acc.apiCatalogMediaCalls += d.apiCatalogMediaCalls;
    acc.apiCatalogAromasCalls += d.apiCatalogAromasCalls;
    acc.apiCollabLoginCalls += d.apiCollabLoginCalls;
    acc.apiCheckoutCalls += d.apiCheckoutCalls;
    acc.ordersCreated += d.ordersCreated;
    acc.reviewsSubmitted += d.reviewsSubmitted;
    acc.rateLimitBlocks += d.rateLimitBlocks;
    acc.estFirestoreReads += d.estFirestoreReads;
    acc.estFirestoreWrites += d.estFirestoreWrites;
    acc.readsFromMedia += d.readsFromMedia;
    acc.readsFromAromas += d.readsFromAromas;
    acc.readsFromAdmin += d.readsFromAdmin;
    acc.readsFromCollab += d.readsFromCollab;
    acc.readsFromOrdersAndCoupons += d.readsFromOrdersAndCoupons;
    acc.readsSavedByCache += d.readsSavedByCache;
  }
  return acc;
}

export function TelemetryModule({ aromas, onNotify }: TelemetryModuleProps) {
  const [period, setPeriod] = useState<PeriodOption>(14);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [data, setData] = useState<AdminTelemetryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [buildingSnapshot, setBuildingSnapshot] = useState(false);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);

  // Fetch up to 30 days ONCE (missing historical days cost 0 reads in Firestore batchGet)
  // so switching between Hoy / 7d / 14d / 30d is instantaneous and costs 0 extra reads.
  const fetchTelemetry = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setError('Tu sesión de administrador expiró. Vuelve a iniciar sesión.');
        return;
      }
      const token = await currentUser.getIdToken();
      const resp = await fetch('/api/admin/telemetry?days=30', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const json = (await resp.json().catch(() => null)) as
        | (AdminTelemetryPayload & { error?: string })
        | null;

      if (!resp.ok || !json || !Array.isArray(json.days)) {
        setError(
          json?.error || `No se pudo obtener la telemetría (HTTP ${resp.status}).`
        );
        return;
      }
      setData(json);
      setLastFetchedAt(Date.now());
    } catch {
      setError('Error de conexión al consultar las métricas de tráfico y Firebase.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchTelemetry(false);
  }, [fetchTelemetry]);

  const handleRebuildSnapshot = async () => {
    if (aromas.length === 0) {
      onNotify('Aún no se cargan los aromas para generar el paquete compacto.');
      return;
    }
    setBuildingSnapshot(true);
    try {
      const ok = await syncAromasCatalogSnapshot(aromas);
      if (ok) {
        onNotify(
          `Paquete compacto actualizado con ${aromas.length.toLocaleString('es-MX')} aromas.`
        );
        await fetchTelemetry(true);
      } else {
        onNotify('No se pudo actualizar el paquete compacto. Intenta de nuevo.');
      }
    } finally {
      setBuildingSnapshot(false);
    }
  };

  const todayRow = useMemo(() => {
    if (!data || data.days.length === 0) return null;
    return (
      data.days.find((d) => d.dateKey === data.todayDateKey) || data.days[0]
    );
  }, [data]);

  // Instant in-memory period slicing (0ms, 0 Firestore reads)
  const periodDays = useMemo(() => {
    if (!data) return [];
    return data.days.slice(0, period);
  }, [data, period]);

  const activeDays = useMemo(() => {
    if (!selectedDateKey) return periodDays;
    const match = periodDays.find((d) => d.dateKey === selectedDateKey);
    return match ? [match] : periodDays;
  }, [periodDays, selectedDateKey]);

  const daysWithDataInRange = useMemo(() => {
    return periodDays.filter(
      (d) =>
        d.visits > 0 ||
        d.uniqueVisitors > 0 ||
        d.estFirestoreReads > 0 ||
        d.estFirestoreWrites > 0 ||
        sumProcesses(d) > 0 ||
        sumPageViews(d) > 0
    );
  }, [periodDays]);

  const totals = useMemo(() => {
    if (!data || activeDays.length === 0) return null;
    return aggregateDays(activeDays);
  }, [data, activeDays]);

  const chartDays = useMemo(() => {
    // Chronological order left -> right for chart
    return [...periodDays].reverse();
  }, [periodDays]);

  const maxChartReads = useMemo(() => {
    return Math.max(100, ...chartDays.map((d) => d.estFirestoreReads));
  }, [chartDays]);

  const activeRangeLabel = useMemo(() => {
    if (selectedDateKey) {
      return `Día ${selectedDateKey}`;
    }
    if (period === 1) {
      return `Hoy (${formatDateShort(periodDays[0]?.dateKey || data?.todayDateKey || '')})`;
    }
    const newest = periodDays[0]?.dateKey;
    const oldest = periodDays[periodDays.length - 1]?.dateKey;
    if (oldest && newest) {
      return `Últimos ${period} días (${formatDateShort(oldest)} – ${formatDateShort(newest)})`;
    }
    return `Últimos ${period} días`;
  }, [selectedDateKey, period, periodDays, data?.todayDateKey]);

  const activeShortBadge = selectedDateKey
    ? formatDateShort(selectedDateKey)
    : period === 1
    ? 'Hoy'
    : `${period} días`;

  const firebaseConsoleUrl = data?.projectId
    ? `https://console.firebase.google.com/project/${encodeURIComponent(
        data.projectId
      )}/firestore/databases/${encodeURIComponent(data.databaseId || '(default)')}/usage`
    : 'https://console.firebase.google.com/';

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#d9d9de] rounded-[16px] p-12 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-6 h-6 text-[#6c47ff] animate-spin" />
        <div className="text-sm font-medium text-[#131316]">
          Cargando monitoreo de tráfico y consumo de Firebase...
        </div>
        <p className="text-xs text-[#5e5f6e] max-w-md">
          Consultando contadores diarios consolidados (1 lectura por día, sin listeners continuos).
        </p>
      </div>
    );
  }

  const todayReads = todayRow?.estFirestoreReads ?? 0;
  const todayWrites = todayRow?.estFirestoreWrites ?? 0;
  const readQuota = data?.dailyReadQuota ?? 50000;
  const writeQuota = data?.dailyWriteQuota ?? 40000;
  const readPct = Math.min(100, (todayReads / readQuota) * 100);
  const writePct = Math.min(100, (todayWrites / writeQuota) * 100);

  const periodProcesses = totals ? sumProcesses(totals) : 0;
  const periodPageViews = totals ? sumPageViews(totals) : 0;
  const periodReads = totals?.estFirestoreReads ?? 0;
  const periodSaved = totals?.readsSavedByCache ?? 0;
  const cacheEfficiencyPct =
    periodReads + periodSaved > 0
      ? Math.round((periodSaved / (periodReads + periodSaved)) * 100)
      : 0;

  const surfaceBreakdown = totals
    ? [
        { label: 'Inicio (Portada)', value: totals.pageViewsInicio, color: 'bg-[#6c47ff]' },
        { label: 'Configurador de Perfumes', value: totals.pageViewsPerfumes, color: 'bg-[#131316]' },
        { label: 'Cuidado Corporal', value: totals.pageViewsBodyCare, color: 'bg-[#3b82f6]' },
        { label: 'Reseñas', value: totals.pageViewsReviews, color: 'bg-[#10b981]' },
        { label: 'Portal Colaboradores (/aioncolab)', value: totals.pageViewsCollab, color: 'bg-[#f59e0b]' },
        { label: 'Panel Administrador (/admin)', value: totals.pageViewsAdmin, color: 'bg-[#64748b]' },
      ]
    : [];
  const maxSurfaceViews = Math.max(1, ...surfaceBreakdown.map((s) => s.value));

  const readOriginBreakdown = totals
    ? [
        {
          label: 'Catálogo de aromas',
          value: totals.readsFromAromas,
          hint: data?.snapshotHealth.exists
            ? 'Paquete compacto activo (~98 lecturas por recarga cada 4h)'
            : 'Sin paquete compacto: cada recarga fría lee todos los aromas',
          color: 'bg-[#6c47ff]',
        },
        {
          label: 'Imágenes, frascos y configuración',
          value: totals.readsFromMedia,
          hint: 'Caché 5 min en servidor + caché local en navegador',
          color: 'bg-[#3b82f6]',
        },
        {
          label: 'Panel de administración',
          value: totals.readsFromAdmin,
          hint: 'Lecturas al abrir /admin (pedidos, reseñas, catálogo)',
          color: 'bg-[#131316]',
        },
        {
          label: 'Cupones, checkout y mis pedidos',
          value: totals.readsFromOrdersAndCoupons,
          hint: 'Validación exacta por ID en checkout y consultas de cupones',
          color: 'bg-[#10b981]',
        },
        {
          label: 'Portal de colaboradores (/aioncolab)',
          value: totals.readsFromCollab,
          hint: '1–2 lecturas exactas al validar código + ventas del canal',
          color: 'bg-[#f59e0b]',
        },
      ]
    : [];
  const sumOriginReads = Math.max(
    1,
    readOriginBreakdown.reduce((acc, r) => acc + r.value, 0)
  );

  const readBarTone =
    readPct >= 85
      ? 'bg-red-500'
      : readPct >= 60
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const writeBarTone =
    writePct >= 85
      ? 'bg-red-500'
      : writePct >= 60
      ? 'bg-amber-500'
      : 'bg-[#6c47ff]';

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#131316] flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-[#6c47ff]" />
            Tráfico y consumo de Firebase
          </h1>
          <p className="text-sm text-[#5e5f6e] mt-1">
            Observa cuántas personas entran, qué procesos ejecutan y cuánto consumen de tu cuota gratuita diaria (hora del Pacífico).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-[#d9d9de] rounded-[8px] p-1">
            {([1, 7, 14, 30] as PeriodOption[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setPeriod(opt);
                  setSelectedDateKey(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-[6px] transition-colors cursor-pointer ${
                  period === opt && !selectedDateKey
                    ? 'bg-[#131316] text-white'
                    : 'text-[#5e5f6e] hover:text-[#131316]'
                }`}
              >
                {opt === 1 ? 'Hoy' : `${opt} días`}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchTelemetry(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#d9d9de] rounded-[8px] text-xs font-medium text-[#131316] hover:bg-[#f7f7f8] disabled:opacity-50 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </button>

          <a
            href={firebaseConsoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white rounded-[8px] text-xs font-medium shadow-clerk-violet transition-colors"
          >
            Consola Firebase
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Error / Warning Banners */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-[12px] p-4 flex items-start gap-3 text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <div className="font-semibold">No se pudieron cargar las métricas</div>
            <div className="mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {data?.warning && (
        <div className="bg-amber-50 border border-amber-200 rounded-[12px] p-4 flex items-start gap-3 text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">{data.warning}</div>
        </div>
      )}

      {/* Today's Quota Health + Snapshot Status */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Quota Meter Card (2 cols) */}
          <div className="lg:col-span-2 bg-white border border-[#d9d9de] rounded-[16px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#6c47ff]" />
                <h2 className="text-sm font-semibold text-[#131316]">
                  Cuota diaria de hoy ({data.todayDateKey} · Hora del Pacífico)
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#5e5f6e]">
                <Clock className="w-3.5 h-3.5 text-[#6c47ff]" />
                Reinicio en {formatCountdown(data.quotaResetInSeconds)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Reads Meter */}
              <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[12px] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#131316]">Lecturas estimadas hoy</span>
                  <span className="font-mono font-semibold text-[#131316] tabular-nums">
                    {readPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2.5 bg-[#e5e5ea] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${readBarTone}`}
                    style={{ width: `${Math.max(todayReads > 0 ? 2 : 0, readPct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#5e5f6e] font-mono tabular-nums">
                  <span>{formatNum(todayReads)} usadas</span>
                  <span>Límite: {formatNum(readQuota)} / día</span>
                </div>
              </div>

              {/* Writes Meter */}
              <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[12px] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#131316]">Escrituras estimadas hoy</span>
                  <span className="font-mono font-semibold text-[#131316] tabular-nums">
                    {writePct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2.5 bg-[#e5e5ea] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${writeBarTone}`}
                    style={{ width: `${Math.max(todayWrites > 0 ? 2 : 0, writePct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#5e5f6e] font-mono tabular-nums">
                  <span>{formatNum(todayWrites)} usadas</span>
                  <span>Límite: {formatNum(writeQuota)} / día</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5e5f6e] pt-1 border-t border-[#ececf0]">
              <span>
                Este panel usa solo 1 lectura por día consultado y agrupa eventos cada 45 s para no afectar tu cuota.
              </span>
              {lastFetchedAt && (
                <span className="font-mono">
                  Actualizado: {formatClockTime(lastFetchedAt)}
                </span>
              )}
            </div>
          </div>

          {/* Compact Aroma Snapshot Health Card */}
          <div className="bg-white border border-[#d9d9de] rounded-[16px] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5e5f6e]">
                  Paquete compacto de aromas
                </span>
                {data.snapshotHealth.exists ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-[6px]">
                    <CheckCircle2 className="w-3 h-3" />
                    Activo
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-[6px]">
                    <AlertTriangle className="w-3 h-3" />
                    Sin generar
                  </span>
                )}
              </div>

              {data.snapshotHealth.exists ? (
                <div className="space-y-1 text-xs text-[#5e5f6e]">
                  <p className="text-[#131316] font-medium">
                    {formatNum(data.snapshotHealth.totalCount)} aromas en{' '}
                    {data.snapshotHealth.chunkCount} bloques compactos.
                  </p>
                  <p>
                    Reduce cada recarga de servidor de ~{formatNum(data.snapshotHealth.totalCount)} a ~98 unidades de lectura (~96% ahorro).
                  </p>
                  <p className="font-mono text-[11px] text-[#7a7b8a]">
                    Última sync: {formatDateTime(data.snapshotHealth.updatedAt)}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#5e5f6e] leading-relaxed">
                  Aún no existe el índice compacto en Firestore. Genéralo ahora para reducir en ~96% las lecturas cada vez que el servidor recargue aromas.
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={buildingSnapshot || aromas.length === 0}
              onClick={handleRebuildSnapshot}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-[#131316] hover:bg-[#2a2a32] text-white text-xs font-medium rounded-[8px] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {buildingSnapshot ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-[#5de3ff]" />
              )}
              {buildingSnapshot
                ? 'Generando paquete...'
                : data.snapshotHealth.exists
                ? 'Regenerar paquete compacto'
                : 'Generar paquete compacto ahora'}
            </button>
          </div>
        </div>
      )}

      {/* Active Filter Context Bar */}
      {data && (
        <div className="bg-white border border-[#d9d9de] rounded-[12px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#131316]">
              Filtro activo: {activeRangeLabel}
            </span>
            <span className="font-mono text-[11px] text-[#5e5f6e]">
              · {daysWithDataInRange.length} de {periodDays.length}{' '}
              {periodDays.length === 1 ? 'día' : 'días'} con actividad registrada
            </span>
          </div>
          <div className="flex items-center gap-2">
            {selectedDateKey ? (
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                className="text-xs font-medium text-[#6c47ff] hover:underline cursor-pointer"
              >
                Volver al rango ({period === 1 ? 'Hoy' : `${period} días`})
              </button>
            ) : period > 1 && daysWithDataInRange.length <= 1 ? (
              <span className="text-[11px] text-[#5e5f6e]">
                Los días anteriores al inicio del monitoreo aparecen en 0 hasta acumular historial.
              </span>
            ) : (
              <span className="text-[11px] text-[#5e5f6e]">
                Haz clic en cualquier día de la gráfica o tabla para inspeccionarlo.
              </span>
            )}
          </div>
        </div>
      )}

      {/* 4 Obsidian KPI Cards for Selected Period */}
      {totals && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9394a1]">
                Personas que entraron · {activeShortBadge}
              </span>
              <Users className="w-4 h-4 text-[#5de3ff]" />
            </div>
            <div className="text-3xl font-semibold tracking-tight mt-2 tabular-nums">
              {formatNum(totals.uniqueVisitors)}
            </div>
            <div className="text-[11px] text-[#9394a1] mt-2 flex items-center justify-between font-mono">
              <span>{formatNum(totals.visits)} sesiones</span>
              <span>{formatNum(periodPageViews)} vistas</span>
            </div>
          </div>

          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9394a1]">
                Procesos ejecutados · {activeShortBadge}
              </span>
              <Zap className="w-4 h-4 text-[#5de3ff]" />
            </div>
            <div className="text-3xl font-semibold tracking-tight mt-2 tabular-nums">
              {formatNum(periodProcesses)}
            </div>
            <div className="text-[11px] text-[#9394a1] mt-2 flex items-center justify-between font-mono">
              <span>{formatNum(totals.aromaSearches)} búsquedas</span>
              <span>{formatNum(totals.ordersCreated)} pedidos</span>
            </div>
          </div>

          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9394a1]">
                Lecturas Firebase est. · {activeShortBadge}
              </span>
              <Database className="w-4 h-4 text-[#5de3ff]" />
            </div>
            <div className="text-3xl font-semibold tracking-tight mt-2 tabular-nums">
              {formatNum(periodReads)}
            </div>
            <div className="text-[11px] text-[#9394a1] mt-2 flex items-center justify-between font-mono">
              <span>{formatNum(totals.estFirestoreWrites)} escrituras</span>
              <span>
                {activeDays.length === 1
                  ? `${((periodReads / readQuota) * 100).toFixed(1)}% cuota`
                  : `~${formatNum(periodReads / activeDays.length)}/día`}
              </span>
            </div>
          </div>

          <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white border border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9394a1]">
                Lecturas ahorradas · {activeShortBadge}
              </span>
              <Sparkles className="w-4 h-4 text-[#5de3ff]" />
            </div>
            <div className="text-3xl font-semibold tracking-tight mt-2 tabular-nums text-[#5de3ff]">
              {formatNum(periodSaved)}
            </div>
            <div className="text-[11px] text-[#9394a1] mt-2 flex items-center justify-between font-mono">
              <span>Eficiencia: {cacheEfficiencyPct}%</span>
              <span>{formatNum(totals.aromaCacheHits)} hits LRU</span>
            </div>
          </div>
        </div>
      )}

      {/* 2-Column Detailed Breakdown: Traffic/Processes vs Firebase Origins */}
      {totals && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Traffic by Section & Process Breakdown */}
          <div className="bg-white border border-[#d9d9de] rounded-[16px] p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#131316]">
                Tráfico por pantalla y procesos de usuarios
              </h2>
              <p className="text-xs text-[#5e5f6e] mt-0.5">
                Desglose exacto de secciones visitadas y acciones realizadas en el periodo seleccionado.
              </p>
            </div>

            {/* Section Views Bars */}
            <div className="space-y-3">
              {surfaceBreakdown.map((item) => {
                const pct = Math.round((item.value / maxSurfaceViews) * 100);
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#131316] font-medium">{item.label}</span>
                      <span className="font-mono text-[#5e5f6e] tabular-nums">
                        {formatNum(item.value)} vistas
                      </span>
                    </div>
                    <div className="h-2 bg-[#f0f0f4] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${item.value > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Process Counters Grid */}
            <div className="pt-4 border-t border-[#ececf0]">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#5e5f6e] mb-3">
                Detalle de procesos consumidos
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3">
                  <div className="text-[#5e5f6e] flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-[#6c47ff]" />
                    Búsquedas de aromas
                  </div>
                  <div className="text-lg font-semibold text-[#131316] mt-1 tabular-nums">
                    {formatNum(totals.aromaSearches)}
                  </div>
                  <div className="text-[11px] text-[#5e5f6e] font-mono mt-0.5">
                    {formatNum(totals.aromaCacheHits)} caché ·{' '}
                    {formatNum(Math.max(0, totals.aromaSearches - totals.aromaCacheHits))} red
                  </div>
                </div>

                <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3">
                  <div className="text-[#5e5f6e]">Llamadas API catálogo</div>
                  <div className="text-lg font-semibold text-[#131316] mt-1 tabular-nums">
                    {formatNum(totals.apiCatalogAromasCalls + totals.apiCatalogMediaCalls)}
                  </div>
                  <div className="text-[11px] text-[#5e5f6e] font-mono mt-0.5">
                    {formatNum(totals.apiCatalogAromasCalls)} aromas ·{' '}
                    {formatNum(totals.apiCatalogMediaCalls)} media
                  </div>
                </div>

                <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3">
                  <div className="text-[#5e5f6e]">Checkout y pedidos</div>
                  <div className="text-lg font-semibold text-[#131316] mt-1 tabular-nums">
                    {formatNum(totals.apiCheckoutCalls + totals.ordersCreated)}
                  </div>
                  <div className="text-[11px] text-[#5e5f6e] font-mono mt-0.5">
                    {formatNum(totals.apiCheckoutCalls)} Stripe ·{' '}
                    {formatNum(totals.ordersCreated)} pedidos
                  </div>
                </div>

                <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3">
                  <div className="text-[#5e5f6e]">Colaboradores y reseñas</div>
                  <div className="text-lg font-semibold text-[#131316] mt-1 tabular-nums">
                    {formatNum(totals.apiCollabLoginCalls + totals.reviewsSubmitted)}
                  </div>
                  <div className="text-[11px] text-[#5e5f6e] font-mono mt-0.5">
                    {formatNum(totals.apiCollabLoginCalls)} logins ·{' '}
                    {formatNum(totals.reviewsSubmitted)} reseñas
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Firebase Consumption by Origin */}
          <div className="bg-white border border-[#d9d9de] rounded-[16px] p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#131316]">
                Consumo de Firebase por origen
              </h2>
              <p className="text-xs text-[#5e5f6e] mt-0.5">
                Identifica qué parte de la aplicación está generando lecturas o escrituras en Firestore.
              </p>
            </div>

            <div className="space-y-4">
              {readOriginBreakdown.map((origin) => {
                const share =
                  totals.estFirestoreReads > 0
                    ? Math.round((origin.value / sumOriginReads) * 100)
                    : 0;
                return (
                  <div key={origin.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#131316]">{origin.label}</span>
                      <span className="font-mono text-[#131316] tabular-nums">
                        {formatNum(origin.value)}{' '}
                        <span className="text-[#7a7b8a]">({share}%)</span>
                      </span>
                    </div>
                    <div className="h-2 bg-[#f0f0f4] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${origin.color}`}
                        style={{ width: `${origin.value > 0 ? Math.max(4, share) : 0}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#5e5f6e]">{origin.hint}</div>
                  </div>
                );
              })}
            </div>

            {/* Security / Abuse Blocks Highlight */}
            <div className="pt-4 border-t border-[#ececf0] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-[10px] bg-[#f7f7f8] border border-[#e5e5ea] flex items-center justify-center shrink-0">
                  <ShieldAlert
                    className={`w-4 h-4 ${
                      totals.rateLimitBlocks > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#131316]">
                    Bloqueos por límite de velocidad (anti-abuso)
                  </div>
                  <div className="text-[11px] text-[#5e5f6e]">
                    Peticiones repetitivas frenadas antes de tocar Firestore
                  </div>
                </div>
              </div>
              <div className="text-lg font-mono font-semibold text-[#131316] tabular-nums">
                {formatNum(totals.rateLimitBlocks)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Daily Trend Chart + Detailed History Table */}
      {data && (
        <div className="bg-white border border-[#d9d9de] rounded-[16px] p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#131316]">
                Historial diario ({period === 1 ? 'Hoy' : `Últimos ${period} días`})
              </h2>
              <p className="text-xs text-[#5e5f6e] mt-0.5">
                Comparativa diaria de lecturas Firestore estimadas, visitantes únicos y procesos ejecutados.
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#5e5f6e]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#6c47ff]" />
                Lecturas Firestore
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#131316]" />
                Visitantes únicos
              </span>
            </div>
          </div>

          {/* Visual Bar Chart */}
          {chartDays.length > 1 && (
            <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[12px] p-4">
              <div className="flex items-end gap-1.5 sm:gap-2 h-40">
                {chartDays.map((day) => {
                  const readHeightPct = Math.round(
                    (day.estFirestoreReads / maxChartReads) * 100
                  );
                  const maxVis = Math.max(
                    1,
                    ...chartDays.map((x) => x.uniqueVisitors)
                  );
                  const visHeightPct = Math.round(
                    (day.uniqueVisitors / maxVis) * 100
                  );
                  const isToday = day.dateKey === data.todayDateKey;
                  const isSelected = selectedDateKey === day.dateKey;
                  return (
                    <button
                      type="button"
                      key={day.dateKey}
                      onClick={() =>
                        setSelectedDateKey((prev) =>
                          prev === day.dateKey ? null : day.dateKey
                        )
                      }
                      className={`flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 rounded-[6px] px-0.5 py-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#6c47ff]/12 ring-1 ring-[#6c47ff]/40'
                          : 'hover:bg-white'
                      }`}
                      title={`${day.dateKey} · ${formatNum(day.uniqueVisitors)} visitantes · ${formatNum(sumProcesses(day))} procesos · ${formatNum(day.estFirestoreReads)} lecturas · ${formatNum(day.readsSavedByCache)} ahorradas`}
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 h-32">
                        <div
                          className="flex-1 max-w-[14px] bg-[#6c47ff] rounded-t-[3px] transition-all"
                          style={{
                            height: `${
                              day.estFirestoreReads > 0
                                ? Math.max(5, readHeightPct)
                                : 2
                            }%`,
                            opacity: day.estFirestoreReads > 0 ? 1 : 0.2,
                          }}
                        />
                        <div
                          className="flex-1 max-w-[10px] bg-[#131316] rounded-t-[3px] transition-all"
                          style={{
                            height: `${
                              day.uniqueVisitors > 0 ? Math.max(5, visHeightPct) : 2
                            }%`,
                            opacity: day.uniqueVisitors > 0 ? 0.85 : 0.15,
                          }}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-mono truncate max-w-full ${
                          isSelected || isToday
                            ? 'text-[#6c47ff] font-semibold'
                            : 'text-[#7a7b8a]'
                        }`}
                      >
                        {chartDays.length <= 14
                          ? formatDateShort(day.dateKey)
                          : day.dateKey.slice(8)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Detailed Scrollable Table */}
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#e5e5ea] text-[11px] uppercase tracking-wider text-[#5e5f6e]">
                  <th className="py-2.5 pr-3 font-semibold">Fecha (PT)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Visitantes / Ses.</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Vistas</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Búsquedas (Caché/Red)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Procesos</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Lecturas (% cuota)</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Escrituras</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Ahorro caché</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Bloqueos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f0f4] text-xs">
                {periodDays.map((day) => {
                  const pct = (day.estFirestoreReads / readQuota) * 100;
                  const netSearches = Math.max(0, day.aromaSearches - day.aromaCacheHits);
                  const isToday = day.dateKey === data.todayDateKey;
                  const isSelected = selectedDateKey === day.dateKey;
                  return (
                    <tr
                      key={day.dateKey}
                      onClick={() =>
                        setSelectedDateKey((prev) =>
                          prev === day.dateKey ? null : day.dateKey
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#6c47ff]/10'
                          : isToday
                          ? 'bg-[#6c47ff]/[0.04] hover:bg-[#6c47ff]/[0.08]'
                          : 'hover:bg-[#f7f7f8]'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono text-[#131316] whitespace-nowrap">
                        {day.dateKey}
                        {isToday && (
                          <span className="ml-2 text-[10px] font-sans font-semibold text-[#6c47ff] bg-[#6c47ff]/10 px-1.5 py-0.5 rounded-[4px]">
                            Hoy
                          </span>
                        )}
                        {isSelected && (
                          <span className="ml-1.5 text-[10px] font-sans font-semibold text-[#131316] bg-[#e5e5ea] px-1.5 py-0.5 rounded-[4px]">
                            Filtrado
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#131316]">
                        {formatNum(day.uniqueVisitors)}{' '}
                        <span className="text-[#7a7b8a]">/ {formatNum(day.visits)}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5e5f6e]">
                        {formatNum(sumPageViews(day))}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5e5f6e]">
                        {formatNum(day.aromaSearches)}{' '}
                        <span className="text-[11px] text-[#7a7b8a]">
                          ({formatNum(day.aromaCacheHits)}/{formatNum(netSearches)})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#131316]">
                        {formatNum(sumProcesses(day))}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <span
                          className={`font-semibold ${
                            pct >= 80
                              ? 'text-red-600'
                              : pct >= 50
                              ? 'text-amber-700'
                              : 'text-[#131316]'
                          }`}
                        >
                          {formatNum(day.estFirestoreReads)}
                        </span>{' '}
                        <span className="text-[11px] text-[#7a7b8a]">
                          ({pct.toFixed(1)}%)
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5e5f6e]">
                        {formatNum(day.estFirestoreWrites)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        +{formatNum(day.readsSavedByCache)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#5e5f6e]">
                        {formatNum(day.rateLimitBlocks)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live Server Cache Diagnostics & Recent Process Feed */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Server Cache State */}
          <div className="bg-white border border-[#d9d9de] rounded-[16px] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#6c47ff]" />
              <h2 className="text-sm font-semibold text-[#131316]">
                Estado del caché en servidor
              </h2>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#131316]">Índice de aromas (RAM)</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      data.serverDiagnostics.aromasWarm
                        ? 'text-emerald-700'
                        : 'text-[#7a7b8a]'
                    }`}
                  >
                    {data.serverDiagnostics.aromasWarm ? 'Caliente' : 'Frío'}
                  </span>
                </div>
                <div className="text-[11px] text-[#5e5f6e]">
                  {data.serverDiagnostics.aromasWarm
                    ? `${formatNum(data.serverDiagnostics.aromasCount)} aromas · ${
                        data.serverDiagnostics.aromasFromSnapshot
                          ? 'desde paquete compacto'
                          : 'desde colección completa'
                      }`
                    : 'Se cargará bajo demanda en la próxima búsqueda'}
                </div>
                {data.serverDiagnostics.aromasCachedAt && (
                  <div className="text-[10px] font-mono text-[#7a7b8a]">
                    Cargado: {formatClockTime(data.serverDiagnostics.aromasCachedAt)}
                  </div>
                )}
              </div>

              <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#131316]">Catálogo multimedia (RAM)</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      data.serverDiagnostics.mediaWarm
                        ? 'text-emerald-700'
                        : 'text-[#7a7b8a]'
                    }`}
                  >
                    {data.serverDiagnostics.mediaWarm ? 'Caliente' : 'Frío'}
                  </span>
                </div>
                <div className="text-[11px] text-[#5e5f6e]">
                  {data.serverDiagnostics.mediaWarm
                    ? 'Sirviendo imágenes y configuración sin tocar Firestore'
                    : 'TTL de 5 min + Edge CDN'}
                </div>
                {data.serverDiagnostics.mediaCachedAt && (
                  <div className="text-[10px] font-mono text-[#7a7b8a]">
                    Cargado: {formatClockTime(data.serverDiagnostics.mediaCachedAt)}
                  </div>
                )}
              </div>

              <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[10px] p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#131316]">Escudo Rate-Limit</span>
                  <span className="font-mono text-[11px] text-[#131316]">
                    {formatNum(data.serverDiagnostics.rateLimitActiveBuckets)} IPs activas
                  </span>
                </div>
                <div className="text-[11px] text-[#5e5f6e]">
                  {formatNum(data.serverDiagnostics.rateLimitBlockedSinceBoot)} bloqueos desde inicio de instancia
                </div>
              </div>
            </div>
          </div>

          {/* Recent Server Processes Feed */}
          <div className="lg:col-span-2 bg-white border border-[#d9d9de] rounded-[16px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#131316]">
                  Últimos procesos registrados en esta instancia
                </h2>
                <p className="text-xs text-[#5e5f6e] mt-0.5">
                  Actividad reciente del servidor (sin datos personales). En Vercel serverless cada instancia mantiene su propio búfer reciente.
                </p>
              </div>
            </div>

            {data.liveEvents.length === 0 ? (
              <div className="bg-[#f7f7f8] border border-[#e5e5ea] rounded-[12px] p-6 text-center text-xs text-[#5e5f6e]">
                Sin procesos recientes en memoria en esta instancia. Los acumulados diarios de la tabla superior sí se guardan de forma persistente en Firestore.
              </div>
            ) : (
              <div className="divide-y divide-[#f0f0f4] max-h-72 overflow-y-auto pr-1">
                {data.liveEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] text-[#7a7b8a]">
                          {formatClockTime(ev.timestamp)}
                        </span>
                        <span className="font-medium text-[#131316]">
                          {ev.process}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5e5f6e] mt-0.5 truncate">
                        {ev.detail}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {ev.source === 'cache' && (
                        <span className="font-mono text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-[6px]">
                          CACHÉ · 0 lecturas
                        </span>
                      )}
                      {ev.source === 'firestore' && (
                        <span className="font-mono text-[11px] font-semibold text-[#6c47ff] bg-[#6c47ff]/10 border border-[#6c47ff]/20 px-2 py-0.5 rounded-[6px]">
                          FIRESTORE · +{formatNum(ev.reads)}
                        </span>
                      )}
                      {ev.source === 'blocked' && (
                        <span className="font-mono text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-[6px]">
                          BLOQUEADO
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
