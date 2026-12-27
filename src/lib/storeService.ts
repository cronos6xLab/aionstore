import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_AROMAS,
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_PROMO_CODES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  CartItem,
  Collaborator,
  CollaboratorSale,
  CustomerCheckoutInput,
  CustomerPortalOrder,
  CustomerPortalOrderItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PromoCode,
  Review,
  ReviewInput,
  ReviewStatus,
  StoreConfig,
} from '../types';
import firebaseConfig from '../../firebase-applet-config.json';
import { trackClientOperation } from './clientTelemetry';
import { clearAromaSearchCache } from './aromaSearchCache';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { generateOrderFolio, sanitizeDocId } from './pricing';

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

function decodeRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('timestampValue' in val && typeof val.timestampValue === 'string') {
    const d = new Date(val.timestampValue);
    return Number.isNaN(d.getTime()) ? val.timestampValue : d;
  }
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v) => decodeRestValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeRestValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeRestDoc(docObj: FirestoreRestDoc): { id: string; data: Record<string, unknown> } {
  const id = docObj.name ? docObj.name.split('/').pop() || '' : '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docObj.fields || {})) {
    data[k] = decodeRestValue(v);
  }
  return { id, data };
}

async function fetchFirestoreDocRest(
  relativePath: string,
  timeoutMs = 10000
): Promise<
  | { status: 'ok'; data: Record<string, unknown> }
  | { status: 'not_found' }
  | { status: 'error' }
> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return { status: 'error' };

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${relativePath}?key=${encodeURIComponent(
    apiKey
  )}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (resp.status === 404) return { status: 'not_found' };
    if (!resp.ok) return { status: 'error' };
    const json = (await resp.json()) as FirestoreRestDoc;
    if (!json || !json.fields) return { status: 'not_found' };
    return { status: 'ok', data: decodeRestDoc(json).data };
  } catch {
    return { status: 'error' };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFirestoreCollectionRest(
  collectionId: string,
  timeoutMs = 15000
): Promise<
  | { status: 'ok'; docs: Array<{ id: string; data: () => Record<string, unknown> }> }
  | { status: 'error' }
> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return { status: 'error' };

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery?key=${encodeURIComponent(
    apiKey
  )}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
        },
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return { status: 'error' };
    const rows = (await resp.json()) as Array<{ document?: FirestoreRestDoc }>;
    if (!Array.isArray(rows)) return { status: 'error' };
    const docs = rows
      .map((row) => row?.document)
      .filter((d): d is FirestoreRestDoc => Boolean(d && d.fields))
      .map((d) => {
        const decoded = decodeRestDoc(d);
        return { id: decoded.id, data: () => decoded.data };
      });
    return { status: 'ok', docs };
  } catch {
    return { status: 'error' };
  } finally {
    window.clearTimeout(timer);
  }
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'cronos6xlab@gmail.com';

