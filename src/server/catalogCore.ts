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
import {
  recordServerTelemetry,
  type CatalogCacheDiagnosticsInput,
} from './telemetryCore.ts';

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

export interface FacetStat {
  name: string;
  count: number;
}

export interface AromasSearchParams {
  mode?: string;
  q?: string;
  familia?: string;
  brand?: string;
  onlyAvailable?: string;
  featured?: string;
  includeFacets?: string;
  page?: string;
  limit?: string;
}

interface IndexedAromaEntry {
  aroma: Aroma;
  searchFolded: string;
}

interface AromasIndexCache {
  items: Aroma[];
  indexed: IndexedAromaEntry[];
  availableCount: number;
  featuredAvailable: Aroma[];
  availableFamilies: FacetStat[];
  allFamilies: FacetStat[];
  availableBrands: FacetStat[];
  allBrands: FacetStat[];
  fromDb: boolean;
  fromSnapshot: boolean;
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
  aromasAvailableCount: number | null;
  cachedAt: number;
}

// Long CDN + in-memory TTL to minimize Firestore read units
const AROMAS_MEMORY_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MEDIA_MEMORY_TTL_MS = 5 * 60 * 1000; // 5 minutes

export const AROMAS_CACHE_CONTROL =
  'public, max-age=300, s-maxage=14400, stale-while-revalidate=86400';
export const MEDIA_CACHE_CONTROL =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';

let aromasCache: { index: AromasIndexCache; expiresAt: number } | null = null;
let aromasInflight: Promise<AromasIndexCache> | null = null;

let mediaCache: { payload: MediaCatalogPayload; expiresAt: number } | null = null;
let mediaInflight: Promise<MediaCatalogPayload> | null = null;

export function getCatalogCacheDiagnostics(): CatalogCacheDiagnosticsInput {
  const now = Date.now();
  const aromasWarm = Boolean(aromasCache && aromasCache.expiresAt > now);
  const mediaWarm = Boolean(mediaCache && mediaCache.expiresAt > now);
  return {
    aromasWarm,
    aromasCount: aromasCache?.index.items.length ?? 0,
    aromasFromSnapshot: aromasCache?.index.fromSnapshot ?? false,
    aromasCachedAt: aromasCache?.index.cachedAt ?? null,
    aromasExpiresAt: aromasCache?.expiresAt ?? null,
    mediaWarm,
    mediaCachedAt: mediaCache?.payload.cachedAt ?? null,
    mediaExpiresAt: mediaCache?.expiresAt ?? null,
  };
}

function foldText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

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

