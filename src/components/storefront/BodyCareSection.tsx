import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Loader2, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import {
  searchAromasOnDemand,
  type AromaFacetStat,
} from '../../lib/aromaSearchCache';
import { formatMXN } from '../../lib/pricing';
import type { Aroma, BodyCareProduct, CartItem } from '../../types';
import { SafeImage } from '../SafeImage';

interface BodyCareSectionProps {
  products: BodyCareProduct[];
  productsLoaded?: boolean;
  onAddToCart: (item: CartItem) => void;
  onNotify: (msg: string) => void;
}

function getFamilyDotColor(family: string): string {
  const f = family.toLowerCase();
  if (f.includes('amader') || f.includes('madera') || f.includes('cuero')) return 'bg-[#9A6B32]';
  if (f.includes('dulce') || f.includes('gourmand') || f.includes('vainilla') || f.includes('frutal')) return 'bg-[#B55B6A]';
  if (f.includes('cítric') || f.includes('citric') || f.includes('fresc') || f.includes('acuát') || f.includes('acuat') || f.includes('aromát')) return 'bg-[#4E7E8A]';
  if (f.includes('floral') || f.includes('rosa')) return 'bg-[#8E5B7D]';
  if (f.includes('oriental') || f.includes('ámbar') || f.includes('ambar') || f.includes('especi')) return 'bg-[#7A5434]';
  return 'bg-[#6F685F]';
}

