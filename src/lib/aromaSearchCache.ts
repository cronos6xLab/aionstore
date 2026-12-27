import { DEFAULT_AROMAS } from '../data/defaults';
import type { Aroma } from '../types';
import { trackAromaSearchEvent } from './clientTelemetry';

export interface AromaFacetStat {
  name: string;
  count: number;
}

export interface AromaSearchQuery {
  q?: string;
  familia?: string;
  brand?: string;
  onlyAvailable?: boolean;
  featured?: boolean;
  includeFacets?: boolean;
  page?: number;
  limit?: number;
}

export interface AromaSearchResponse {
  items: Aroma[];
  totalMatches: number;
  totalAvailable: number;
  totalCatalog: number;
  page: number;
  limit: number;
  hasMore: boolean;
  fromDb: boolean;
  families?: AromaFacetStat[];
  brands?: AromaFacetStat[];
}

interface StoredSearchEntry {
  key: string;
  savedAt: number;
  data: Omit<AromaSearchResponse, 'families' | 'brands'>;
}

interface StoredFacetsEntry {
  savedAt: number;
  availableFamilies: AromaFacetStat[];
  availableBrands: AromaFacetStat[];
  allFamilies?: AromaFacetStat[];
  allBrands?: AromaFacetStat[];
  totalAvailable: number;
  totalCatalog: number;
}

const SEARCH_LRU_KEY = 'aion_aroma_search_lru_v1';
const FACETS_CACHE_KEY = 'aion_aroma_facets_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_LRU_ENTRIES = 80;

const memorySearchCache = new Map<string, StoredSearchEntry>();
const inflightSearches = new Map<string, Promise<AromaSearchResponse>>();
let memoryFacetsCache: StoredFacetsEntry | null = null;
let hydratedLru = false;

function foldText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function hydrateLruFromStorage(): void {
  if (hydratedLru) return;
  hydratedLru = true;
  try {
    const raw = localStorage.getItem(SEARCH_LRU_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as StoredSearchEntry[];
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const entry of parsed) {
      if (
        entry &&
        typeof entry.key === 'string' &&
        typeof entry.savedAt === 'number' &&
        now - entry.savedAt <= CACHE_TTL_MS &&
        entry.data &&
        Array.isArray(entry.data.items)
      ) {
        memorySearchCache.set(entry.key, entry);
      }
    }
  } catch {
    // Ignore storage read issues
  }
}

