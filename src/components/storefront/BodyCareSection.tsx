import { useMemo, useState } from 'react';
import { Check, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { formatMXN } from '../../lib/pricing';
import type { Aroma, BodyCareProduct, CartItem } from '../../types';
import { SafeImage } from '../SafeImage';

interface BodyCareSectionProps {
  products: BodyCareProduct[];
  aromas: Aroma[];
  onAddToCart: (item: CartItem) => void;
  onNotify: (msg: string) => void;
}

export function BodyCareSection({
  products,
  aromas,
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
  const [search, setSearch] = useState('');
  const [qty, setQty] = useState(1);

  const families = useMemo(() => {
    const unique = Array.from(
      new Set(aromas.filter((a) => a.available).map((a) => a.familia).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'es'));
    return ['Todos', ...unique];
  }, [aromas]);

  const filteredAromas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return aromas
      .filter((a) => a.available)
      .filter((a) => {
        if (selectedFamily !== 'Todos' && a.familia !== selectedFamily) return false;
        if (!q) return true;
        return (
          a.codigo.toLowerCase().includes(q) ||
          a.nombre.toLowerCase().includes(q) ||
          a.brand.toLowerCase().includes(q) ||
          a.familia.toLowerCase().includes(q)
        );
      });
  }, [aromas, search, selectedFamily]);

  const openModal = (product: BodyCareProduct) => {
    setSelectedProduct(product);
    setSelectedAroma(null);
    setSelectedFamily('Todos');
    setSearch('');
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
      <div className="bg-clerk-hero-halo pt-8 lg:pt-14 pb-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <span className="inline-block text-xs font-medium text-[#6c47ff] bg-[#eeeef0] px-2.5 py-1 rounded-full mb-3">
              Línea Botánica Personalizable
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold text-[#131316] tracking-[-0.035em] leading-[1.05] mb-3">
              Cuidado Corporal Orgánico
            </h1>
            <p className="text-base text-[#5e5f6e] leading-relaxed">
              Fórmulas nutritivas diseñadas para prolongar la estela de tu fragancia favorita. Toca cualquier producto para perfumarlo con el aroma que elijas.
            </p>
          </div>

          {activeProducts.length === 0 ? (
            <div className="bg-white rounded-[16px] shadow-clerk-card p-12 text-center">
              <p className="text-sm text-[#5e5f6e]">
                No hay productos de cuidado corporal activos en este momento.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {activeProducts.map((product) => (
                <div
                  key={product.id}
                  onClick={() => openModal(product)}
                  className="group bg-white rounded-[16px] shadow-clerk-card overflow-hidden flex flex-col justify-between transition-all hover:shadow-clerk-deep active:scale-[0.99] cursor-pointer"
                >
                  <div>
                    <div className="aspect-square w-full overflow-hidden bg-[#f7f7f8]">
                      <SafeImage
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4">
                      <h3 className="text-base font-semibold text-[#131316] tracking-[-0.015em] leading-snug mb-1 line-clamp-2">
                        {product.name}
                      </h3>
                      {product.description && (
                        <p className="text-[13px] text-[#5e5f6e] leading-snug line-clamp-2 mb-3">
                          {product.description}
                        </p>
                      )}
                      <div className="text-base font-bold text-[#131316] tabular-nums">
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
                      className="w-full min-h-[40px] py-2 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet transition-colors cursor-pointer"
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

      {/* Body Care Aroma Selection Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-[16px] sm:rounded-[16px] max-h-[92dvh] flex flex-col overflow-hidden shadow-clerk-modal border border-[#d9d9de]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-[#d9d9de]" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#d9d9de]">
              <div className="min-w-0 pr-3">
                <h3 className="text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                  Personalizar aroma
                </h3>
                <p className="text-xs text-[#5e5f6e] truncate mt-0.5">
                  {selectedProduct.name} · {formatMXN(selectedProduct.price)} c/u
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] hover:border-[#9394a1] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {selectedAroma && (
                <div className="flex items-center justify-between gap-3 bg-[#212126] text-white rounded-[12px] shadow-clerk-dark px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono tracking-[0.06em] text-[#5de3ff]">
                      {selectedAroma.codigo} · {selectedAroma.brand}
                    </div>
                    <div className="text-sm font-semibold truncate">{selectedAroma.nombre}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAroma(null)}
                    className="text-xs font-medium text-[#9394a1] hover:text-white underline shrink-0 py-1 px-2 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-[#747686] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar aroma por código, nombre o marca..."
                  className="w-full min-h-[42px] pl-9 pr-9 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#747686] hover:text-[#131316] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {families.map((fam) => {
                  const active = selectedFamily === fam;
                  return (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => setSelectedFamily(fam)}
                      className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#212126] text-white'
                          : 'bg-[#eeeef0] text-[#5e5f6e] hover:text-[#131316]'
                      }`}
                    >
                      {fam}
                    </button>
                  );
                })}
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-[#eeeef0] border border-[#d9d9de] rounded-[8px] bg-white">
                {filteredAromas.length === 0 ? (
                  <p className="p-4 text-sm text-[#5e5f6e] text-center">
                    Sin resultados para tu búsqueda.
                  </p>
                ) : (
                  filteredAromas.map((a) => {
                    const active = selectedAroma?.codigo === a.codigo;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedAroma(a)}
                        className={`w-full min-h-[54px] px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          active ? 'bg-[#6c47ff]/8' : 'hover:bg-[#f7f7f8]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#131316] truncate">
                            {a.nombre}
                          </div>
                          <div className="text-xs text-[#5e5f6e] truncate">
                            <span className="font-mono text-[#6c47ff]">{a.codigo}</span> · {a.brand} · {a.familia}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#6c47ff] shrink-0 inline-flex items-center gap-1">
                          {active ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Elegido</span>
                            </>
                          ) : (
                            'Elegir'
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-medium text-[#131316]">Cantidad</span>
                <div className="inline-flex items-center border border-[#d9d9de] rounded-[6px] overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Reducir cantidad"
                    className="w-10 h-10 flex items-center justify-center text-[#131316] hover:bg-[#f7f7f8] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center font-mono text-sm text-[#131316] tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    aria-label="Aumentar cantidad"
                    className="w-10 h-10 flex items-center justify-center text-[#131316] hover:bg-[#f7f7f8] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#d9d9de] bg-[#f7f7f8] flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#5e5f6e]">Total</div>
                <div className="text-2xl font-bold text-[#131316] tabular-nums tracking-[-0.02em]">
                  {formatMXN(selectedProduct.price * qty)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[44px] px-5 py-2.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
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