export function BodyCareSection({
  products,
  productsLoaded = true,
  onAddToCart,
  onNotify,
}: BodyCareSectionProps) {
  const activeProducts = useMemo(
    () => products.filter((p) => p.active).sort((a, b) => a.sortOrder - b.sortOrder),
    [products]
  );

  const [selectedProduct, setSelectedProduct] = useState<BodyCareProduct | null>(null);
  const [selectedAroma, setSelectedAroma] = useState<Aroma | null>(null);
  const [selectedFamily, setSelectedFamily] = useState<string>('Todos');
  const [selectedBrand, setSelectedBrand] = useState<string>('Todas');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filteredAromas, setFilteredAromas] = useState<Aroma[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [aromasLoading, setAromasLoading] = useState(false);
  const [aromasHasLoaded, setAromasHasLoaded] = useState(false);
  const [familyStats, setFamilyStats] = useState<AromaFacetStat[]>([
    { name: 'Todos', count: 0 },
  ]);
  const [brandStats, setBrandStats] = useState<AromaFacetStat[]>([
    { name: 'Todas', count: 0 },
  ]);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearch(trimmed);
    }, trimmed ? 240 : 0);
    return () => window.clearTimeout(timer);
  }, [search, debouncedSearch]);

  // Only query aromas when the modal is actually opened
  useEffect(() => {
    if (!selectedProduct) return;
    const controller = new AbortController();
    let active = true;
    setAromasLoading(true);

    searchAromasOnDemand(
      {
        q: debouncedSearch,
        familia: selectedFamily,
        brand: selectedBrand,
        onlyAvailable: true,
        includeFacets: true,
        page,
        limit: 24,
      },
      controller.signal
    )
      .then((res) => {
        if (!active) return;
        setFilteredAromas((prev) => {
          if (page <= 1) return res.items;
          const seen = new Set(prev.map((a) => a.id || a.codigo));
          const merged = [...prev];
          for (const item of res.items) {
            const key = item.id || item.codigo;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
            }
          }
          return merged;
        });
        setTotalMatches(res.totalMatches);
        setHasMore(res.hasMore);
        if (res.families && res.families.length > 0) {
          setFamilyStats(res.families);
        }
        if (res.brands && res.brands.length > 0) {
          setBrandStats(res.brands);
        }
        setAromasHasLoaded(true);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      })
      .finally(() => {
        if (active) setAromasLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedProduct, debouncedSearch, selectedFamily, selectedBrand, page]);

  const openModal = (product: BodyCareProduct) => {
    setSelectedProduct(product);
    setSelectedAroma(null);
    setSelectedFamily('Todos');
    setSelectedBrand('Todas');
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
    setQty(1);
  };

  const handleConfirm = () => {
    if (!selectedProduct) return;
    if (!selectedAroma) {
      onNotify('Selecciona un aroma para personalizar este producto');
      return;
    }
    onAddToCart({
      id: `bc_${selectedProduct.id}_${selectedAroma.codigo}_${Date.now()}`,
      type: 'bodycare',
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      productImage: selectedProduct.image,
      aromaCodigo: selectedAroma.codigo,
      aromaNombre: selectedAroma.nombre,
      quantity: qty,
      unitPrice: selectedProduct.price,
      total: selectedProduct.price * qty,
    });
    setSelectedProduct(null);
  };

  return (
    <div className="relative overflow-x-clip">
      <div className="bg-atelier-halo pt-8 lg:pt-14 pb-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8C6A3B] mb-2.5">
              Línea Botánica Personalizable
            </div>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#161412] tracking-[-0.015em] leading-[1.06] mb-3">
              Cuidado Corporal Orgánico
            </h1>
            <p className="text-base text-[#555555] leading-relaxed">
              Fórmulas nutritivas diseñadas para prolongar la estela de tu fragancia favorita. Elige cualquier producto y perfúmalo con el aroma de tu elección.
            </p>
          </div>

          {activeProducts.length === 0 ? (
            <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-boutique-card p-12 text-center">
              <p className="text-sm text-[#555555]">
                No hay productos de cuidado corporal activos en este momento.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {activeProducts.map((product) => (
                <div
                  key={product.id}
                  onClick={() => openModal(product)}
                  className="group bg-white rounded-[16px] border border-[#E5E5E5] shadow-boutique-card overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-boutique-deep active:scale-[0.99] cursor-pointer"
                >
                  <div>
                    <div className="aspect-square w-full overflow-hidden bg-[#F5F5F5]">
                      {productsLoaded ? (
                        <SafeImage
                          src={product.image}
                          cacheKey={product.updatedAt}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div
                          className="w-full h-full bg-[#EFEFEF] animate-pulse"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="text-base font-semibold text-[#161412] tracking-[-0.01em] leading-snug mb-1 line-clamp-2">
                        {product.name}
                      </h3>
                      {product.description && (
                        <p className="text-[13px] text-[#555555] leading-snug line-clamp-2 mb-3">
                          {product.description}
                        </p>
                      )}
                      <div className="text-base font-bold text-[#161412] tabular-nums">
                        {formatMXN(product.price)}
                      </div>
                    </div>
                  </div>
                  <div className="px-4 pb-4">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(product);
                      }}
                      className="w-full min-h-[40px] py-2 px-4 bg-[#161412] hover:bg-[#2B2621] text-white text-sm font-medium rounded-[8px] transition-colors cursor-pointer"
                    >
                      Elegir aroma
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Unified Body Care Aroma Selection Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-white w-full sm:max-w-xl rounded-t-[18px] sm:rounded-[18px] max-h-[92dvh] flex flex-col overflow-hidden shadow-boutique-modal border border-[#E5E5E5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-[#D4D4D4]" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#E5E5E5]">
              <div className="min-w-0 pr-3">
                <h3 className="font-serif text-2xl font-semibold text-[#161412] leading-tight">
                  Personalizar aroma
                </h3>
                <p className="text-xs text-[#555555] truncate mt-0.5">
                  {selectedProduct.name} · {formatMXN(selectedProduct.price)} c/u
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-[8px] border border-[#E5E5E5] text-[#555555] hover:text-[#161412] hover:border-[#BDBDBD] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {selectedAroma && (
                <div className="flex items-center justify-between gap-3 bg-[#1B1815] bg-atelier-dark-radial text-white rounded-[12px] shadow-boutique-dark px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#D4B47A] uppercase tracking-[0.06em]">
                      {selectedAroma.brand}
                    </div>
                    <div className="text-sm font-semibold truncate">{selectedAroma.nombre}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAroma(null)}
                    className="text-xs font-medium text-[#C5C5C5] hover:text-white underline shrink-0 py-1 px-2 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              )}

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#8C6A3B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar aroma por nombre, casa o familia..."
                  className="w-full min-h-[44px] pl-10 pr-9 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setPage(1);
                    }}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#737373] hover:text-[#161412] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Unified Family + Brand Dropdowns (matching Perfumes) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <select
                    aria-label="Filtrar por familia olfativa"
                    value={selectedFamily}
                    onChange={(e) => {
                      setPage(1);
                      setSelectedFamily(e.target.value);
                    }}
                    className="w-full min-h-[40px] appearance-none pl-3 pr-8 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-xs sm:text-sm font-medium text-[#161412] focus:outline-none focus:border-[#8C6A3B] focus:bg-white cursor-pointer"
                  >
                    {familyStats.map((fam) => (
                      <option key={fam.name} value={fam.name}>
                        {fam.name === 'Todos'
                          ? `Todas las familias (${fam.count})`
                          : `${fam.name} (${fam.count})`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#737373] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <select
                    aria-label="Filtrar por casa de inspiración"
                    value={selectedBrand}
                    onChange={(e) => {
                      setPage(1);
                      setSelectedBrand(e.target.value);
                    }}
                    className="w-full min-h-[40px] appearance-none pl-3 pr-8 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-xs sm:text-sm font-medium text-[#161412] focus:outline-none focus:border-[#8C6A3B] focus:bg-white cursor-pointer"
                  >
                    {brandStats.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.name === 'Todas'
                          ? `Todas las casas (${b.count})`
                          : `${b.name} (${b.count})`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#737373] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* 2-Column Aroma Grid (matching Step 2 of Perfumes) */}
              <div className="max-h-64 overflow-y-auto pr-0.5 space-y-2.5">
                {aromasLoading && !aromasHasLoaded && filteredAromas.length === 0 ? (
                  <div className="grid grid-cols-2 gap-2" aria-busy="true">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-24 rounded-[10px] border border-[#EFEFEF] bg-[#F7F7F7] animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredAromas.length === 0 ? (
                  <p className="p-6 text-sm text-[#555555] text-center border border-dashed border-[#E5E5E5] rounded-[10px] bg-[#F7F7F7]">
                    Sin resultados para tu búsqueda.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {filteredAromas.map((a) => {
                        const active = selectedAroma?.codigo === a.codigo;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setSelectedAroma(a)}
                            className={`p-3 rounded-[10px] border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                              active
                                ? 'bg-[#FAFAFA] border-[#8C6A3B] ring-1 ring-[#8C6A3B]/25'
                                : 'bg-white border-[#E5E5E5] hover:border-[#BDBDBD]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px] text-[#737373] mb-0.5">
                                <span
                                  className={`w-2 h-2 rounded-full ${getFamilyDotColor(a.familia)} shrink-0`}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{a.familia || 'Perfumería'}</span>
                              </div>
                              <div className="text-[13px] font-semibold text-[#161412] leading-snug line-clamp-2">
                                {a.nombre}
                              </div>
                              <div className="text-[11px] font-medium text-[#8C6A3B] truncate mt-0.5">
                                {a.brand}
                              </div>
                            </div>
                            <div className="text-[11px] font-semibold text-[#8C6A3B] inline-flex items-center gap-1">
                              {active ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Elegido</span>
                                </>
                              ) : (
                                <span className="text-[#555555] font-medium">Seleccionar</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {hasMore && (
                      <div className="pt-1 text-center">
                        <button
                          type="button"
                          disabled={aromasLoading}
                          onClick={() => setPage((p) => p + 1)}
                          className="min-h-[36px] px-4 py-1.5 bg-[#F7F7F7] hover:bg-[#EFEFEF] border border-[#E5E5E5] text-[#161412] text-xs font-medium rounded-[8px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {aromasLoading && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8C6A3B]" />
                          )}
                          <span>
                            Cargar más ({filteredAromas.length} de {totalMatches})
                          </span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#EFEFEF]">
                <span className="text-sm font-medium text-[#161412]">Cantidad</span>
                <div className="inline-flex items-center border border-[#E5E5E5] rounded-[8px] overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Reducir cantidad"
                    className="w-10 h-10 flex items-center justify-center text-[#161412] hover:bg-[#F7F7F7] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold text-[#161412] tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    aria-label="Aumentar cantidad"
                    className="w-10 h-10 flex items-center justify-center text-[#161412] hover:bg-[#F7F7F7] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#E5E5E5] bg-[#F7F7F7] flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#555555]">Total</div>
                <div className="text-2xl font-bold text-[#161412] tabular-nums tracking-[-0.02em]">
                  {formatMXN(selectedProduct.price * qty)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[44px] px-5 py-2.5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Añadir al carrito</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