export async function checkIsAdminUser(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function mergeStoreConfig(data: Partial<StoreConfig>): StoreConfig {
  return {
    ...DEFAULT_STORE_CONFIG,
    ...data,
    concPrices: {
      '30ml': {
        ...DEFAULT_STORE_CONFIG.concPrices['30ml'],
        ...(data.concPrices?.['30ml'] ?? {}),
      },
      '100ml': {
        ...DEFAULT_STORE_CONFIG.concPrices['100ml'],
        ...(data.concPrices?.['100ml'] ?? {}),
      },
    },
    packages: {
      '30ml': {
        ...DEFAULT_STORE_CONFIG.packages['30ml'],
        ...(data.packages?.['30ml'] ?? {}),
      },
      '100ml': {
        ...DEFAULT_STORE_CONFIG.packages['100ml'],
        ...(data.packages?.['100ml'] ?? {}),
      },
    },
  };
}

// ============================================================================
// CDN + BROWSER CATALOG CACHING (PROTECTS FIRESTORE READ QUOTA)
// ============================================================================
const AROMAS_CACHE_KEY = 'aion_catalog_aromas_v1';
const MEDIA_CACHE_KEY = 'aion_catalog_media_v2';
const ADMIN_MEDIA_DIRTY_KEY = 'aion_admin_media_dirty_until_v1';
const AROMAS_CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MEDIA_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface StorefrontMediaBundle {
  config: StoreConfig;
  configExists: boolean;
  bottles: BottleModel[];
  bottlesFromDb: boolean;
  bodyCare: BodyCareProduct[];
  bodyCareFromDb: boolean;
  reviews: Review[];
  aromasAvailableCount?: number | null;
  cachedAt: number;
}

let aromasMemoryCache: { items: Aroma[]; fromDb: boolean; savedAt: number } | null = null;
let aromasInflight: Promise<{ items: Aroma[]; fromDb: boolean } | null> | null = null;
const aromasListeners = new Set<(aromas: Aroma[], fromDb: boolean) => void>();

function readStoredAromasCache(): { items: Aroma[]; fromDb: boolean; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(AROMAS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { items?: Aroma[]; fromDb?: boolean; savedAt?: number };
    if (
      !parsed ||
      !Array.isArray(parsed.items) ||
      parsed.items.length === 0 ||
      typeof parsed.savedAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > AROMAS_CACHE_TTL_MS) return null;
    return {
      items: parsed.items,
      fromDb: Boolean(parsed.fromDb),
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

function writeStoredAromasCache(items: Aroma[], fromDb: boolean): void {
  const entry = { items, fromDb, savedAt: Date.now() };
  aromasMemoryCache = entry;
  try {
    localStorage.setItem(AROMAS_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore private-browsing or quota storage errors
  }
}

function broadcastAromas(items: Aroma[], fromDb: boolean): void {
  aromasListeners.forEach((listener) => {
    try {
      listener(items, fromDb);
    } catch {
      // Ignore individual listener errors
    }
  });
}

function readStoredMediaCache(allowStale = false): {
  bundle: StorefrontMediaBundle;
  isFresh: boolean;
} | null {
  try {
    const raw = localStorage.getItem(MEDIA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StorefrontMediaBundle;
    if (
      !parsed ||
      typeof parsed.cachedAt !== 'number' ||
      !parsed.config ||
      !parsed.configExists ||
      !parsed.bottlesFromDb ||
      !parsed.bodyCareFromDb
    ) {
      return null;
    }
    const isFresh = Date.now() - parsed.cachedAt <= MEDIA_CACHE_TTL_MS;
    if (!isFresh && !allowStale) return null;
    return { bundle: parsed, isFresh };
  } catch {
    return null;
  }
}

function writeStoredMediaCache(bundle: StorefrontMediaBundle): void {
  // Never persist unverified default stock images over real Admin photos
  if (!bundle.configExists || !bundle.bottlesFromDb || !bundle.bodyCareFromDb) {
    return;
  }
  try {
    localStorage.setItem(MEDIA_CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors (e.g., iOS private mode)
  }
}

function patchStoredMediaCache(
  updater: (prev: StorefrontMediaBundle) => StorefrontMediaBundle
): void {
  const existing = readStoredMediaCache(true)?.bundle;
  if (!existing) return;
  try {
    const next = { ...updater(existing), cachedAt: Date.now() };
    localStorage.setItem(MEDIA_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

function markAdminMediaDirty(): void {
  try {
    localStorage.setItem(ADMIN_MEDIA_DIRTY_KEY, String(Date.now() + 6 * 60 * 1000));
  } catch {
    // Ignore storage errors
  }
}

function isAdminMediaDirty(): boolean {
  try {
    const raw = localStorage.getItem(ADMIN_MEDIA_DIRTY_KEY);
    if (!raw) return false;
    const until = Number(raw);
    if (!Number.isFinite(until) || Date.now() > until) {
      localStorage.removeItem(ADMIN_MEDIA_DIRTY_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function notifyServerCatalogInvalidated(scope: 'all' | 'aromas' | 'media'): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    await fetch('/api/catalog/invalidate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ scope }),
    });
  } catch {
    // Best-effort server cache clear
  }
}

async function fetchAromasFromCdnOrFirestore(): Promise<{
  items: Aroma[];
  fromDb: boolean;
  fromSnapshot?: boolean;
} | null> {
  // 1. Primary path: Vercel Edge CDN / server-cached endpoint (reads compact snapshots: ~98 read units instead of 2,761!)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14000);
    try {
      const resp = await fetch('/api/catalog/aromas?mode=full', {
        method: 'GET',
        signal: controller.signal,
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          items?: Aroma[];
          fromDb?: boolean;
          fromSnapshot?: boolean;
        };
        if (json && Array.isArray(json.items) && json.items.length > 0) {
          return {
            items: json.items,
            fromDb: Boolean(json.fromDb),
            fromSnapshot: Boolean(json.fromSnapshot),
          };
        }
      }
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    // Fall through to direct Firestore REST fallback
  }

  // 2. Resilient fallback: direct Firestore REST query
  const restRes = await fetchFirestoreCollectionRest('aromas', 20000);
  if (restRes.status === 'ok') {
    if (restRes.docs.length === 0) {
      return { items: DEFAULT_AROMAS, fromDb: false, fromSnapshot: false };
    }
    const items = restRes.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Aroma, 'id'>) }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    return { items, fromDb: true, fromSnapshot: false };
  }

  return null;
}

/**
 * Packs the aromas catalog into compact Firestore snapshot chunks (<= 1,000 aromas per doc)
 * so every cold server/CDN refresh reads ~3 docs (~98 read units) instead of 2,761 separate docs.
 */
export async function syncAromasCatalogSnapshot(aromas: Aroma[]): Promise<boolean> {
  if (!auth.currentUser || aromas.length === 0) return false;
  try {
    const CHUNK_SIZE = 1000;
    const version = Date.now();
    const sorted = [...aromas].sort(
      (a, b) =>
        Number(b.available) - Number(a.available) || a.nombre.localeCompare(b.nombre, 'es')
    );
    const chunkCount = Math.ceil(sorted.length / CHUNK_SIZE);
    const availableCount = sorted.filter((a) => a.available).length;

    const batch = writeBatch(db);
    const ts = serverTimestamp();

    for (let i = 0; i < chunkCount; i += 1) {
      const slice = sorted.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE).map((a) => ({
        id: a.id,
        c: a.codigo,
        n: a.nombre,
        b: a.brand,
        f: a.familia,
        e: a.caracter_energetico || '',
        a: Boolean(a.available),
      }));
      batch.set(doc(db, 'catalogSnapshots', `aromas_${i}`), {
        kind: 'aromas_chunk',
        chunkIndex: i,
        version,
        items: slice,
        updatedAt: ts,
      });
    }

    batch.set(doc(db, 'catalogSnapshots', 'aromas_meta'), {
      kind: 'aromas_meta',
      chunkCount,
      totalCount: sorted.length,
      availableCount,
      version,
      updatedAt: ts,
    });

    await batch.commit();
    return true;
  } catch (err) {
    console.warn('Aromas compact snapshot sync skipped:', err);
    return false;
  }
}

let snapshotCheckedThisSession = false;

/**
 * Checks once per Admin session whether catalogSnapshots/aromas_meta exists;
 * if missing, automatically packs the aromas catalog into ~3 compact docs.
 */
export async function ensureAromasCompactSnapshot(aromas: Aroma[]): Promise<void> {
  if (snapshotCheckedThisSession || !auth.currentUser || aromas.length === 0) return;
  snapshotCheckedThisSession = true;
  try {
    const meta = await fetchFirestoreDocRest('catalogSnapshots/aromas_meta', 8000);
    if (meta.status === 'not_found') {
      const ok = await syncAromasCatalogSnapshot(aromas);
      if (ok) {
        void notifyServerCatalogInvalidated('all');
      }
    }
  } catch {
    // Non-blocking optimization
  }
}

async function loadAromasCached(forceNetwork = false): Promise<{
  items: Aroma[];
  fromDb: boolean;
} | null> {
  if (!forceNetwork) {
    if (aromasMemoryCache && Date.now() - aromasMemoryCache.savedAt <= AROMAS_CACHE_TTL_MS) {
      return { items: aromasMemoryCache.items, fromDb: aromasMemoryCache.fromDb };
    }
    const stored = readStoredAromasCache();
    if (stored) {
      aromasMemoryCache = stored;
      return { items: stored.items, fromDb: stored.fromDb };
    }
  }

  if (!aromasInflight) {
    aromasInflight = fetchAromasFromCdnOrFirestore().finally(() => {
      aromasInflight = null;
    });
  }

  const result = await aromasInflight;
  if (result && result.fromDb) {
    writeStoredAromasCache(result.items, result.fromDb);
  }
  return result;
}

async function fetchDirectMediaBundleFromFirestore(
  previousVerified: StorefrontMediaBundle | null
): Promise<StorefrontMediaBundle | null> {
  const [cfgRes, bottlesRes, bodyCareRes] = await Promise.all([
    fetchFirestoreDocRest('storeConfig/main', 10000),
    fetchFirestoreCollectionRest('bottles', 12000),
    fetchFirestoreCollectionRest('bodyCare', 12000),
  ]);

  if (cfgRes.status === 'error' && bottlesRes.status === 'error' && bodyCareRes.status === 'error') {
    return previousVerified;
  }

  // Never downgrade a verified Admin image to a default placeholder if one slice fails (e.g., 429)
  const configExists =
    cfgRes.status === 'ok'
      ? true
      : cfgRes.status === 'not_found'
      ? false
      : Boolean(previousVerified?.configExists);
  const config =
    cfgRes.status === 'ok'
      ? mergeStoreConfig(cfgRes.data as Partial<StoreConfig>)
      : cfgRes.status === 'not_found'
      ? DEFAULT_STORE_CONFIG
      : previousVerified?.config || DEFAULT_STORE_CONFIG;

  const bottlesFromDb =
    bottlesRes.status === 'ok'
      ? bottlesRes.docs.length > 0
      : Boolean(previousVerified?.bottlesFromDb);
  const bottles =
    bottlesRes.status === 'ok'
      ? bottlesRes.docs.length > 0
        ? bottlesRes.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BottleModel, 'id'>) }))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : DEFAULT_BOTTLES
      : previousVerified?.bottles || DEFAULT_BOTTLES;

  const bodyCareFromDb =
    bodyCareRes.status === 'ok'
      ? bodyCareRes.docs.length > 0
      : Boolean(previousVerified?.bodyCareFromDb);
  const bodyCare =
    bodyCareRes.status === 'ok'
      ? bodyCareRes.docs.length > 0
        ? bodyCareRes.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BodyCareProduct, 'id'>) }))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : DEFAULT_BODY_CARE
      : previousVerified?.bodyCare || DEFAULT_BODY_CARE;

  return {
    config,
    configExists,
    bottles,
    bottlesFromDb,
    bodyCare,
    bodyCareFromDb,
    reviews: previousVerified?.reviews || [],
    cachedAt: Date.now(),
  };
}

/**
 * Storefront-optimized loader for config, bottles, bodyCare, and approved reviews.
 * Uses localStorage stale-while-revalidate for verified Admin images + 1 CDN-cached HTTP call
 * (/api/catalog/media) so real custom images appear instantly and never regress to defaults.
 */