function persistLruToStorage(): void {
  try {
    const entries = Array.from(memorySearchCache.values()).slice(-MAX_LRU_ENTRIES);
    localStorage.setItem(SEARCH_LRU_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota issues
  }
}

function readFacetsCache(): StoredFacetsEntry | null {
  const now = Date.now();
  if (memoryFacetsCache && now - memoryFacetsCache.savedAt <= CACHE_TTL_MS) {
    return memoryFacetsCache;
  }
  try {
    const raw = localStorage.getItem(FACETS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredFacetsEntry;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (now - parsed.savedAt > CACHE_TTL_MS) return null;
    memoryFacetsCache = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function writeFacetsCache(
  onlyAvailable: boolean,
  families: AromaFacetStat[],
  brands: AromaFacetStat[],
  totalAvailable: number,
  totalCatalog: number
): void {
  const prev = readFacetsCache();
  const next: StoredFacetsEntry = {
    savedAt: Date.now(),
    availableFamilies: onlyAvailable ? families : prev?.availableFamilies || families,
    availableBrands: onlyAvailable ? brands : prev?.availableBrands || brands,
    allFamilies: !onlyAvailable ? families : prev?.allFamilies,
    allBrands: !onlyAvailable ? brands : prev?.allBrands,
    totalAvailable,
    totalCatalog,
  };
  memoryFacetsCache = next;
  try {
    localStorage.setItem(FACETS_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearAromaSearchCache(): void {
  memorySearchCache.clear();
  memoryFacetsCache = null;
  try {
    localStorage.removeItem(SEARCH_LRU_KEY);
    localStorage.removeItem(FACETS_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function buildCanonicalKey(query: AromaSearchQuery): {
  key: string;
  q: string;
  familia: string;
  brand: string;
  onlyAvailable: boolean;
  featured: boolean;
  page: number;
  limit: number;
} {
  const q = foldText((query.q || '').slice(0, 48));
  const familia = (query.familia || 'Todos').trim() || 'Todos';
  const brand = (query.brand || 'Todas').trim() || 'Todas';
  const onlyAvailable = query.onlyAvailable !== false;
  const featured = Boolean(query.featured) && !q && familia === 'Todos' && brand === 'Todas';
  const page = Math.max(1, Math.min(100, query.page || 1));
  const limit = Math.max(1, Math.min(60, query.limit || 36));
  const key = `${q}|${familia}|${brand}|${onlyAvailable ? 1 : 0}|${featured ? 1 : 0}|${page}|${limit}`;
  return { key, q, familia, brand, onlyAvailable, featured, page, limit };
}

function getCachedFacetsForMode(onlyAvailable: boolean): {
  families?: AromaFacetStat[];
  brands?: AromaFacetStat[];
} {
  const cached = readFacetsCache();
  if (!cached) return {};
  if (onlyAvailable) {
    return {
      families: cached.availableFamilies,
      brands: cached.availableBrands,
    };
  }
  return {
    families: cached.allFamilies,
    brands: cached.allBrands,
  };
}

function fallbackLocalSearch(params: {
  q: string;
  familia: string;
  brand: string;
  onlyAvailable: boolean;
  featured: boolean;
  page: number;
  limit: number;
}): AromaSearchResponse {
  // Check if full aromas cache already exists in localStorage from a prior session
  let pool: Aroma[] = DEFAULT_AROMAS;
  let fromDb = false;
  try {
    const raw = localStorage.getItem('aion_catalog_aromas_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { items?: Aroma[]; fromDb?: boolean };
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
        pool = parsed.items;
        fromDb = Boolean(parsed.fromDb);
      }
    }
  } catch {
    // Use defaults
  }

  const tokens = params.q ? params.q.split(' ').filter(Boolean) : [];
  const filtered = pool.filter((a) => {
    if (params.onlyAvailable && !a.available) return false;
    if (params.familia !== 'Todos' && a.familia !== params.familia) return false;
    if (params.brand !== 'Todas' && a.brand !== params.brand) return false;
    if (tokens.length > 0) {
      const hay = foldText(`${a.nombre} ${a.brand} ${a.familia} ${a.codigo} ${a.caracter_energetico || ''}`);
      return tokens.every((t) => hay.includes(t));
    }
    return true;
  });

  const famCounts = new Map<string, number>();
  const brandCounts = new Map<string, number>();
  let availCount = 0;
  for (const a of pool) {
    if (a.available) availCount += 1;
    if (params.onlyAvailable && !a.available) continue;
    if (a.familia) famCounts.set(a.familia, (famCounts.get(a.familia) || 0) + 1);
    if (a.brand) brandCounts.set(a.brand, (brandCounts.get(a.brand) || 0) + 1);
  }

  const baseCount = params.onlyAvailable ? availCount : pool.length;
  const families: AromaFacetStat[] = [
    { name: 'Todos', count: baseCount },
    ...Array.from(famCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
      .map(([name, count]) => ({ name, count })),
  ];
  const brands: AromaFacetStat[] = [
    { name: 'Todas', count: baseCount },
    ...Array.from(brandCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'es'))
      .map(([name, count]) => ({ name, count })),
  ];

  const start = (params.page - 1) * params.limit;
  const items = filtered.slice(start, start + params.limit);

  return {
    items,
    totalMatches: filtered.length,
    totalAvailable: availCount,
    totalCatalog: pool.length,
    page: params.page,
    limit: params.limit,
    hasMore: start + items.length < filtered.length,
    fromDb,
    families,
    brands,
  };
}

/**
 * On-demand aroma search backed by:
 * 1) Browser in-memory + localStorage LRU cache (0ms, 0 requests on repeat searches)
 * 2) Vercel Edge CDN-cached /api/catalog/aromas?mode=search (0 Firestore reads on popular queries)
 * 3) Compact Firestore snapshots (~98 read units once per 4h on cold server start)
 */
export async function searchAromasOnDemand(
  query: AromaSearchQuery,
  signal?: AbortSignal
): Promise<AromaSearchResponse> {
  hydrateLruFromStorage();
  const params = buildCanonicalKey(query);
  const existingFacets = getCachedFacetsForMode(params.onlyAvailable);
  const needsFacets =
    Boolean(query.includeFacets) && (!existingFacets.families || !existingFacets.brands);

  // 1. Browser LRU cache HIT -> 0 network requests, 0 Firestore reads
  const cached = memorySearchCache.get(params.key);
  if (cached && Date.now() - cached.savedAt <= CACHE_TTL_MS && !needsFacets) {
    // Refresh LRU position
    memorySearchCache.delete(params.key);
    memorySearchCache.set(params.key, cached);
    trackAromaSearchEvent({
      fromBrowserCache: true,
      savedReads: Math.max(40, Math.min(250, cached.data.totalCatalog || 98)),
    });
    return {
      ...cached.data,
      families: existingFacets.families,
      brands: existingFacets.brands,
    };
  }

  const requestKey = `${params.key}|f:${needsFacets ? 1 : 0}`;
  const existingInflight = inflightSearches.get(requestKey);
  if (existingInflight) {
    return existingInflight;
  }

  const runFetch = async (): Promise<AromaSearchResponse> => {
    const qs = new URLSearchParams();
    qs.set('mode', 'search');
    if (params.q) qs.set('q', params.q);
    if (params.familia !== 'Todos') qs.set('familia', params.familia);
    if (params.brand !== 'Todas') qs.set('brand', params.brand);
    qs.set('onlyAvailable', params.onlyAvailable ? '1' : '0');
    if (params.featured) qs.set('featured', '1');
    if (needsFacets) qs.set('includeFacets', '1');
    qs.set('page', String(params.page));
    qs.set('limit', String(params.limit));

    trackAromaSearchEvent({ fromBrowserCache: false });
    try {
      const resp = await fetch(`/api/catalog/aromas?${qs.toString()}`, {
        method: 'GET',
        signal,
      });
      if (resp.ok) {
        const json = (await resp.json()) as AromaSearchResponse;
        if (json && Array.isArray(json.items)) {
          if (Array.isArray(json.families) && Array.isArray(json.brands) && json.fromDb) {
            writeFacetsCache(
              params.onlyAvailable,
              json.families,
              json.brands,
              json.totalAvailable,
              json.totalCatalog
            );
          }

          if (json.fromDb) {
            const storedEntry: StoredSearchEntry = {
              key: params.key,
              savedAt: Date.now(),
              data: {
                items: json.items,
                totalMatches: json.totalMatches,
                totalAvailable: json.totalAvailable,
                totalCatalog: json.totalCatalog,
                page: json.page,
                limit: json.limit,
                hasMore: json.hasMore,
                fromDb: json.fromDb,
              },
            };
            if (memorySearchCache.size >= MAX_LRU_ENTRIES) {
              const oldestKey = memorySearchCache.keys().next().value;
              if (oldestKey) memorySearchCache.delete(oldestKey);
            }
            memorySearchCache.set(params.key, storedEntry);
            persistLruToStorage();
          }

          const latestFacets = getCachedFacetsForMode(params.onlyAvailable);
          return {
            ...json,
            families: json.families || latestFacets.families,
            brands: json.brands || latestFacets.brands,
          };
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Fall through to resilient local fallback
    }

    return fallbackLocalSearch(params);
  };

  const promise = runFetch().finally(() => {
    inflightSearches.delete(requestKey);
  });
  inflightSearches.set(requestKey, promise);
  return promise;
}
