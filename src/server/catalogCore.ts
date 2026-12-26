import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import {
  DEFAULT_AROMAS,
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults.ts';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  Review,
  StoreConfig,
} from '../types.ts';
import { checkRateLimit } from './rateLimit.ts';
import { verifyFirebaseAdminToken } from './telegramCore.ts';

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

export interface CatalogApiResult {
  status: number;
  body: Record<string, unknown>;
  cacheControl?: string;
}

export interface AromasCatalogPayload {
  items: Aroma[];
  fromDb: boolean;
  cachedAt: number;
}

export interface MediaCatalogPayload {
  config: StoreConfig;
  configExists: boolean;
  bottles: BottleModel[];
  bottlesFromDb: boolean;
  bodyCare: BodyCareProduct[];
  bodyCareFromDb: boolean;
  reviews: Review[];
  cachedAt: number;
}

// Long CDN + in-memory TTL for the 2,761-doc aromas catalog to protect Firestore read quota
const AROMAS_MEMORY_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MEDIA_MEMORY_TTL_MS = 5 * 60 * 1000; // 5 minutes

export const AROMAS_CACHE_CONTROL =
  'public, max-age=300, s-maxage=14400, stale-while-revalidate=86400';
export const MEDIA_CACHE_CONTROL =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';

let aromasCache: { payload: AromasCatalogPayload; expiresAt: number } | null = null;
let aromasInflight: Promise<AromasCatalogPayload> | null = null;

let mediaCache: { payload: MediaCatalogPayload; expiresAt: number } | null = null;
let mediaInflight: Promise<MediaCatalogPayload> | null = null;

function decodeValue(val: FirestoreRestValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('timestampValue' in val && typeof val.timestampValue === 'string') {
    const ms = Date.parse(val.timestampValue);
    if (!Number.isNaN(ms)) {
      return { seconds: Math.floor(ms / 1000), nanoseconds: 0 };
    }
    return val.timestampValue;
  }
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v) => decodeValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeDoc(docObj: FirestoreRestDoc): { id: string; data: Record<string, unknown> } {
  const id = docObj.name ? docObj.name.split('/').pop() || '' : '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docObj.fields || {})) {
    data[k] = decodeValue(v);
  }
  return { id, data };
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

async function fetchSingleDocRest(
  relativePath: string,
  timeoutMs = 10000
): Promise<{ status: 'ok'; data: Record<string, unknown> } | { status: 'not_found' } | { status: 'error' }> {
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
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
    return { status: 'ok', data: decodeDoc(json).data };
  } catch {
    return { status: 'error' };
  } finally {
    clearTimeout(timer);
  }
}