export function loadStorefrontMedia(
  onData: (bundle: StorefrontMediaBundle) => void
): Unsubscribe {
  let disposed = false;
  let loaded = false;

  const run = async () => {
    const adminBypass = isAdminMediaDirty();
    const stored = readStoredMediaCache(true);

    // 1. Immediately display verified Admin images from localStorage (0ms, zero old-image flash)
    if (stored) {
      loaded = true;
      if (!disposed) onData(stored.bundle);
      if (stored.isFresh && !adminBypass) {
        trackClientOperation({ readsSavedByCache: 30 });
        return;
      }
    }

    // 2. Normal visitors: refresh from Vercel Edge CDN (/api/catalog/media)
    if (!adminBypass) {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 12000);
        try {
          const resp = await fetch('/api/catalog/media', {
            method: 'GET',
            signal: controller.signal,
          });
          if (resp.ok) {
            const json = (await resp.json()) as StorefrontMediaBundle;
            if (
              json &&
              json.config &&
              Array.isArray(json.bottles) &&
              json.configExists &&
              json.bottlesFromDb &&
              json.bodyCareFromDb
            ) {
              const bundle: StorefrontMediaBundle = {
                ...json,
                config: mergeStoreConfig(json.config),
                cachedAt: Date.now(),
              };
              writeStoredMediaCache(bundle);
              loaded = true;
              if (!disposed) onData(bundle);
              return;
            }
          }
        } finally {
          window.clearTimeout(timer);
        }
      } catch {
        // Fall through to direct Firestore REST fallback
      }
    }

    // 3. Direct Firestore REST fallback (or immediate Admin refresh) — preserves verified images on partial failure
    const direct = await fetchDirectMediaBundleFromFirestore(stored?.bundle || null);
    if (disposed) return;
    if (direct) {
      const estDirectReads = Math.max(
        10,
        2 + direct.bottles.length + direct.bodyCare.length + direct.reviews.length
      );
      trackClientOperation({
        readsFromMedia: estDirectReads,
        estFirestoreReads: estDirectReads,
      });
      writeStoredMediaCache(direct);
      loaded = true;
      onData(direct);
    }
  };

  const handleOnline = () => {
    if (!disposed && !loaded) {
      void run();
    }
  };

  void run();
  window.addEventListener('online', handleOnline);

  return () => {
    disposed = true;
    window.removeEventListener('online', handleOnline);
  };
}

/**
 * Single-listener StoreConfig subscription for Admin Panel (no duplicate REST or visibilitychange refetch).
 */
export function subscribeStoreConfig(
  onData: (config: StoreConfig, existsInDb: boolean) => void
): Unsubscribe {
  const ref = doc(db, 'storeConfig', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData(mergeStoreConfig(snap.data() as Partial<StoreConfig>), true);
      } else if (!snap.metadata.fromCache) {
        onData(DEFAULT_STORE_CONFIG, false);
      }
    },
    (error) => {
      console.warn('StoreConfig listener fallback:', error.message);
      void fetchFirestoreDocRest('storeConfig/main', 10000).then((res) => {
        if (res.status === 'ok') {
          onData(mergeStoreConfig(res.data as Partial<StoreConfig>), true);
        } else {
          onData(DEFAULT_STORE_CONFIG, false);
        }
      });
    }
  );
}

/**
 * Cached one-shot + local optimistic pub/sub for the 2,761-document aromas catalog.
 * Eliminates persistent onSnapshot & visibilitychange refetches that burn Firestore read quota.
 */
export function subscribeAromas(
  onData: (aromas: Aroma[], fromDb: boolean) => void,
  options?: { forceNetwork?: boolean }
): Unsubscribe {
  let disposed = false;
  let loaded = false;
  const wrapped = (items: Aroma[], fromDb: boolean) => {
    if (!disposed) onData(items, fromDb);
  };
  aromasListeners.add(wrapped);

  const load = async (force: boolean) => {
    const res = await loadAromasCached(force);
    if (disposed) return;
    if (res) {
      loaded = true;
      onData(res.items, res.fromDb);
    } else if (!loaded) {
      onData(DEFAULT_AROMAS, false);
    }
  };

  const handleOnline = () => {
    if (!disposed && !loaded) {
      void load(false);
    }
  };

  void load(Boolean(options?.forceNetwork));
  window.addEventListener('online', handleOnline);

  return () => {
    disposed = true;
    aromasListeners.delete(wrapped);
    window.removeEventListener('online', handleOnline);
  };
}

/**
 * Single-listener Bottles subscription for Admin Panel (no duplicate REST or visibilitychange refetch).
 */
export function subscribeBottles(
  onData: (bottles: BottleModel[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'bottles'),
    (snap) => {
      if (snap.empty) {
        if (!snap.metadata.fromCache) onData(DEFAULT_BOTTLES, false);
        return;
      }
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BottleModel, 'id'>) }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list, true);
    },
    (error) => {
      console.warn('Bottles listener fallback:', error.message);
      void fetchFirestoreCollectionRest('bottles', 12000).then((res) => {
        if (res.status === 'ok' && res.docs.length > 0) {
          const list = res.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BottleModel, 'id'>) }))
            .sort((a, b) => a.sortOrder - b.sortOrder);
          onData(list, true);
        } else {
          onData(DEFAULT_BOTTLES, false);
        }
      });
    }
  );
}

/**
 * Single-listener BodyCare subscription for Admin Panel (no duplicate REST or visibilitychange refetch).
 */
export function subscribeBodyCare(
  onData: (products: BodyCareProduct[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'bodyCare'),
    (snap) => {
      if (snap.empty) {
        if (!snap.metadata.fromCache) onData(DEFAULT_BODY_CARE, false);
        return;
      }
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<BodyCareProduct, 'id'>) }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(list, true);
    },
    (error) => {
      console.warn('BodyCare listener fallback:', error.message);
      void fetchFirestoreCollectionRest('bodyCare', 12000).then((res) => {
        if (res.status === 'ok' && res.docs.length > 0) {
          const list = res.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BodyCareProduct, 'id'>) }))
            .sort((a, b) => a.sortOrder - b.sortOrder);
          onData(list, true);
        } else {
          onData(DEFAULT_BODY_CARE, false);
        }
      });
    }
  );
}

export function subscribePromoCodes(
  onData: (codes: PromoCode[], fromDb: boolean) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'promoCodes'),
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_PROMO_CODES, false);
        return;
      }
      const list: PromoCode[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<PromoCode, 'id'>) }))
        .sort((a, b) => a.code.localeCompare(b.code));
      onData(list, true);
    },
    (error) => {
      console.warn('PromoCodes listener fallback:', error.message);
      onData(DEFAULT_PROMO_CODES, false);
    }
  );
}

/**
 * Exact-ID single-document lookup for storefront coupon validation.
 * Avoids listing the promoCodes collection (locked to Admin only).
 */
export async function lookupPromoCode(
  rawCode: string,
  catalogSeeded = true
): Promise<PromoCode | null> {
  const cleanCode = rawCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 30);
  if (cleanCode.length < 2) return null;

  const docId = sanitizeDocId(cleanCode);
  try {
    const snap = await getDoc(doc(db, 'promoCodes', docId));
    trackClientOperation({
      readsFromOrdersAndCoupons: 1,
      estFirestoreReads: 1,
    });
    if (snap.exists()) {
      const data = snap.data() as Omit<PromoCode, 'id'>;
      return { id: snap.id, ...data };
    }
  } catch (err) {
    console.warn('Promo code lookup warning:', err);
  }

  if (!catalogSeeded) {
    return (
      DEFAULT_PROMO_CODES.find((c) => c.code.toUpperCase() === cleanCode) || null
    );
  }
  return null;
}