function buildFacets(
  items: Aroma[],
  onlyAvailable: boolean
): { families: FacetStat[]; brands: FacetStat[] } {
  const famCounts = new Map<string, number>();
  const brandCounts = new Map<string, number>();
  let total = 0;

  for (const a of items) {
    if (onlyAvailable && !a.available) continue;
    total += 1;
    if (a.familia) {
      famCounts.set(a.familia, (famCounts.get(a.familia) || 0) + 1);
    }
    if (a.brand) {
      brandCounts.set(a.brand, (brandCounts.get(a.brand) || 0) + 1);
    }
  }

  const families: FacetStat[] = [
    { name: 'Todos', count: total },
    ...Array.from(famCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
      .map(([name, count]) => ({ name, count })),
  ];

  const brands: FacetStat[] = [
    { name: 'Todas', count: total },
    ...Array.from(brandCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([name, count]) => ({ name, count })),
  ];

  return { families, brands };
}

function pickFeaturedAvailable(items: Aroma[]): Aroma[] {
  const pool = items.filter((a) => a.available);
  if (pool.length <= 6) return pool;
  const picked: Aroma[] = [];
  const seenFamilies = new Set<string>();
  for (const item of pool) {
    if (picked.length >= 6) break;
    if (!seenFamilies.has(item.familia)) {
      seenFamilies.add(item.familia);
      picked.push(item);
    }
  }
  for (const item of pool) {
    if (picked.length >= 6) break;
    if (!picked.some((p) => p.codigo === item.codigo)) {
      picked.push(item);
    }
  }
  return picked;
}

function buildAromasIndex(
  rawItems: Aroma[],
  fromDb: boolean,
  fromSnapshot: boolean
): AromasIndexCache {
  const items = [...rawItems].sort(
    (a, b) =>
      Number(b.available) - Number(a.available) || a.nombre.localeCompare(b.nombre, 'es')
  );
  const indexed: IndexedAromaEntry[] = items.map((aroma) => ({
    aroma,
    searchFolded: foldText(
      `${aroma.nombre} ${aroma.brand} ${aroma.familia} ${aroma.codigo} ${aroma.caracter_energetico || ''}`
    ),
  }));
  const availableCount = items.filter((a) => a.available).length;
  const availFacets = buildFacets(items, true);
  const allFacets = buildFacets(items, false);

  return {
    items,
    indexed,
    availableCount,
    featuredAvailable: pickFeaturedAvailable(items),
    availableFamilies: availFacets.families,
    allFamilies: allFacets.families,
    availableBrands: availFacets.brands,
    allBrands: allFacets.brands,
    fromDb,
    fromSnapshot,
    cachedAt: Date.now(),
  };
}

/**
 * Primary ultra-low-cost path: reads compact chunked snapshots (~3 docs = ~98 read units)
 * instead of scanning 2,761 separate aroma documents (2,761 read units).
 */
async function tryLoadAromasFromCompactSnapshots(): Promise<Aroma[] | null> {
  const metaRes = await fetchSingleDocRest('catalogSnapshots/aromas_meta', 8000);
  if (metaRes.status !== 'ok') return null;

  const chunkCount = Math.max(0, Math.min(50, Number(metaRes.data.chunkCount) || 0));
  if (chunkCount === 0) return null;

  const chunkResults = await Promise.all(
    Array.from({ length: chunkCount }, (_, i) =>
      fetchSingleDocRest(`catalogSnapshots/aromas_${i}`, 12000)
    )
  );
  if (chunkResults.some((res) => res.status !== 'ok')) {
    return null;
  }

  const out: Aroma[] = [];
  for (const res of chunkResults) {
    if (res.status !== 'ok') continue;
    const rawList = Array.isArray(res.data.items) ? res.data.items : [];
    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;
      const entry = raw as Record<string, unknown>;
      const id = String(entry.id || entry.c || '');
      if (!id) continue;
      out.push({
        id,
        codigo: String(entry.c || id),
        nombre: String(entry.n || ''),
        brand: String(entry.b || ''),
        familia: String(entry.f || ''),
        caracter_energetico: String(entry.e || ''),
        available: entry.a !== false,
      });
    }
  }

  return out.length > 0 ? out : null;
}

async function loadFreshAromasIndex(): Promise<AromasIndexCache> {
  // 1. Try compact snapshot chunks first (~96% fewer Firestore read units!)
  const snapshotItems = await tryLoadAromasFromCompactSnapshots();
  if (snapshotItems && snapshotItems.length > 0) {
    const index = buildAromasIndex(snapshotItems, true, true);
    aromasCache = {
      index,
      expiresAt: Date.now() + AROMAS_MEMORY_TTL_MS,
    };
    const estSnapshotReads = Math.max(
      4,
      1 + Math.ceil((snapshotItems.length * 155) / 4096)
    );
    const savedBySnapshot = Math.max(0, snapshotItems.length - estSnapshotReads);
    recordServerTelemetry(
      {
        readsFromAromas: estSnapshotReads,
        estFirestoreReads: estSnapshotReads,
        readsSavedByCache: savedBySnapshot,
      },
      {
        process: 'Recarga de aromas (paquete compacto)',
        source: 'firestore',
        reads: estSnapshotReads,
        writes: 0,
        savedReads: savedBySnapshot,
        detail: `${snapshotItems.length.toLocaleString('es-MX')} aromas cargados desde snapshot compacto (en lugar de ${snapshotItems.length.toLocaleString('es-MX')} docs)`,
      }
    );
    return index;
  }

  // 2. Transparent fallback to aromas collection if snapshot hasn't been built yet
  const docs = await runStructuredQueryRest({ from: [{ collectionId: 'aromas' }] }, 20000);
  if (!docs) {
    if (aromasCache) {
      return aromasCache.index;
    }
    throw new Error('No se pudo cargar el catálogo de aromas desde Firestore.');
  }

  if (docs.length === 0) {
    return buildAromasIndex(DEFAULT_AROMAS, false, false);
  }

  const items: Aroma[] = docs.map(({ id, data }) => ({
    id,
    codigo: String(data.codigo || id),
    nombre: String(data.nombre || ''),
    brand: String(data.brand || ''),
    familia: String(data.familia || ''),
    caracter_energetico: String(data.caracter_energetico || ''),
    available: data.available !== false,
  }));

  const index = buildAromasIndex(items, true, false);
  aromasCache = {
    index,
    expiresAt: Date.now() + AROMAS_MEMORY_TTL_MS,
  };
  recordServerTelemetry(
    {
      readsFromAromas: items.length,
      estFirestoreReads: items.length,
    },
    {
      process: 'Recarga de aromas (colección completa)',
      source: 'firestore',
      reads: items.length,
      writes: 0,
      savedReads: 0,
      detail: `${items.length.toLocaleString('es-MX')} documentos leídos (genera el paquete compacto para reducirlo a ~98)`,
    }
  );
  return index;
}

