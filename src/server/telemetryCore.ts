import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import type {
  AdminTelemetryPayload,
  CatalogSnapshotHealth,
  ServerCacheDiagnostics,
  SiteTelemetryDay,
  TelemetryLiveEvent,
} from '../types.ts';
import { getServiceAccountAccessToken } from './firestoreAdminSync.ts';
import {
  checkRateLimit,
  getRateLimitStats,
  setRateLimitBlockListener,
} from './rateLimit.ts';
import { verifyFirebaseAdminToken } from './telegramCore.ts';

export interface TelemetryApiResult {
  status: number;
  body: Record<string, unknown>;
}

export const TELEMETRY_COUNTER_KEYS = [
  'visits',
  'uniqueVisitors',
  'pageViewsInicio',
  'pageViewsPerfumes',
  'pageViewsBodyCare',
  'pageViewsReviews',
  'pageViewsCollab',
  'pageViewsAdmin',
  'aromaSearches',
  'aromaCacheHits',
  'apiCatalogMediaCalls',
  'apiCatalogAromasCalls',
  'apiCollabLoginCalls',
  'apiCheckoutCalls',
  'ordersCreated',
  'reviewsSubmitted',
  'rateLimitBlocks',
  'estFirestoreReads',
  'estFirestoreWrites',
  'readsFromMedia',
  'readsFromAromas',
  'readsFromAdmin',
  'readsFromCollab',
  'readsFromOrdersAndCoupons',
  'readsSavedByCache',
] as const;

export type TelemetryCounterKey = (typeof TELEMETRY_COUNTER_KEYS)[number];
export type TelemetryDeltaMap = Partial<Record<TelemetryCounterKey, number>>;

// Per-flush upper bounds matching firestore.rules
const MAX_COMMIT_DELTAS: Record<TelemetryCounterKey, number> = {
  visits: 25,
  uniqueVisitors: 25,
  pageViewsInicio: 100,
  pageViewsPerfumes: 100,
  pageViewsBodyCare: 100,
  pageViewsReviews: 100,
  pageViewsCollab: 50,
  pageViewsAdmin: 50,
  aromaSearches: 250,
  aromaCacheHits: 250,
  apiCatalogMediaCalls: 100,
  apiCatalogAromasCalls: 250,
  apiCollabLoginCalls: 50,
  apiCheckoutCalls: 50,
  ordersCreated: 25,
  reviewsSubmitted: 25,
  rateLimitBlocks: 250,
  estFirestoreReads: 15000,
  estFirestoreWrites: 500,
  readsFromMedia: 2500,
  readsFromAromas: 10000,
  readsFromAdmin: 5000,
  readsFromCollab: 1000,
  readsFromOrdersAndCoupons: 1000,
  readsSavedByCache: 50000,
};

// Strict subset of counters that public client beacons are allowed to increment
const CLIENT_ALLOWED_MAX_DELTAS: Partial<Record<TelemetryCounterKey, number>> = {
  visits: 3,
  uniqueVisitors: 2,
  pageViewsInicio: 20,
  pageViewsPerfumes: 20,
  pageViewsBodyCare: 20,
  pageViewsReviews: 20,
  pageViewsCollab: 15,
  pageViewsAdmin: 15,
  aromaSearches: 80,
  aromaCacheHits: 80,
  ordersCreated: 5,
  reviewsSubmitted: 5,
  estFirestoreReads: 3000,
  estFirestoreWrites: 120,
  readsFromMedia: 500,
  readsFromAdmin: 2500,
  readsFromOrdersAndCoupons: 200,
  readsSavedByCache: 15000,
};

const DAILY_READ_QUOTA = 50000;
const DAILY_WRITE_QUOTA = 40000;
const MAX_LIVE_EVENTS = 35;

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
}

interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

const pendingServerDeltas: Partial<Record<TelemetryCounterKey, number>> = {};
const liveEvents: TelemetryLiveEvent[] = [];
let liveEventSeq = 0;
let lastServerFlushMs = 0;
let flushInflight: Promise<boolean> | null = null;