export function subscribeOrders(
  onData: (orders: Order[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const list: Order[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

// ============================================================================
// PUBLIC CHECKOUT ORDER CREATION
// ============================================================================
export async function createCustomerOrder(params: {
  orderId?: string;
  folio?: string;
  customer: CustomerCheckoutInput;
  items: CartItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  freeShipping: boolean;
  total: number;
  paymentMethod?: PaymentMethod;
  stripeSessionId?: string;
  customerAccessCode?: string;
  collabChannelId?: string;
}): Promise<{ id: string; folio: string; customerAccessCode: string }> {
  const folio = (params.folio || generateOrderFolio()).trim().toUpperCase().slice(0, 40);
  const rawOrderId = (params.orderId || '').trim();
  const orderId =
    rawOrderId && /^[a-zA-Z0-9_-]{4,128}$/.test(rawOrderId)
      ? rawOrderId
      : sanitizeDocId(`${folio}_${Date.now().toString(36)}`);
  const path = `orders/${orderId}`;
  const cleanCustomerCode = normalizeCustomerAccessCode(params.customerAccessCode || '');
  const validCustomerCode = isValidCustomerAccessCodeFormat(cleanCustomerCode)
    ? cleanCustomerCode
    : '';
  const cleanChannelId = (params.collabChannelId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  const validChannelId =
    cleanChannelId.length >= 24 && cleanChannelId.length <= 64 ? cleanChannelId : '';

  const addr = params.customer.shippingAddress;
  const cleanShippingAddress = {
    street: addr.street.trim().slice(0, 160),
    exteriorNumber: addr.exteriorNumber.trim().slice(0, 30),
    interiorNumber: addr.interiorNumber.trim().slice(0, 30),
    neighborhood: addr.neighborhood.trim().slice(0, 120),
    postalCode: addr.postalCode.replace(/[^0-9]/g, '').slice(0, 5),
    city: addr.city.trim().slice(0, 100),
    state: addr.state.trim().slice(0, 60),
    references: addr.references.trim().slice(0, 300),
  };

  const payload = {
    folio,
    customerName: params.customer.customerName.trim().slice(0, 120),
    customerEmail: params.customer.customerEmail.trim().toLowerCase().slice(0, 160),
    customerPhone: params.customer.customerPhone.trim().slice(0, 30),
    customerAddress: params.customer.customerAddress.trim().slice(0, 500),
    shippingAddress: cleanShippingAddress,
    customerNotes: params.customer.customerNotes.trim().slice(0, 500),
    items: params.items.slice(0, 50),
    subtotal: Math.max(0, Number(params.subtotal.toFixed(2))),
    discount: Math.max(0, Number(params.discount.toFixed(2))),
    couponCode: params.couponCode.trim().toUpperCase().slice(0, 30),
    shippingCost: Math.max(0, Number(params.shippingCost.toFixed(2))),
    freeShipping: Boolean(params.freeShipping),
    total: Math.max(0, Number(params.total.toFixed(2))),
    paymentMethod: (params.paymentMethod || 'stripe') as PaymentMethod,
    paymentStatus: 'pendiente_pago' as PaymentStatus,
    stripeSessionId: (params.stripeSessionId || '').trim().slice(0, 160),
    customerAccessCode: validCustomerCode,
    trackingCarrier: '',
    trackingNumber: '',
    status: 'pendiente' as OrderStatus,
    adminNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), payload);
    const cleanPromo = payload.couponCode.replace(/[^A-Z0-9_-]/g, '');
    if (cleanPromo.length >= 2 && validChannelId) {
      const { itemCount, itemsSummary } = buildCollaboratorSaleSummary(payload.items);
      const netSale = Math.max(0, Number((payload.subtotal - payload.discount).toFixed(2)));
      try {
        await setDoc(doc(db, 'collaboratorChannels', validChannelId, 'sales', orderId), {
          folio,
          promoCode: cleanPromo,
          subtotal: payload.subtotal,
          discount: payload.discount,
          netSale,
          total: payload.total,
          itemCount,
          itemsSummary,
          paymentStatus: 'pendiente_pago' as PaymentStatus,
          orderStatus: 'pendiente' as OrderStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (collabErr) {
        console.warn('Collaborator sale projection skipped:', collabErr);
      }
    }

    if (validCustomerCode) {
      const firstName = (payload.customerName.split(/\s+/)[0] || 'Cliente').slice(0, 60);
      const destSummary = `${cleanShippingAddress.city}, ${cleanShippingAddress.state} · C.P. ${cleanShippingAddress.postalCode}`.slice(
        0,
        140
      );
      try {
        await setDoc(doc(db, 'customerPortals', validCustomerCode, 'orders', orderId), {
          folio,
          customerAccessCode: validCustomerCode,
          customerFirstName: firstName,
          destinationSummary: destSummary,
          itemsSummary: buildCustomerPortalOrderItems(payload.items),
          subtotal: payload.subtotal,
          discount: payload.discount,
          couponCode: payload.couponCode,
          shippingCost: payload.shippingCost,
          freeShipping: payload.freeShipping,
          total: payload.total,
          paymentStatus: 'pendiente_pago' as PaymentStatus,
          orderStatus: 'pendiente' as OrderStatus,
          trackingCarrier: '',
          trackingNumber: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (portalErr) {
        console.warn('Customer portal order projection skipped:', portalErr);
      }
    }

    const writesCount = 1 + (cleanChannelId ? 1 : 0) + (validCustomerCode ? 1 : 0);
    trackClientOperation({
      ordersCreated: 1,
      estFirestoreWrites: writesCount,
    });

    return { id: orderId, folio, customerAccessCode: validCustomerCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// ADMIN MUTATIONS
// ============================================================================
export async function seedDefaultCatalogToFirestore(): Promise<void> {
  try {
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    batch.set(doc(db, 'storeConfig', 'main'), {
      whatsappNumber: DEFAULT_STORE_CONFIG.whatsappNumber,
      heroTitle: DEFAULT_STORE_CONFIG.heroTitle,
      heroSubtitle: DEFAULT_STORE_CONFIG.heroSubtitle,
      heroImage: DEFAULT_STORE_CONFIG.heroImage,
      ratingText: DEFAULT_STORE_CONFIG.ratingText,
      freeShippingThreshold: DEFAULT_STORE_CONFIG.freeShippingThreshold,
      shippingCost: DEFAULT_STORE_CONFIG.shippingCost,
      feromonasRate: DEFAULT_STORE_CONFIG.feromonasRate,
      announcements: DEFAULT_STORE_CONFIG.announcements,
      concPrices: DEFAULT_STORE_CONFIG.concPrices,
      packages: DEFAULT_STORE_CONFIG.packages,
      legalNotice: DEFAULT_STORE_CONFIG.legalNotice,
      availabilityNotice: DEFAULT_STORE_CONFIG.availabilityNotice,
      updatedAt: ts,
    });

    DEFAULT_AROMAS.forEach((a) => {
      batch.set(doc(db, 'aromas', sanitizeDocId(a.id)), {
        codigo: a.codigo,
        nombre: a.nombre,
        brand: a.brand,
        familia: a.familia,
        caracter_energetico: a.caracter_energetico,
        available: a.available,
        updatedAt: ts,
      });
    });

    DEFAULT_BOTTLES.forEach((b) => {
      batch.set(doc(db, 'bottles', sanitizeDocId(b.id)), {
        size: b.size,
        name: b.name,
        extra: b.extra,
        image: b.image,
        active: b.active,
        sortOrder: b.sortOrder,
        updatedAt: ts,
      });
    });

    DEFAULT_BODY_CARE.forEach((p) => {
      batch.set(doc(db, 'bodyCare', sanitizeDocId(p.id)), {
        name: p.name,
        description: p.description,
        price: p.price,
        image: p.image,
        active: p.active,
        sortOrder: p.sortOrder,
        updatedAt: ts,
      });
    });

    DEFAULT_PROMO_CODES.forEach((c) => {
      batch.set(doc(db, 'promoCodes', sanitizeDocId(c.code)), {
        code: c.code,
        discount: c.discount,
        type: c.type,
        description: c.description,
        active: c.active,
        updatedAt: ts,
      });
    });

    await batch.commit();
    markAdminMediaDirty();
    const seededAromas = DEFAULT_AROMAS.map((a) => ({
      ...a,
      id: sanitizeDocId(a.id),
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    writeStoredAromasCache(seededAromas, true);
    clearAromaSearchCache();
    broadcastAromas(seededAromas, true);
    void syncAromasCatalogSnapshot(seededAromas);
    void notifyServerCatalogInvalidated('all');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeConfig/main');
  }
}

export async function saveStoreConfig(config: StoreConfig): Promise<void> {
  const cleanPhone = config.whatsappNumber.replace(/[^0-9]/g, '').slice(0, 20);
  if (cleanPhone.length < 8) {
    throw new Error('El número de WhatsApp debe tener al menos 8 dígitos.');
  }
  const normalizedConfig: StoreConfig = {
    whatsappNumber: cleanPhone,
    heroTitle: config.heroTitle.trim().slice(0, 100) || 'Perfume Concentrado',
    heroSubtitle: config.heroSubtitle.trim().slice(0, 120) || 'Alta Concentración',
    heroImage: config.heroImage.trim().slice(0, 200000),
    ratingText: config.ratingText.trim().slice(0, 60),
    freeShippingThreshold: Math.max(0, Number(config.freeShippingThreshold) || 0),
    shippingCost: Math.max(0, Number(config.shippingCost) || 0),
    feromonasRate: Math.max(0, Math.min(1, Number(config.feromonasRate) || 0)),
    announcements: config.announcements
      .map((a) => a.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 10),
    concPrices: config.concPrices,
    packages: config.packages,
    legalNotice: config.legalNotice.trim().slice(0, 1200),
    availabilityNotice: config.availabilityNotice.trim().slice(0, 800),
  };
  try {
    await setDoc(doc(db, 'storeConfig', 'main'), {
      ...normalizedConfig,
      updatedAt: serverTimestamp(),
    });
    patchStoredMediaCache((prev) => ({
      ...prev,
      config: normalizedConfig,
      configExists: true,
    }));
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storeConfig/main');
  }
}

export async function saveAroma(
  aroma: Omit<Aroma, 'id' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const docId = sanitizeDocId(existingId || aroma.codigo);
  const savedItem: Aroma = {
    id: docId,
    codigo: aroma.codigo.trim().toUpperCase().slice(0, 40),
    nombre: aroma.nombre.trim().slice(0, 160),
    brand: aroma.brand.trim().slice(0, 100),
    familia: aroma.familia.trim().slice(0, 80),
    caracter_energetico: (aroma.caracter_energetico || '').trim().slice(0, 240),
    available: Boolean(aroma.available),
  };
  try {
    await setDoc(doc(db, 'aromas', docId), {
      codigo: savedItem.codigo,
      nombre: savedItem.nombre,
      brand: savedItem.brand,
      familia: savedItem.familia,
      caracter_energetico: savedItem.caracter_energetico,
      available: savedItem.available,
      updatedAt: serverTimestamp(),
    });
    const base = aromasMemoryCache?.items || readStoredAromasCache()?.items || [];
    const next = [...base.filter((item) => item.id !== docId), savedItem].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es')
    );
    writeStoredAromasCache(next, true);
    clearAromaSearchCache();
    broadcastAromas(next, true);
    void syncAromasCatalogSnapshot(next);
    void notifyServerCatalogInvalidated('aromas');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `aromas/${docId}`);
  }
}

export async function batchImportAromas(
  aromas: Array<Omit<Aroma, 'id' | 'updatedAt'>>
): Promise<number> {
  try {
    const chunkSize = 400;
    let total = 0;
    const upsertedMap = new Map<string, Aroma>();
    for (let i = 0; i < aromas.length; i += chunkSize) {
      const chunk = aromas.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      chunk.forEach((a) => {
        const id = sanitizeDocId(a.codigo);
        const normalized: Aroma = {
          id,
          codigo: a.codigo.trim().toUpperCase().slice(0, 40),
          nombre: a.nombre.trim().slice(0, 160),
          brand: a.brand.trim().slice(0, 100),
          familia: a.familia.trim().slice(0, 80),
          caracter_energetico: (a.caracter_energetico || '').trim().slice(0, 240),
          available: Boolean(a.available),
        };
        batch.set(doc(db, 'aromas', id), {
          codigo: normalized.codigo,
          nombre: normalized.nombre,
          brand: normalized.brand,
          familia: normalized.familia,
          caracter_energetico: normalized.caracter_energetico,
          available: normalized.available,
          updatedAt: ts,
        });
        upsertedMap.set(id, normalized);
        total += 1;
      });
      await batch.commit();
    }
    const base = aromasMemoryCache?.items || readStoredAromasCache()?.items || [];
    const merged = new Map<string, Aroma>();
    base.forEach((item) => merged.set(item.id, item));
    upsertedMap.forEach((item, id) => merged.set(id, item));
    const next = Array.from(merged.values()).sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es')
    );
    writeStoredAromasCache(next, true);
    clearAromaSearchCache();
    broadcastAromas(next, true);
    await syncAromasCatalogSnapshot(next);
    void notifyServerCatalogInvalidated('aromas');
    return total;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'aromas');
  }
}

export async function deleteAroma(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'aromas', id));
    const base = aromasMemoryCache?.items || readStoredAromasCache()?.items || [];
    const next = base.filter((item) => item.id !== id);
    if (next.length > 0) {
      writeStoredAromasCache(next, true);
      clearAromaSearchCache();
      broadcastAromas(next, true);
      void syncAromasCatalogSnapshot(next);
    }
    void notifyServerCatalogInvalidated('aromas');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `aromas/${id}`);
  }
}

export async function saveBottleModel(bottle: BottleModel): Promise<void> {
  const docId = sanitizeDocId(bottle.id || `${bottle.size}_${Date.now()}`);
  const normalizedBottle: BottleModel = {
    id: docId,
    size: bottle.size,
    name: bottle.name.trim().slice(0, 100),
    extra: Math.max(0, Number(bottle.extra) || 0),
    image: bottle.image.trim().slice(0, 200000),
    active: Boolean(bottle.active),
    sortOrder: Math.max(0, Math.min(1000, Number(bottle.sortOrder) || 0)),
  };
  try {
    await setDoc(doc(db, 'bottles', docId), {
      size: normalizedBottle.size,
      name: normalizedBottle.name,
      extra: normalizedBottle.extra,
      image: normalizedBottle.image,
      active: normalizedBottle.active,
      sortOrder: normalizedBottle.sortOrder,
      updatedAt: serverTimestamp(),
    });
    patchStoredMediaCache((prev) => ({
      ...prev,
      bottles: [...prev.bottles.filter((b) => b.id !== docId), normalizedBottle].sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
      bottlesFromDb: true,
    }));
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bottles/${docId}`);
  }
}

export async function deleteBottleModel(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bottles', id));
    patchStoredMediaCache((prev) => ({
      ...prev,
      bottles: prev.bottles.filter((b) => b.id !== id),
    }));
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bottles/${id}`);
  }
}

export async function saveBodyCareProduct(product: BodyCareProduct): Promise<void> {
  const docId = sanitizeDocId(product.id || `bc_${Date.now()}`);
  const normalizedProduct: BodyCareProduct = {
    id: docId,
    name: product.name.trim().slice(0, 120),
    description: (product.description || '').trim().slice(0, 240),
    price: Math.max(0, Number(product.price) || 0),
    image: product.image.trim().slice(0, 200000),
    active: Boolean(product.active),
    sortOrder: Math.max(0, Math.min(1000, Number(product.sortOrder) || 0)),
  };
  try {
    await setDoc(doc(db, 'bodyCare', docId), {
      name: normalizedProduct.name,
      description: normalizedProduct.description,
      price: normalizedProduct.price,
      image: normalizedProduct.image,
      active: normalizedProduct.active,
      sortOrder: normalizedProduct.sortOrder,
      updatedAt: serverTimestamp(),
    });
    patchStoredMediaCache((prev) => ({
      ...prev,
      bodyCare: [...prev.bodyCare.filter((p) => p.id !== docId), normalizedProduct].sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
      bodyCareFromDb: true,
    }));
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bodyCare/${docId}`);
  }
}

export async function deleteBodyCareProduct(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bodyCare', id));
    patchStoredMediaCache((prev) => ({
      ...prev,
      bodyCare: prev.bodyCare.filter((p) => p.id !== id),
    }));
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bodyCare/${id}`);
  }
}

export async function savePromoCode(promo: PromoCode): Promise<void> {
  const cleanCode = promo.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
  if (cleanCode.length < 2) {
    throw new Error('El código promocional debe tener al menos 2 caracteres válidos.');
  }
  const docId = sanitizeDocId(cleanCode);
  try {
    await setDoc(doc(db, 'promoCodes', docId), {
      code: cleanCode,
      discount: Math.max(1, Number(promo.discount) || 1),
      type: promo.type === 'fixed' ? 'fixed' : 'percent',
      description: promo.description.trim().slice(0, 120) || `${promo.discount}% de descuento`,
      active: Boolean(promo.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promoCodes/${docId}`);
  }
}

export async function deletePromoCode(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'promoCodes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promoCodes/${id}`);
  }
}

export async function updateOrderStatusAndNotes(
  orderId: string,
  status: OrderStatus,
  adminNotes: string,
  paymentStatus?: PaymentStatus,
  options?: {
    trackingCarrier?: string;
    trackingNumber?: string;
    collabChannelId?: string;
  }
): Promise<void> {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const updatePayload: Record<string, unknown> = {
      status,
      adminNotes: adminNotes.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    };
    if (paymentStatus) {
      updatePayload.paymentStatus = paymentStatus;
    }
    if (options && typeof options.trackingCarrier === 'string') {
      updatePayload.trackingCarrier = options.trackingCarrier.trim().slice(0, 60);
    }
    if (options && typeof options.trackingNumber === 'string') {
      updatePayload.trackingNumber = options.trackingNumber.trim().slice(0, 80);
    }
    await updateDoc(orderRef, updatePayload);

    // Sync PII-free collaborator sale status in scoped collaboratorChannels (and legacy fallback)
    const cleanChannelId = (options?.collabChannelId || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (cleanChannelId.length >= 24 && cleanChannelId.length <= 64) {
      try {
        const chSaleRef = doc(db, 'collaboratorChannels', cleanChannelId, 'sales', orderId);
        const chSaleSnap = await getDoc(chSaleRef);
        if (chSaleSnap.exists()) {
          const saleUpdate: Record<string, unknown> = {
            orderStatus: status,
            updatedAt: serverTimestamp(),
          };
          if (paymentStatus) {
            saleUpdate.paymentStatus = paymentStatus;
          }
          await updateDoc(chSaleRef, saleUpdate);
        }
      } catch (syncErr) {
        console.warn('Scoped collaborator sale sync skipped:', syncErr);
      }
    }

    try {
      const saleRef = doc(db, 'collaboratorSales', orderId);
      const saleSnap = await getDoc(saleRef);
      if (saleSnap.exists()) {
        const saleUpdate: Record<string, unknown> = {
          orderStatus: status,
          updatedAt: serverTimestamp(),
        };
        if (paymentStatus) {
          saleUpdate.paymentStatus = paymentStatus;
        }
        await updateDoc(saleRef, saleUpdate);
      }
    } catch {
      // Legacy collaboratorSales doc may not exist
    }

    // Sync passwordless customer portal order status & tracking if linked to a customerAccessCode
    try {
      const orderSnap = await getDoc(orderRef);
      const accessCode = normalizeCustomerAccessCode(
        String(orderSnap.data()?.customerAccessCode || '')
      );
      if (isValidCustomerAccessCodeFormat(accessCode)) {
        const portalRef = doc(db, 'customerPortals', accessCode, 'orders', orderId);
        const portalSnap = await getDoc(portalRef);
        if (portalSnap.exists()) {
          const portalUpdate: Record<string, unknown> = {
            orderStatus: status,
            updatedAt: serverTimestamp(),
          };
          if (paymentStatus) {
            portalUpdate.paymentStatus = paymentStatus;
          }
          if (options && typeof options.trackingCarrier === 'string') {
            portalUpdate.trackingCarrier = options.trackingCarrier.trim().slice(0, 60);
          }
          if (options && typeof options.trackingNumber === 'string') {
            portalUpdate.trackingNumber = options.trackingNumber.trim().slice(0, 80);
          }
          await updateDoc(portalRef, portalUpdate);
        }
      }
    } catch (portalSyncErr) {
      console.warn('Customer portal status sync skipped:', portalSyncErr);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function deleteOrder(
  orderId: string,
  collabChannelId?: string
): Promise<void> {
  try {
    let linkedCustomerCode = '';
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      linkedCustomerCode = normalizeCustomerAccessCode(
        String(snap.data()?.customerAccessCode || '')
      );
    } catch {
      // Proceed with deletion
    }

    await deleteDoc(doc(db, 'orders', orderId));

    const cleanChannelId = (collabChannelId || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (cleanChannelId.length >= 24 && cleanChannelId.length <= 64) {
      try {
        await deleteDoc(doc(db, 'collaboratorChannels', cleanChannelId, 'sales', orderId));
      } catch {
        // No scoped collaborator sale doc existed
      }
    }
    try {
      await deleteDoc(doc(db, 'collaboratorSales', orderId));
    } catch {
      // No legacy collaborator sale doc existed for this order
    }
    if (isValidCustomerAccessCodeFormat(linkedCustomerCode)) {
      try {
        await deleteDoc(doc(db, 'customerPortals', linkedCustomerCode, 'orders', orderId));
      } catch {
        // No customer portal doc existed for this order
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${orderId}`);
  }
}

// ============================================================================
// CUSTOMER REVIEWS (PUBLIC CREATE PENDING, APPROVED READ, ADMIN MODERATION)
// ============================================================================
function getReviewTimestampMs(createdAt: Review['createdAt']): number {
  if (!createdAt) return 0;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    return createdAt.seconds * 1000;
  }
  return 0;
}

export function subscribeApprovedReviews(
  onData: (reviews: Review[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'reviews'),
    where('status', '==', 'approved'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: Review[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
        .sort(
          (a, b) =>
            getReviewTimestampMs(b.createdAt) - getReviewTimestampMs(a.createdAt)
        );
      onData(list);
    },
    (error) => {
      console.warn('Approved reviews listener fallback:', error.message);
      onData([]);
    }
  );
}

export function subscribeAllReviews(
  onData: (reviews: Review[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: Review[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Review, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function submitCustomerReview(input: ReviewInput): Promise<string> {
  const reviewId = sanitizeDocId(
    `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );
  const path = `reviews/${reviewId}`;
  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));

  const payload = {
    authorName: input.authorName.trim().slice(0, 80),
    orderFolio: input.orderFolio.trim().toUpperCase().slice(0, 40),
    aromaName: input.aromaName.trim().slice(0, 120),
    rating: cleanRating,
    comment: input.comment.trim().slice(0, 600),
    status: 'pending' as ReviewStatus,
    verifiedPurchase: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'reviews', reviewId), payload);
    trackClientOperation({
      reviewsSubmitted: 1,
      estFirestoreWrites: 1,
    });
    return reviewId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moderateReview(
  reviewId: string,
  status: ReviewStatus,
  verifiedPurchase: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      status,
      verifiedPurchase: Boolean(verifiedPurchase),
      updatedAt: serverTimestamp(),
    });
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function deleteReview(reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
    markAdminMediaDirty();
    void notifyServerCatalogInvalidated('media');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

// ============================================================================
// COLLABORATORS PORTAL (/aioncolab) & PII-FREE SALES PROJECTION
// ============================================================================
function buildCollaboratorSaleSummary(items: CartItem[]): {
  itemCount: number;
  itemsSummary: string;
} {
  let itemCount = 0;
  const labels: string[] = [];

  for (const item of items) {
    if (item.type === 'individual') {
      const qty = Math.max(1, Math.round(item.quantity || 1));
      itemCount += qty;
      labels.push(`${qty}× ${item.aromaNombre} (${item.size})`);
    } else if (item.type === 'promo') {
      const qty = Math.max(1, Math.round(item.required || 1));
      itemCount += qty;
      labels.push(`Paquete ${item.required}×${item.payFor} (${item.volume})`);
    } else if (item.type === 'bodycare') {
      const qty = Math.max(1, Math.round(item.quantity || 1));
      itemCount += qty;
      labels.push(`${qty}× ${item.productName}`);
    }
  }

  const safeCount = Math.max(1, Math.min(200, itemCount || 1));
  const summaryRaw =
    labels.length > 0 ? labels.join(' · ') : `${safeCount} artículo(s) Aion Parfum`;
  return {
    itemCount: safeCount,
    itemsSummary: summaryRaw.slice(0, 240),
  };
}

export function generateCollaboratorAccessCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let partA = '';
  let partB = '';
  for (let i = 0; i < 4; i++) {
    partA += alphabet[bytes[i] % alphabet.length];
    partB += alphabet[bytes[i + 4] % alphabet.length];
  }
  return `AION-${partA}-${partB}`;
}

export function normalizeAccessCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function subscribeCollaborators(
  onData: (collaborators: Collaborator[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'collaborators'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list: Collaborator[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Collaborator, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'collaborators');
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function saveCollaborator(
  input: {
    name: string;
    promoCode: string;
    commissionRate: number;
    accessCode: string;
    active: boolean;
    notes: string;
  },
  existingCollab?: Collaborator | null
): Promise<string> {
  const cleanName = input.name.trim().slice(0, 100);
  if (cleanName.length < 2) {
    throw new Error('El nombre del colaborador debe tener al menos 2 caracteres.');
  }

  const cleanPromo = input.promoCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 30);
  if (cleanPromo.length < 2) {
    throw new Error('Selecciona o escribe un código promocional válido (mín. 2 caracteres).');
  }

  const cleanAccess = normalizeAccessCode(input.accessCode);
  if (cleanAccess.length < 6) {
    throw new Error('El código de acceso debe tener al menos 6 caracteres.');
  }

  const cleanRate = Math.max(
    0,
    Math.min(100, Number(Number(input.commissionRate).toFixed(2)) || 0)
  );
  const cleanNotes = (input.notes || '').trim().slice(0, 300);

  try {
    // Same access code -> clean in-place update preserving createdAt
    if (existingCollab && existingCollab.accessCode === cleanAccess) {
      await updateDoc(doc(db, 'collaborators', cleanAccess), {
        name: cleanName,
        promoCode: cleanPromo,
        commissionRate: cleanRate,
        active: Boolean(input.active),
        notes: cleanNotes,
        updatedAt: serverTimestamp(),
      });
      return cleanAccess;
    }

    // Creating new OR rotating access code -> verify uniqueness
    const targetRef = doc(db, 'collaborators', cleanAccess);
    const existingTarget = await getDoc(targetRef);
    if (existingTarget.exists()) {
      throw new Error('Ese código de acceso ya está asignado a otro colaborador. Genera uno nuevo.');
    }

    const batch = writeBatch(db);
    const ts = serverTimestamp();
    batch.set(targetRef, {
      name: cleanName,
      promoCode: cleanPromo,
      commissionRate: cleanRate,
      accessCode: cleanAccess,
      active: Boolean(input.active),
      notes: cleanNotes,
      createdAt: ts,
      updatedAt: ts,
    });

    if (existingCollab && existingCollab.id && existingCollab.id !== cleanAccess) {
      batch.delete(doc(db, 'collaborators', existingCollab.id));
    }

    await batch.commit();
    return cleanAccess;
  } catch (error) {
    if (error instanceof Error && error.message.includes('código de acceso')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `collaborators/${cleanAccess}`);
  }
}

export async function deleteCollaborator(accessCodeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'collaborators', accessCodeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collaborators/${accessCodeId}`);
  }
}

export async function lookupCollaboratorByAccessCode(
  rawAccessCode: string
): Promise<Collaborator | null> {
  const cleanCode = normalizeAccessCode(rawAccessCode);
  if (cleanCode.length < 6) return null;
  try {
    const snap = await getDoc(doc(db, 'collaborators', cleanCode));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<Collaborator, 'id'>),
    };
  } catch (error) {
    console.warn('Collaborator lookup failed:', error);
    return null;
  }
}

function getSaleTimestampMs(createdAt: CollaboratorSale['createdAt']): number {
  if (!createdAt) return 0;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    return createdAt.seconds * 1000;
  }
  return 0;
}

export function subscribeCollaboratorSalesByChannel(
  channelId: string,
  onData: (sales: CollaboratorSale[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanChannelId = channelId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 64);

  if (cleanChannelId.length < 24) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(db, 'collaboratorChannels', cleanChannelId, 'sales'),
    limit(200)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: CollaboratorSale[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CollaboratorSale, 'id'>) }))
        .sort((a, b) => getSaleTimestampMs(b.createdAt) - getSaleTimestampMs(a.createdAt));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      console.warn('Collaborator channel sales listener warning:', error.message);
    }
  );
}

export async function syncHistoricalOrdersToCollaboratorSales(
  orders: Order[],
  channelsByPromo: Record<string, string>
): Promise<number> {
  const eligible = orders.filter((o) => {
    const code = (o.couponCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const channelId = channelsByPromo[code] || '';
    return (
      code.length >= 2 &&
      channelId.length >= 24 &&
      Boolean(o.id) &&
      Boolean(o.folio)
    );
  });

  if (eligible.length === 0) return 0;

  let synced = 0;
  const chunkSize = 400;
  try {
    for (let i = 0; i < eligible.length; i += chunkSize) {
      const chunk = eligible.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      const ts = serverTimestamp();

      for (const order of chunk) {
        const cleanPromo = order.couponCode
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 30);
        const channelId = channelsByPromo[cleanPromo];
        if (!channelId) continue;

        const { itemCount, itemsSummary } = buildCollaboratorSaleSummary(order.items || []);
        const subtotal = Math.max(0, Number((order.subtotal || 0).toFixed(2)));
        const discount = Math.max(0, Number((order.discount || 0).toFixed(2)));
        const netSale = Math.max(0, Number((subtotal - discount).toFixed(2)));
        const total = Math.max(0, Number((order.total || 0).toFixed(2)));
        const paymentStatus: PaymentStatus = order.paymentStatus || 'pendiente_pago';
        const orderStatus: OrderStatus = order.status || 'pendiente';

        let createdAtVal: unknown = ts;
        if (order.createdAt instanceof Date) {
          createdAtVal = Timestamp.fromDate(order.createdAt);
        } else if (
          order.createdAt &&
          typeof order.createdAt === 'object' &&
          'seconds' in order.createdAt
        ) {
          createdAtVal = new Timestamp(
            order.createdAt.seconds,
            order.createdAt.nanoseconds || 0
          );
        }

        batch.set(doc(db, 'collaboratorChannels', channelId, 'sales', order.id), {
          folio: order.folio.trim().toUpperCase().slice(0, 40),
          promoCode: cleanPromo,
          subtotal,
          discount,
          netSale,
          total,
          itemCount,
          itemsSummary,
          paymentStatus,
          orderStatus,
          createdAt: createdAtVal,
          updatedAt: ts,
        });
        synced += 1;
      }

      await batch.commit();
    }
    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'collaboratorChannels');
  }
}

// ============================================================================
// ENCRYPTED TELEGRAM CONFIG ENVELOPE (ADMIN WRITE ONLY)
// ============================================================================
export interface EncryptedTelegramEnvelope {
  enabled: boolean;
  notifyOnCheckout: boolean;
  notifyOnPaid: boolean;
  tokenHint: string;
  chatIdHint: string;
  iv: string;
  tag: string;
  data: string;
}

export async function saveEncryptedTelegramConfig(
  envelope: EncryptedTelegramEnvelope
): Promise<void> {
  try {
    await setDoc(doc(db, 'telegramConfig', 'default'), {
      enabled: Boolean(envelope.enabled),
      notifyOnCheckout: Boolean(envelope.notifyOnCheckout),
      notifyOnPaid: Boolean(envelope.notifyOnPaid),
      tokenHint: String(envelope.tokenHint || '').slice(0, 32),
      chatIdHint: String(envelope.chatIdHint || '').slice(0, 32),
      iv: String(envelope.iv || '').slice(0, 64),
      tag: String(envelope.tag || '').slice(0, 64),
      data: String(envelope.data || '').slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'telegramConfig/default');
  }
}

export async function deleteTelegramConfig(): Promise<void> {
  try {
    await deleteDoc(doc(db, 'telegramConfig', 'default'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'telegramConfig/default');
  }
}

// ============================================================================
// PASSWORDLESS CUSTOMER ACCESS CODE & CROSS-DEVICE ORDER HISTORY
// ============================================================================
export const CUSTOMER_CODE_STORAGE_KEY = 'aion_customer_access_code';

export function generateCustomerAccessCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let partA = '';
  let partB = '';
  for (let i = 0; i < 4; i++) {
    partA += alphabet[bytes[i] % alphabet.length];
    partB += alphabet[bytes[i + 4] % alphabet.length];
  }
  return `CLI-${partA}-${partB}`;
}

export function normalizeCustomerAccessCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function isValidCustomerAccessCodeFormat(code: string): boolean {
  const clean = normalizeCustomerAccessCode(code);
  return clean.length >= 10 && clean.length <= 32 && /^[A-Z0-9_-]+$/.test(clean);
}

export function getSavedCustomerAccessCode(): string {
  try {
    const saved = window.localStorage.getItem(CUSTOMER_CODE_STORAGE_KEY) || '';
    const clean = normalizeCustomerAccessCode(saved);
    return isValidCustomerAccessCodeFormat(clean) ? clean : '';
  } catch {
    return '';
  }
}

export function saveCustomerAccessCodeToDevice(code: string): string {
  const clean = normalizeCustomerAccessCode(code);
  if (!isValidCustomerAccessCodeFormat(clean)) return '';
  try {
    window.localStorage.setItem(CUSTOMER_CODE_STORAGE_KEY, clean);
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function clearCustomerAccessCodeFromDevice(): void {
  try {
    window.localStorage.removeItem(CUSTOMER_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function buildCustomerPortalOrderItems(items: CartItem[]): CustomerPortalOrderItem[] {
  return items.slice(0, 50).map((item) => {
    if (item.type === 'individual') {
      return {
        label: item.aromaNombre.slice(0, 120),
        detail: `${item.size} · ${item.concentrationLabel} · ${item.modelName}${
          item.withFeromonas ? ' · +Feromonas' : ''
        }`.slice(0, 160),
        quantity: Math.max(1, Math.round(item.quantity || 1)),
        total: Math.max(0, Number((item.total || 0).toFixed(2))),
        reorderSpec: {
          type: 'individual',
          size: item.size,
          modelId: item.modelId,
          concentrationKey: item.concentrationKey,
          aromaNombre: item.aromaNombre.slice(0, 160),
          withFeromonas: Boolean(item.withFeromonas),
        },
      };
    }
    if (item.type === 'promo') {
      const aromasList = item.aromas
        .map((a) => `${a.quantity}× ${a.nombre}${a.withFeromonas ? ' (+Fero)' : ''}`)
        .join(', ');
      return {
        label: `Paquete ${item.required}×${item.payFor} (${item.volume})`.slice(0, 120),
        detail: `${item.concentrationLabel} · ${item.modelName} · ${aromasList}`.slice(0, 160),
        quantity: 1,
        total: Math.max(0, Number((item.total || 0).toFixed(2))),
        reorderSpec: {
          type: 'promo',
          volume: item.volume,
          modelId: item.modelId,
          concentrationKey: item.concentrationKey,
          promoAromas: item.aromas.slice(0, 20).map((a) => ({
            nombre: a.nombre.slice(0, 160),
            quantity: Math.max(1, Math.round(a.quantity || 1)),
            withFeromonas: Boolean(a.withFeromonas),
          })),
        },
      };
    }
    return {
      label: item.productName.slice(0, 120),
      detail: `Aroma: ${item.aromaNombre}`.slice(0, 160),
      quantity: Math.max(1, Math.round(item.quantity || 1)),
      total: Math.max(0, Number((item.total || 0).toFixed(2))),
      reorderSpec: {
        type: 'bodycare',
        productId: item.productId,
        aromaNombre: item.aromaNombre.slice(0, 160),
      },
    };
  });
}

const VERIFIED_SESSIONS_STORAGE_KEY = 'aion_verified_sessions_v1';

export interface VerifiedBrowserSessionRecord {
  paymentStatus: PaymentStatus;
  verifiedAt: number;
}

export function saveVerifiedPaymentSessionToBrowser(
  folio: string,
  paymentStatus: PaymentStatus
): void {
  const cleanFolio = folio.trim().toUpperCase();
  if (!cleanFolio) return;
  try {
    const raw = window.sessionStorage.getItem(VERIFIED_SESSIONS_STORAGE_KEY);
    const map: Record<string, VerifiedBrowserSessionRecord> = raw
      ? (JSON.parse(raw) as Record<string, VerifiedBrowserSessionRecord>)
      : {};
    map[cleanFolio] = { paymentStatus, verifiedAt: Date.now() };
    window.sessionStorage.setItem(VERIFIED_SESSIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getVerifiedPaymentSessionsFromBrowser(): Record<
  string,
  VerifiedBrowserSessionRecord
> {
  try {
    const raw = window.sessionStorage.getItem(VERIFIED_SESSIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VerifiedBrowserSessionRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getPortalOrderTimestampMs(createdAt: CustomerPortalOrder['createdAt']): number {
  if (!createdAt) return 0;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object' && 'seconds' in createdAt) {
    return createdAt.seconds * 1000;
  }
  return 0;
}

export function subscribeCustomerPortalOrders(
  accessCode: string,
  onData: (orders: CustomerPortalOrder[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanCode = normalizeCustomerAccessCode(accessCode);
  if (!isValidCustomerAccessCodeFormat(cleanCode)) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(db, 'customerPortals', cleanCode, 'orders'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: CustomerPortalOrder[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerPortalOrder, 'id'>) }))
        .sort(
          (a, b) =>
            getPortalOrderTimestampMs(b.createdAt) - getPortalOrderTimestampMs(a.createdAt)
        );
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      console.warn('Customer portal orders listener warning:', error.message);
    }
  );
}



