import { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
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
  const [search, setSearch] = useState('');
  const [qty, setQty] = useState(1);

  const filteredAromas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return aromas
      .filter((a) => a.available)
      .filter((a) => {
        if (!q) return true;
        return (
          a.codigo.toLowerCase().includes(q) ||
          a.nombre.toLowerCase().includes(q) ||
          a.brand.toLowerCase().includes(q) ||
          a.familia.toLowerCase().includes(q)
        );
      });
  }, [aromas, search]);

  const openModal = (product: BodyCareProduct) => {
    setSelectedProduct(product);
    setSelectedAroma(null);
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <div className="max-w-2xl mb-8">
        <p className="text-xs uppercase tracking-[0.2em] text-[#97783f] font-medium mb-2">
          Línea Botánica Personalizable
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl text-[#111111] mb-2">
          Cuidado Corporal Orgánico
        </h2>
        <p className="text-sm text-[#66615a] leading-relaxed">
          Fórmulas nutritivas elaboradas para acompañar y prolongar la estela de tu fragancia favorita. Selecciona cualquier producto y perfúmalo con el aroma que prefieras.
        </p>
      </div>

      {activeProducts.length === 0 ? (
        <div className="bg-white border border-[#e8e2d8] rounded-xl p-12 text-center">
          <p className="text-sm text-[#66615a]">
            No hay productos de cuidado corporal activos en este momento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {activeProducts.map((product) => (
            <div
              key={product.id}
              className="group bg-white border border-[#e8e2d8] rounded-xl overflow-hidden flex flex-col justify-between transition-all hover:border-[#b8975a]"
            >
              <div>
                <div className="aspect-square w-full overflow-hidden bg-[#f3efe8]">
                  <SafeImage
                    src={product.image}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-5">
                  <h3 className="font-serif text-xl text-[#111111] font-medium mb-1">
                    {product.name}
                  </h3>
                  {product.description && (
                    <p className="text-xs text-[#66615a] leading-relaxed line-clamp-2 mb-3">
                      {product.description}
                    </p>
                  )}
                  <div className="text-base font-semibold text-[#97783f] tabular-nums">
                    {formatMXN(product.price)}
                  </div>
                </div>
              </div>
              <div className="px-5 pb-5">
                <button
                  type="button"
                  onClick={() => openModal(product)}
                  className="w-full py-2.5 px-4 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] transition-colors cursor-pointer"
                >
                  Elegir aroma
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Body Care Aroma Selection Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden border border-[#e8e2d8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e2d8]">
              <div>
                <h3 className="font-serif text-2xl text-[#111111]">Personalizar aroma</h3>
                <p className="text-xs text-[#66615a]">
                  {selectedProduct.name} · {formatMXN(selectedProduct.price)} c/u
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-full bg-[#f5f2ec] flex items-center justify-center text-[#111111] hover:bg-[#e8e2d8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {selectedAroma && (
                <div className="flex items-center justify-between gap-3 bg-[#111111] text-white rounded-xl px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[#d4b483]">
                      {selectedAroma.codigo} · {selectedAroma.brand}
                    </div>
                    <div className="text-sm font-medium truncate">{selectedAroma.nombre}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAroma(null)}
                    className="text-xs text-white/75 hover:text-white underline shrink-0 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-[#66615a] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar aroma por código, nombre o marca..."
                  className="w-full pl-10 pr-4 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-[#f0ebe2] border border-[#e8e2d8] rounded-xl">
                {filteredAromas.length === 0 ? (
                  <p className="p-4 text-xs text-[#66615a] text-center">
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
                        className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          active ? 'bg-[#fffdf8]' : 'hover:bg-[#fcfaf7]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#111111] truncate">
                            {a.nombre}
                          </div>
                          <div className="text-xs text-[#66615a]">
                            <span className="font-mono">{a.codigo}</span> · {a.brand} · {a.familia}
                          </div>
                        </div>
                        <span className="text-xs font-medium text-[#97783f] shrink-0">
                          {active ? 'Elegido ✓' : 'Elegir'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-sm font-medium text-[#111111]">Cantidad</span>
                <div className="inline-flex items-center border border-[#e8e2d8] rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 flex items-center justify-center hover:bg-[#f5f2ec] cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 text-center font-mono text-sm tabular-nums">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    className="w-9 h-9 flex items-center justify-center hover:bg-[#f5f2ec] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#e8e2d8] bg-[#fcfaf7] flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#66615a]">Total</div>
                <div className="font-serif text-2xl text-[#111111] tabular-nums">
                  {formatMXN(selectedProduct.price * qty)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-6 py-3 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] transition-colors flex items-center gap-2 cursor-pointer"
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