async function getOrLoadAromasIndex(): Promise<AromasIndexCache> {
  const now = Date.now();
  if (aromasCache && aromasCache.expiresAt > now) {
    return aromasCache.index;
  }
  if (!aromasInflight) {
    aromasInflight = loadFreshAromasIndex().finally(() => {
      aromasInflight = null;
    });
  }
  return aromasInflight;
}

async function loadFreshMedia(): Promise<MediaCatalogPayload> {
  const [cfgRes, bottleDocs, bodyCareDocs, reviewDocs, aromasMetaRes] = await Promise.all([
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
    fetchSingleDocRest('catalogSnapshots/aromas_meta', 6000),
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

  const aromasAvailableCount =
    aromasMetaRes.status === 'ok' && Number(aromasMetaRes.data.availableCount) > 0
      ? Number(aromasMetaRes.data.availableCount)
      : aromasCache?.index.availableCount ?? null;

  const payload: MediaCatalogPayload = {
    config,
    configExists,
    bottles,
    bottlesFromDb,
    bodyCare,
    bodyCareFromDb,
    reviews,
    aromasAvailableCount,
    cachedAt: Date.now(),
  };

  const estMediaReads = Math.max(
    4,
    (cfgRes.status === 'ok' ? 1 : 0) +
      Math.max(1, bottleDocs.length) +
      Math.max(1, bodyCareDocs.length) +
      Math.max(1, reviewDocs?.length || 0) +
      (aromasMetaRes.status === 'ok' ? 1 : 0)
  );
  recordServerTelemetry(
    {
      readsFromMedia: estMediaReads,
      estFirestoreReads: estMediaReads,
    },
    {
      process: 'Recarga de imágenes y configuración',
      source: 'firestore',
      reads: estMediaReads,
      writes: 0,
      savedReads: 0,
      detail: `Config + ${bottles.length} frascos + ${bodyCare.length} corporal + ${reviews.length} reseñas`,
    }
  );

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
  remoteAddr?: string,
  params?: AromasSearchParams
): Promise<CatalogApiResult> {
  const rl = checkRateLimit('catalog_aromas', headers, remoteAddr, 120, 60_000);
  if (!rl.allowed) {
    return {
      status: 429,
      body: { error: 'Demasiadas solicitudes. Intenta de nuevo en unos segundos.' },
    };
  }

  try {
    const wasWarm = Boolean(aromasCache && aromasCache.expiresAt > Date.now());
    const index = await getOrLoadAromasIndex();
    const mode = (params?.mode || 'full').trim().toLowerCase();

    const savedOnHit = wasWarm ? Math.max(25, index.fromSnapshot ? 98 : index.items.length) : 0;
    recordServerTelemetry(
      {
        apiCatalogAromasCalls: 1,
        ...(savedOnHit > 0 ? { readsSavedByCache: savedOnHit } : {}),
      },
      wasWarm
        ? {
            process: mode === 'search' ? 'Consulta de aromas (caché servidor)' : 'Catálogo aromas (caché servidor)',
            source: 'cache',
            reads: 0,
            writes: 0,
            savedReads: savedOnHit,
            detail: params?.q
              ? `Búsqueda "${String(params.q).slice(0, 28)}" servida en memoria`
              : `Filtro ${params?.familia || 'Todos'} · pág. ${params?.page || '1'}`,
          }
        : undefined
    );

    // Full catalog mode (used by Admin Panel management table)
    if (mode === 'full') {
      return {
        status: 200,
        body: {
          items: index.items,
          fromDb: index.fromDb,
          fromSnapshot: index.fromSnapshot,
          totalAvailable: index.availableCount,
          cachedAt: index.cachedAt,
        },
        cacheControl: AROMAS_CACHE_CONTROL,
      };
    }

    // Search / paginated on-demand mode (used by Storefront — returns ONLY matching slice)
    const cleanQ = foldText((params?.q || '').slice(0, 48).replace(/\s+/g, ' '));
    const tokens = cleanQ ? cleanQ.split(' ').filter(Boolean) : [];
    const familia = (params?.familia || 'Todos').trim().slice(0, 80) || 'Todos';
    const brand = (params?.brand || 'Todas').trim().slice(0, 100) || 'Todas';
    const onlyAvailable = params?.onlyAvailable !== '0';
    const featuredOnly = params?.featured === '1';
    const includeFacets = params?.includeFacets === '1';
    const page = Math.max(1, Math.min(100, Number.parseInt(params?.page || '1', 10) || 1));
    const limit = Math.max(1, Math.min(60, Number.parseInt(params?.limit || '36', 10) || 36));

    const hasFilters = tokens.length > 0 || familia !== 'Todos' || brand !== 'Todas';

    let matchedItems: Aroma[];
    let totalMatches: number;
    let hasMore: boolean;

    if (featuredOnly && !hasFilters && onlyAvailable) {
      matchedItems = index.featuredAvailable.slice(0, limit);
      totalMatches = index.availableCount;
      hasMore = index.availableCount > matchedItems.length;
    } else {
      const filtered: Aroma[] = [];
      for (const entry of index.indexed) {
        const a = entry.aroma;
        if (onlyAvailable && !a.available) continue;
        if (familia !== 'Todos' && a.familia !== familia) continue;
        if (brand !== 'Todas' && a.brand !== brand) continue;
        if (tokens.length > 0) {
          let allMatch = true;
          for (const t of tokens) {
            if (!entry.searchFolded.includes(t)) {
              allMatch = false;
              break;
            }
          }
          if (!allMatch) continue;
        }
        filtered.push(a);
      }

      totalMatches = filtered.length;
      const start = (page - 1) * limit;
      matchedItems = filtered.slice(start, start + limit);
      hasMore = start + matchedItems.length < totalMatches;
    }

    const body: Record<string, unknown> = {
      items: matchedItems,
      totalMatches,
      totalAvailable: index.availableCount,
      totalCatalog: index.items.length,
      page,
      limit,
      hasMore,
      fromDb: index.fromDb,
      fromSnapshot: index.fromSnapshot,
      cachedAt: index.cachedAt,
    };

    if (includeFacets) {
      body.families = onlyAvailable ? index.availableFamilies : index.allFamilies;
      body.brands = onlyAvailable ? index.availableBrands : index.allBrands;
    }

    return {
      status: 200,
      body,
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
    const savedMediaReads = Math.max(
      12,
      2 +
        mediaCache.payload.bottles.length +
        mediaCache.payload.bodyCare.length +
        mediaCache.payload.reviews.length
    );
    recordServerTelemetry(
      {
        apiCatalogMediaCalls: 1,
        readsSavedByCache: savedMediaReads,
      },
      {
        process: 'Catálogo multimedia (caché servidor)',
        source: 'cache',
        reads: 0,
        writes: 0,
        savedReads: savedMediaReads,
        detail: 'Imágenes y configuración servidas desde RAM (0 lecturas Firestore)',
      }
    );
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
    recordServerTelemetry({ apiCatalogMediaCalls: 1 });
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
