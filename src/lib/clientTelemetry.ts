/**
 * Ultra-lightweight, zero-PII client telemetry batcher.
 * - Accumulates visits, surface views, aroma search cache hits, and client Firestore ops in RAM.
 * - Sends at most 1 compact beacon every 45s (and once on tab hide / pagehide).
 * - Uses Pacific Time (America/Los_Angeles) to match Firebase's daily quota window.
 */

export type ClientTelemetryDelta = {
  visits?: number;
  uniqueVisitors?: number;
  pageViewsInicio?: number;
  pageViewsPerfumes?: number;
  pageViewsBodyCare?: number;
  pageViewsReviews?: number;
  pageViewsCollab?: number;
  pageViewsAdmin?: number;
  aromaSearches?: number;
  aromaCacheHits?: number;
  ordersCreated?: number;
  reviewsSubmitted?: number;
  estFirestoreReads?: number;
  estFirestoreWrites?: number;
  readsFromMedia?: number;
  readsFromAdmin?: number;
  readsFromOrdersAndCoupons?: number;
  readsSavedByCache?: number;
};

type DeltaKey = keyof ClientTelemetryDelta;

const SESSION_VISIT_KEY = 'aion_session_visited_v1';
const UNIQUE_DAY_KEY = 'aion_unique_visit_day_v1';
const INITIAL_FLUSH_DELAY_MS = 6000;
const BATCH_FLUSH_INTERVAL_MS = 45000;

const pending: Partial<Record<DeltaKey, number>> = {};
let flushTimer: number | null = null;
let hasFlushedOnce = false;
let listenersBound = false;

function getClientPacificDateKey(): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = fmt.formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function hasPendingData(): boolean {
  for (const val of Object.values(pending)) {
    if (typeof val === 'number' && val > 0) return true;
  }
  return false;
}

function bindLifecycleListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushTelemetryNow(true);
    }
  };
  const onPageHide = () => {
    flushTelemetryNow(true);
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);
}

function scheduleFlush(): void {
  if (typeof window === 'undefined') return;
  bindLifecycleListeners();
  if (flushTimer !== null) return;
  const delay = hasFlushedOnce ? BATCH_FLUSH_INTERVAL_MS : INITIAL_FLUSH_DELAY_MS;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    flushTelemetryNow(false);
  }, delay);
}

export function trackClientOperation(delta: ClientTelemetryDelta): void {
  if (typeof window === 'undefined') return;
  let added = false;
  for (const [k, rawVal] of Object.entries(delta) as Array<[DeltaKey, number | undefined]>) {
    const val = Math.max(0, Math.round(Number(rawVal) || 0));
    if (val > 0) {
      pending[k] = (pending[k] || 0) + val;
      added = true;
    }
  }
  if (added) {
    scheduleFlush();
  }
}

export function trackSurfaceVisit(surface: 'storefront' | 'collab' | 'admin'): void {
  if (typeof window === 'undefined') return;
  const delta: ClientTelemetryDelta = {};

  if (surface === 'collab') delta.pageViewsCollab = 1;
  if (surface === 'admin') delta.pageViewsAdmin = 1;

  try {
    const sessionKey = `${SESSION_VISIT_KEY}:${surface}`;
    if (!sessionStorage.getItem(sessionKey)) {
      sessionStorage.setItem(sessionKey, '1');
      delta.visits = 1;
    }
  } catch {
    delta.visits = 1;
  }

  try {
    const todayKey = getClientPacificDateKey();
    const lastUniqueDay = localStorage.getItem(UNIQUE_DAY_KEY);
    if (lastUniqueDay !== todayKey) {
      localStorage.setItem(UNIQUE_DAY_KEY, todayKey);
      delta.uniqueVisitors = 1;
    }
  } catch {
    // Ignore restricted storage environments
  }

  trackClientOperation(delta);
}

export function trackStorefrontTabView(tab: 'inicio' | 'perfumes' | 'cuerpo' | 'resenas'): void {
  if (tab === 'inicio') trackClientOperation({ pageViewsInicio: 1 });
  else if (tab === 'perfumes') trackClientOperation({ pageViewsPerfumes: 1 });
  else if (tab === 'cuerpo') trackClientOperation({ pageViewsBodyCare: 1 });
  else if (tab === 'resenas') trackClientOperation({ pageViewsReviews: 1 });
}

export function trackAromaSearchEvent(opts: {
  fromBrowserCache: boolean;
  savedReads?: number;
}): void {
  if (opts.fromBrowserCache) {
    trackClientOperation({
      aromaSearches: 1,
      aromaCacheHits: 1,
      readsSavedByCache: Math.max(25, Math.round(opts.savedReads || 98)),
    });
  } else {
    trackClientOperation({
      aromaSearches: 1,
    });
  }
}

export function flushTelemetryNow(useBeacon = false): void {
  if (typeof window === 'undefined') return;
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!hasPendingData()) return;

  const payload: ClientTelemetryDelta = {};
  for (const key of Object.keys(pending) as DeltaKey[]) {
    const val = pending[key] || 0;
    if (val > 0) {
      payload[key] = val;
      delete pending[key];
    }
  }
  hasFlushedOnce = true;

  const serialized = JSON.stringify(payload);
  try {
    if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([serialized], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/telemetry/track', blob);
      if (sent) return;
    }
  } catch {
    // Fallback to fetch keepalive
  }

  void fetch('/api/telemetry/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: serialized,
    keepalive: true,
  }).catch(() => {
    // Telemetry is best-effort and must never interrupt the user
  });
}