async function runStructuredQueryRest(
  structuredQuery: Record<string, unknown>,
  timeoutMs = 15000
): Promise<Array<{ id: string; data: Record<string, unknown> }> | null> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:runQuery?key=${encodeURIComponent(
    apiKey
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{ document?: FirestoreRestDoc }>;
    if (!Array.isArray(rows)) return null;
    return rows
      .map((row) => row?.document)
      .filter((d): d is FirestoreRestDoc => Boolean(d && d.fields))
      .map((d) => decodeDoc(d));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadFreshAromas(): Promise<AromasCatalogPayload> {
  const docs = await runStructuredQueryRest(
    { from: [{ collectionId: 'aromas' }] },
    20000
  );
  if (!docs) {
    // If we have stale cache, keep serving it rather than degrading to 12 defaults
    if (aromasCache) {
      return aromasCache.payload;
    }
    throw new Error('No se pudo cargar el catálogo de aromas desde Firestore.');
  }

  if (docs.length === 0) {
    return {
      items: DEFAULT_AROMAS,
      fromDb: false,
      cachedAt: Date.now(),
    };
  }

  const items: Aroma[] = docs
    .map(({ id, data }) => ({
      id,
      codigo: String(data.codigo || id),
      nombre: String(data.nombre || ''),
      brand: String(data.brand || ''),
      familia: String(data.familia || ''),
      caracter_energetico: String(data.caracter_energetico || ''),
      available: data.available !== false,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  const payload: AromasCatalogPayload = {
    items,
    fromDb: true,
    cachedAt: Date.now(),
  };
  aromasCache = {
    payload,
    expiresAt: Date.now() + AROMAS_MEMORY_TTL_MS,
  };
  return payload;
}

async function loadFreshMedia(): Promise<MediaCatalogPayload> {
  const [cfgRes, bottleDocs, bodyCareDocs, reviewDocs] = await Promise.all([
    fetchSingleDocRest('storeConfig/main', 10000),
    runStructuredQueryRest({ from: [{ collectionId: 'bottles' }] }, 12000),
    runStructuredQueryRest({ from: [{ collectionId: 'bodyCare' }] }, 12000),
    runStructuredQueryRest(
      {
        from: [{ collectionId: 'reviews' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'status' },
            op: 'EQUAL',
            value: { stringValue: 'approved' },
          },
        },
        limit: 50,
      },
      10000
    ),
  ]);

  // Strict guard: never serve or CDN-cache default stock images if any core Firestore query failed (e.g., 429/timeout)
  if (cfgRes.status === 'error' || bottleDocs === null || bodyCareDocs === null) {
    if (mediaCache) {
      return mediaCache.payload;
    }
    throw new Error('No se pudo cargar el catálogo multimedia completo desde Firestore.');
  }

  const configExists = cfgRes.status === 'ok';
  const config =
    cfgRes.status === 'ok'
      ? mergeStoreConfig(cfgRes.data as Partial<StoreConfig>)
      : DEFAULT_STORE_CONFIG;

  const bottlesFromDb = bottleDocs.length > 0;
  const bottles: BottleModel[] =
    bottleDocs.length > 0
      ? bottleDocs
          .map(({ id, data }) => ({
            id,
            size: (data.size === '100ml' ? '100ml' : '30ml') as BottleModel['size'],
            name: String(data.name || ''),
            extra: Number(data.extra) || 0,
            image: String(data.image || ''),
            active: data.active !== false,
            sortOrder: Number(data.sortOrder) || 0,
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : DEFAULT_BOTTLES;

  const bodyCareFromDb = bodyCareDocs.length > 0;
  const bodyCare: BodyCareProduct[] =
    bodyCareDocs.length > 0
      ? bodyCareDocs
          .map(({ id, data }) => ({
            id,
            name: String(data.name || ''),
            description: String(data.description || ''),
            price: Number(data.price) || 0,
            image: String(data.image || ''),
            active: data.active !== false,
            sortOrder: Number(data.sortOrder) || 0,
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : DEFAULT_BODY_CARE;

  const reviews: Review[] = (reviewDocs || [])
    .map(({ id, data }) => ({
      id,
      authorName: String(data.authorName || ''),
      orderFolio: String(data.orderFolio || ''),
      aromaName: String(data.aromaName || ''),
      rating: Number(data.rating) || 5,
      comment: String(data.comment || ''),
      status: 'approved' as const,
      verifiedPurchase: Boolean(data.verifiedPurchase),
      createdAt:
        data.createdAt && typeof data.createdAt === 'object' && 'seconds' in data.createdAt
          ? {
              seconds: Number((data.createdAt as { seconds: number }).seconds) || 0,
              nanoseconds: 0,
            }
          : undefined,
    }))
    .sort((a, b) => {
      const aSec =
        a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
          ? a.createdAt.seconds
          : 0;
      const bSec =
        b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
          ? b.createdAt.seconds
          : 0;
      return bSec - aSec;
    });

  const payload: MediaCatalogPayload = {
    config,
    configExists,
    bottles,
    bottlesFromDb,
    bodyCare,
    bodyCareFromDb,
    reviews,
    cachedAt: Date.now(),
  };

  // Only cache when verified database config, bottles, and bodyCare are all present
  if (configExists && bottlesFromDb && bodyCareFromDb) {
    mediaCache = {
      payload,
      expiresAt: Date.now() + MEDIA_MEMORY_TTL_MS,
    };
  }
  return payload;
}

export async function handleGetCatalogAromas(
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): Promise<CatalogApiResult> {
  const rl = checkRateLimit('catalog_aromas', headers, remoteAddr, 60, 60_000);
  if (!rl.allowed) {
    return {
      status: 429,
      body: { error: 'Demasiadas solicitudes. Intenta de nuevo en unos segundos.' },
    };
  }

  const now = Date.now();
  if (aromasCache && aromasCache.expiresAt > now) {
    return {
      status: 200,
      body: aromasCache.payload as unknown as Record<string, unknown>,
      cacheControl: AROMAS_CACHE_CONTROL,
    };
  }

  try {
    if (!aromasInflight) {
      aromasInflight = loadFreshAromas().finally(() => {
        aromasInflight = null;
      });
    }
    const payload = await aromasInflight;
    return {
      status: 200,
      body: payload as unknown as Record<string, unknown>,
      cacheControl: AROMAS_CACHE_CONTROL,
    };
  } catch (err) {
    return {
      status: 503,
      body: {
        error: err instanceof Error ? err.message : 'Error cargando catálogo de aromas.',
      },
      cacheControl: 'no-store',
    };
  }
}

export async function handleGetCatalogMedia(
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): Promise<CatalogApiResult> {
  const rl = checkRateLimit('catalog_media', headers, remoteAddr, 90, 60_000);
  if (!rl.allowed) {
    return {
      status: 429,
      body: { error: 'Demasiadas solicitudes. Intenta de nuevo en unos segundos.' },
    };
  }

  const now = Date.now();
  if (mediaCache && mediaCache.expiresAt > now) {
    return {
      status: 200,
      body: mediaCache.payload as unknown as Record<string, unknown>,
      cacheControl: MEDIA_CACHE_CONTROL,
    };
  }

  try {
    if (!mediaInflight) {
      mediaInflight = loadFreshMedia().finally(() => {
        mediaInflight = null;
      });
    }
    const payload = await mediaInflight;
    return {
      status: 200,
      body: payload as unknown as Record<string, unknown>,
      cacheControl: MEDIA_CACHE_CONTROL,
    };
  } catch (err) {
    return {
      status: 503,
      body: {
        error: err instanceof Error ? err.message : 'Error cargando catálogo de tienda.',
      },
      cacheControl: 'no-store',
    };
  }
}

export async function handleInvalidateCatalogCache(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>
): Promise<CatalogApiResult> {
  const adminCheck = await verifyFirebaseAdminToken(headers);
  if (!adminCheck.ok) {
    return {
      status: adminCheck.status,
      body: { error: adminCheck.error },
      cacheControl: 'no-store',
    };
  }

  const scope = typeof body?.scope === 'string' ? body.scope : 'all';
  if (scope === 'all' || scope === 'aromas') {
    aromasCache = null;
  }
  if (scope === 'all' || scope === 'media') {
    mediaCache = null;
  }

  return {
    status: 200,
    body: { ok: true, cleared: scope },
    cacheControl: 'no-store',
  };
}