function intField(v?: FirestoreRestValue): number {
  if (!v) return 0;
  if (typeof v.integerValue === 'string') return Math.max(0, Math.round(Number(v.integerValue) || 0));
  if (typeof v.doubleValue === 'number') return Math.max(0, Math.round(v.doubleValue));
  return 0;
}

function getPacificParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const pick = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value || '0') || 0;
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: pick('hour'),
    minute: pick('minute'),
    second: pick('second'),
  };
}

export function getPacificDateKey(date: Date = new Date()): string {
  const p = getPacificParts(date);
  const yyyy = String(p.year).padStart(4, '0');
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getRecentPacificDateKeys(days: number): string[] {
  const clamped = Math.max(1, Math.min(30, Math.round(days) || 14));
  const seen = new Set<string>();
  const out: string[] = [];
  const now = Date.now();
  // Step backward 24h at a time (handles DST safely via deduplication)
  for (let i = 0; i < clamped + 2 && out.length < clamped; i++) {
    const key = getPacificDateKey(new Date(now - i * 24 * 60 * 60 * 1000));
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

export function getPacificResetInfo(): {
  todayDateKey: string;
  quotaResetAtIso: string;
  quotaResetInSeconds: number;
} {
  const now = new Date();
  const p = getPacificParts(now);
  const elapsedSec = p.hour * 3600 + p.minute * 60 + p.second;
  const remainingSec = Math.max(60, 86400 - elapsedSec);
  const resetDate = new Date(now.getTime() + remainingSec * 1000);
  return {
    todayDateKey: getPacificDateKey(now),
    quotaResetAtIso: resetDate.toISOString(),
    quotaResetInSeconds: remainingSec,
  };
}

export function createEmptyTelemetryDay(dateKey: string): SiteTelemetryDay {
  return {
    dateKey,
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
    updatedAt: null,
  };
}

function hasAnyPositiveDelta(deltas: TelemetryDeltaMap): boolean {
  for (const key of TELEMETRY_COUNTER_KEYS) {
    if ((deltas[key] || 0) > 0) return true;
  }
  return false;
}

function addIntoMap(target: TelemetryDeltaMap, source: TelemetryDeltaMap): void {
  for (const key of TELEMETRY_COUNTER_KEYS) {
    const val = Math.max(0, Math.round(Number(source[key]) || 0));
    if (val > 0) {
      target[key] = (target[key] || 0) + val;
    }
  }
}

export function pushLiveEvent(event: Omit<TelemetryLiveEvent, 'id' | 'timestamp'>): void {
  liveEventSeq += 1;
  liveEvents.unshift({
    id: `evt_${Date.now().toString(36)}_${liveEventSeq}`,
    timestamp: new Date().toISOString(),
    ...event,
  });
  if (liveEvents.length > MAX_LIVE_EVENTS) {
    liveEvents.length = MAX_LIVE_EVENTS;
  }
}

/**
 * Buffers server-side process counters in memory and flushes asynchronously at most once
 * every 30s (or when a client beacon merges them) to keep Firestore write cost near zero.
 */
export function recordServerTelemetry(
  deltas: TelemetryDeltaMap,
  event?: Omit<TelemetryLiveEvent, 'id' | 'timestamp'>,
  immediateFlush = false
): void {
  addIntoMap(pendingServerDeltas, deltas);
  if (event) {
    pushLiveEvent(event);
  }
  const now = Date.now();
  const shouldFlush =
    immediateFlush ||
    (now - lastServerFlushMs >= 30_000 && hasAnyPositiveDelta(pendingServerDeltas));
  if (shouldFlush) {
    void flushPendingServerTelemetry();
  }
}

// Register rate-limit listener so blocked requests are counted automatically
setRateLimitBlockListener((scope) => {
  recordServerTelemetry(
    { rateLimitBlocks: 1 },
    {
      process: `Límite de velocidad (${scope})`,
      source: 'blocked',
      reads: 0,
      writes: 0,
      savedReads: 0,
      detail: 'Solicitud bloqueada por protección anti-abuso',
    },
    false
  );
});

function drainPendingServerDeltas(): TelemetryDeltaMap {
  const drained: TelemetryDeltaMap = {};
  for (const key of TELEMETRY_COUNTER_KEYS) {
    const v = pendingServerDeltas[key] || 0;
    if (v > 0) {
      drained[key] = v;
      delete pendingServerDeltas[key];
    }
  }
  return drained;
}

async function commitTelemetryIncrements(
  rawDeltas: TelemetryDeltaMap,
  dateKey: string = getPacificDateKey()
): Promise<boolean> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return false;

  const clamped: Record<TelemetryCounterKey, number> = {} as Record<TelemetryCounterKey, number>;
  let anyNonZero = false;
  for (const key of TELEMETRY_COUNTER_KEYS) {
    const raw = Math.max(0, Math.round(Number(rawDeltas[key]) || 0));
    const bounded = Math.min(MAX_COMMIT_DELTAS[key], raw);
    clamped[key] = bounded;
    if (bounded > 0) anyNonZero = true;
  }
  if (!anyNonZero) return true;

  // Transparently account for this single telemetry commit write
  clamped.estFirestoreWrites = Math.min(
    MAX_COMMIT_DELTAS.estFirestoreWrites,
    clamped.estFirestoreWrites + 1
  );

  const docName = `projects/${projectId}/databases/${dbId}/documents/siteTelemetry/${dateKey}`;
  const commitBody = {
    writes: [
      {
        update: {
          name: docName,
          fields: {
            dateKey: { stringValue: dateKey },
          },
        },
        updateMask: {
          fieldPaths: ['dateKey'],
        },
        updateTransforms: [
          ...TELEMETRY_COUNTER_KEYS.map((fieldPath) => ({
            fieldPath,
            increment: { integerValue: String(clamped[fieldPath]) },
          })),
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      },
    ],
  };

  const svc = await getServiceAccountAccessToken();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:commit`;
  const url = svc.token ? baseUrl : `${baseUrl}?key=${encodeURIComponent(apiKey)}`;
  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (svc.token) {
    reqHeaders.Authorization = `Bearer ${svc.token}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify(commitBody),
      signal: controller.signal,
    });
    if (resp.ok) {
      lastServerFlushMs = Date.now();
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function flushPendingServerTelemetry(): Promise<boolean> {
  if (flushInflight) return flushInflight;
  const drained = drainPendingServerDeltas();
  if (!hasAnyPositiveDelta(drained)) return true;

  flushInflight = commitTelemetryIncrements(drained)
    .then((ok) => {
      if (!ok) {
        // Put back up to safe cap so transient errors don't lose counts
        addIntoMap(pendingServerDeltas, drained);
      }
      return ok;
    })
    .finally(() => {
      flushInflight = null;
    });
  return flushInflight;
}

/**
 * Public low-overhead beacon endpoint called at most once every 45-60s per browser tab
 * (or on pagehide). Strictly rate-limited and clamped; merges any buffered server metrics
 * into the same single Firestore write unit.
 */
export async function handleTrackTelemetry(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): Promise<TelemetryApiResult> {
  const rl = checkRateLimit('telemetry_track', headers, remoteAddr, 18, 5 * 60 * 1000);
  if (!rl.allowed) {
    return {
      status: 429,
      body: { ok: false, error: 'Demasiados eventos de telemetría.' },
    };
  }

  const clientDeltas: TelemetryDeltaMap = {};
  const rawObj = body && typeof body === 'object' ? body : {};

  for (const [key, maxVal] of Object.entries(CLIENT_ALLOWED_MAX_DELTAS) as Array<
    [TelemetryCounterKey, number]
  >) {
    const rawVal = Number(rawObj[key]);
    if (Number.isFinite(rawVal) && rawVal > 0) {
      clientDeltas[key] = Math.min(maxVal, Math.round(rawVal));
    }
  }

  // Merge any pending server-side deltas into this same atomic write
  const serverDeltas = drainPendingServerDeltas();
  const combined: TelemetryDeltaMap = {};
  addIntoMap(combined, clientDeltas);
  addIntoMap(combined, serverDeltas);

  if (!hasAnyPositiveDelta(combined)) {
    return { status: 200, body: { ok: true, skipped: true } };
  }

  const ok = await commitTelemetryIncrements(combined);
  if (!ok && hasAnyPositiveDelta(serverDeltas)) {
    addIntoMap(pendingServerDeltas, serverDeltas);
  }

  return {
    status: ok ? 200 : 202,
    body: { ok },
  };
}

function extractBearerToken(
  headers: Record<string, string | string[] | undefined>
): string | null {
  const raw = headers.authorization ?? headers.Authorization;
  const val = Array.isArray(raw) ? raw[0] || '' : raw || '';
  const match = val.trim().match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function decodeTelemetryDoc(dateKey: string, doc?: FirestoreRestDoc): SiteTelemetryDay {
  const base = createEmptyTelemetryDay(dateKey);
  if (!doc?.fields) return base;
  const f = doc.fields;
  for (const key of TELEMETRY_COUNTER_KEYS) {
    base[key] = intField(f[key]);
  }
  base.updatedAt = f.updatedAt?.timestampValue || null;
  return base;
}

function decodeSnapshotHealth(doc?: FirestoreRestDoc): CatalogSnapshotHealth {
  if (!doc?.fields) {
    return {
      exists: false,
      chunkCount: 0,
      totalCount: 0,
      availableCount: 0,
      version: null,
      updatedAt: null,
    };
  }
  const f = doc.fields;
  return {
    exists: true,
    chunkCount: intField(f.chunkCount),
    totalCount: intField(f.totalCount),
    availableCount: intField(f.availableCount),
    version: f.version ? intField(f.version) : null,
    updatedAt: f.updatedAt?.timestampValue || null,
  };
}

export interface CatalogCacheDiagnosticsInput {
  aromasWarm: boolean;
  aromasCount: number;
  aromasFromSnapshot: boolean;
  aromasCachedAt: number | null;
  aromasExpiresAt: number | null;
  mediaWarm: boolean;
  mediaCachedAt: number | null;
  mediaExpiresAt: number | null;
}

/**
 * Admin-only endpoint: verifies Firebase Admin ID token, performs ONE single `batchGet`
 * for the requested daily telemetry docs + `catalogSnapshots/aromas_meta`, and returns
 * complete traffic, process, quota, and live server cache diagnostics.
 */
export async function handleAdminGetTelemetry(
  headers: Record<string, string | string[] | undefined>,
  daysParam?: string,
  catalogDiag?: CatalogCacheDiagnosticsInput
): Promise<TelemetryApiResult> {
  const authCheck = await verifyFirebaseAdminToken(headers);
  if (!authCheck.ok) {
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  // Flush any buffered server counters if older than 5s so Admin sees up-to-date numbers
  if (hasAnyPositiveDelta(pendingServerDeltas) && Date.now() - lastServerFlushMs > 5000) {
    await flushPendingServerTelemetry();
  }

  const parsedDays = Math.max(1, Math.min(30, Number.parseInt(daysParam || '14', 10) || 14));
  const dateKeys = getRecentPacificDateKeys(parsedDays);
  const resetInfo = getPacificResetInfo();
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';

  const svc = await getServiceAccountAccessToken();
  const callerBearer = extractBearerToken(headers);
  const authToken = svc.token || callerBearer;

  const dayMap = new Map<string, SiteTelemetryDay>();
  for (const key of dateKeys) {
    dayMap.set(key, createEmptyTelemetryDay(key));
  }

  let snapshotHealth: CatalogSnapshotHealth = {
    exists: false,
    chunkCount: 0,
    totalCount: 0,
    availableCount: 0,
    version: null,
    updatedAt: null,
  };
  let warning: string | undefined;

  if (projectId && authToken) {
    const docPrefix = `projects/${projectId}/databases/${dbId}/documents`;
    const snapshotDocPath = `${docPrefix}/catalogSnapshots/aromas_meta`;
    const documents = [
      ...dateKeys.map((k) => `${docPrefix}/siteTelemetry/${k}`),
      snapshotDocPath,
    ];

    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents:batchGet`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ documents }),
        signal: controller.signal,
      });

      if (resp.status === 429) {
        warning =
          'Firestore alcanzó temporalmente el límite diario de lecturas (429). Se muestran los datos locales del servidor mientras se restablece la cuota a medianoche hora del Pacífico.';
      } else if (!resp.ok) {
        warning = `No se pudieron leer todos los registros históricos de Firestore (HTTP ${resp.status}).`;
      } else {
        const rows = (await resp.json()) as Array<{
          found?: FirestoreRestDoc;
          missing?: string;
        }>;
        if (Array.isArray(rows)) {
          for (const row of rows) {
            const found = row?.found;
            if (!found?.name) continue;
            if (found.name.endsWith('/catalogSnapshots/aromas_meta')) {
              snapshotHealth = decodeSnapshotHealth(found);
            } else {
              const id = found.name.split('/').pop() || '';
              if (dayMap.has(id)) {
                dayMap.set(id, decodeTelemetryDoc(id, found));
              }
            }
          }
        }
      }
    } catch {
      warning = 'Tiempo de espera agotado al consultar telemetría en Firestore.';
    } finally {
      clearTimeout(timeout);
    }
  }

  // Merge any still-unflushed server deltas into today's row for instant visibility
  const todayRow = dayMap.get(resetInfo.todayDateKey);
  if (todayRow) {
    for (const key of TELEMETRY_COUNTER_KEYS) {
      const pending = pendingServerDeltas[key] || 0;
      if (pending > 0) {
        todayRow[key] += pending;
      }
    }
  }

  const rlStats = getRateLimitStats();
  const serverDiagnostics: ServerCacheDiagnostics = {
    aromasWarm: catalogDiag?.aromasWarm ?? false,
    aromasCount: catalogDiag?.aromasCount ?? 0,
    aromasFromSnapshot: catalogDiag?.aromasFromSnapshot ?? false,
    aromasCachedAt: catalogDiag?.aromasCachedAt ?? null,
    aromasExpiresAt: catalogDiag?.aromasExpiresAt ?? null,
    mediaWarm: catalogDiag?.mediaWarm ?? false,
    mediaCachedAt: catalogDiag?.mediaCachedAt ?? null,
    mediaExpiresAt: catalogDiag?.mediaExpiresAt ?? null,
    rateLimitActiveBuckets: rlStats.activeBuckets,
    rateLimitBlockedSinceBoot: rlStats.blockedSinceBoot,
    serverStartedAt: rlStats.serverStartedAt,
  };

  const payload: AdminTelemetryPayload = {
    projectId,
    databaseId: dbId,
    todayDateKey: resetInfo.todayDateKey,
    quotaResetAtIso: resetInfo.quotaResetAtIso,
    quotaResetInSeconds: resetInfo.quotaResetInSeconds,
    dailyReadQuota: DAILY_READ_QUOTA,
    dailyWriteQuota: DAILY_WRITE_QUOTA,
    days: dateKeys.map((k) => dayMap.get(k) || createEmptyTelemetryDay(k)),
    snapshotHealth,
    serverDiagnostics,
    liveEvents: liveEvents.slice(0, 25),
    ...(warning ? { warning } : {}),
  };

  return {
    status: 200,
    body: payload as unknown as Record<string, unknown>,
  };
}
