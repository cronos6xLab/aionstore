import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { GENERATED_IMAGES } from '../../data/defaults';
import { compressImageFileToDataUrl, formatMXN } from '../../lib/pricing';
import {
  deleteBodyCareProduct,
  deletePromoCode,
  saveBodyCareProduct,
  savePromoCode,
  saveStoreConfig,
} from '../../lib/storeService';
import type {
  BodyCareProduct,
  BottleSize,
  PromoCode,
  StoreConfig,
} from '../../types';
import { SafeImage } from '../SafeImage';

interface BodyCarePromosModuleProps {
  config: StoreConfig;
  bodyCare: BodyCareProduct[];
  promoCodes: PromoCode[];
  onNotify: (msg: string) => void;
}

export function BodyCarePromosModule({
  config,
  bodyCare,
  promoCodes,
  onNotify,
}: BodyCarePromosModuleProps) {
  const [subTab, setSubTab] = useState<'bodycare' | 'packages' | 'coupons'>('bodycare');

  // Body care edit state
  const [editingProduct, setEditingProduct] = useState<BodyCareProduct | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // Packages edit state
  const [packages, setPackages] = useState(config.packages);
  const [savingPackages, setSavingPackages] = useState(false);

  // Coupon create state
  const [newCode, setNewCode] = useState('');
  const [newDiscount, setNewDiscount] = useState(10);
  const [newType, setNewType] = useState<'percent' | 'fixed'>('percent');
  const [newDesc, setNewDesc] = useState('10% de descuento');
  const [savingCoupon, setSavingCoupon] = useState(false);

  useEffect(() => {
    setPackages(config.packages);
  }, [config]);

  const handleProductImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProduct) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 520, 0.78);
      setEditingProduct({ ...editingProduct, image: dataUrl });
      onNotify('Imagen optimizada correctamente');
    } catch {
      onNotify('No se pudo procesar la imagen');
    }
  };

  const handleSaveProduct = async () => {
    if (!editingProduct || !editingProduct.name.trim()) return;
    setSavingProduct(true);
    try {
      await saveBodyCareProduct(editingProduct);
      onNotify('Producto de cuidado corporal guardado');
      setEditingProduct(null);
    } catch (err) {
      console.error(err);
      onNotify('Error al guardar producto');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteBodyCareProduct(id);
      onNotify('Producto eliminado');
    } catch {
      onNotify('Error al eliminar producto');
    }
  };

  const handleSavePackages = async () => {
    setSavingPackages(true);
    try {
      await saveStoreConfig({ ...config, packages });
      onNotify('Reglas de paquetes actualizadas');
    } catch {
      onNotify('Error al guardar paquetes');
    } finally {
      setSavingPackages(false);
    }
  };

  const handleCreateCoupon = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCode.trim()) return;
    setSavingCoupon(true);
    try {
      await savePromoCode({
        id: newCode.trim().toUpperCase(),
        code: newCode.trim().toUpperCase(),
        discount: newDiscount,
        type: newType,
        description:
          newDesc.trim() ||
          (newType === 'percent' ? `${newDiscount}% de descuento` : `$${newDiscount} MXN de descuento`),
        active: true,
      });
      setNewCode('');
      setNewDiscount(10);
      setNewDesc('10% de descuento');
      onNotify('Cupón guardado en la nube');
    } catch (err) {
      console.error(err);
      onNotify('Verifica el formato del código (solo letras, números y guiones)');
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCoupon = async (coupon: PromoCode) => {
    try {
      await savePromoCode({ ...coupon, active: !coupon.active });
      onNotify(`Cupón ${coupon.code}: ${!coupon.active ? 'Activo' : 'Inactivo'}`);
    } catch {
      onNotify('No se pudo cambiar el estado del cupón');
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    try {
      await deletePromoCode(id);
      onNotify('Cupón eliminado');
    } catch {
      onNotify('Error al eliminar cupón');
    }
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex p-1 bg-white border border-[#d9d9de]/80 rounded-[8px] shadow-clerk-outline">
        {[
          { id: 'bodycare' as const, label: 'Cuidado Corporal' },
          { id: 'packages' as const, label: 'Paquetes Promocionales' },
          { id: 'coupons' as const, label: 'Códigos de Descuento' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-[6px] text-xs font-medium cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-[#131316] text-white'
                : 'text-[#5e5f6e] hover:text-[#131316]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUBTAB 1: BODY CARE */}
      {subTab === 'bodycare' && (
        <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
                Cuidado Corporal
              </h2>
              <p className="text-xs text-[#5e5f6e] mt-0.5">
                Ajusta precios, descripciones e imágenes de tu línea orgánica personalizable.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingProduct({
                  id: `bc_${Date.now().toString(36)}`,
                  name: '',
                  description: '',
                  price: 129,
                  image: GENERATED_IMAGES.bodyCream,
                  active: true,
                  sortOrder: bodyCare.length + 1,
                })
              }
              className="px-4 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo producto</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {bodyCare.map((p) => (
              <div
                key={p.id}
                className={`border rounded-[12px] p-4 flex flex-col justify-between transition-colors ${
                  p.active
                    ? 'border-[#d9d9de]/80 bg-[#f7f7f8]/70 hover:bg-[#f7f7f8]'
                    : 'border-[#eeeef0] bg-[#f7f7f8]/40 opacity-65'
                }`}
              >
                <div className="flex gap-3">
                  <div className="w-16 h-16 rounded-[8px] overflow-hidden bg-white border border-[#eeeef0] shrink-0">
                    <SafeImage src={p.image} alt={p.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#131316] truncate">{p.name}</div>
                    <div className="text-sm font-mono font-semibold text-[#6c47ff] tabular-nums mt-0.5">
                      {formatMXN(p.price)}
                    </div>
                    <div className="text-[11px] text-[#747686] mt-0.5">
                      {p.active ? 'Visible en tienda' : 'Oculto'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#eeeef0]">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(p)}
                    className="text-xs font-medium text-[#131316] hover:text-[#6c47ff] cursor-pointer transition-colors"
                  >
                    Editar producto
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    aria-label="Eliminar producto"
                    className="p-1 rounded-[6px] text-[#747686] hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SUBTAB 2: PACKAGES */}
      {subTab === 'packages' && (
        <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
                Paquetes Promocionales
              </h2>
              <p className="text-xs text-[#5e5f6e] mt-0.5">
                Configura las promociones de volumen disponibles para 30 ml y 100 ml.
              </p>
            </div>
            <button
              type="button"
              disabled={savingPackages}
              onClick={handleSavePackages}
              className="px-4 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingPackages ? 'Guardando...' : 'Guardar paquetes'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['30ml', '100ml'] as BottleSize[]).map((size) => {
              const pkg = packages[size];
              return (
                <div
                  key={size}
                  className="border border-[#d9d9de]/80 rounded-[12px] p-5 bg-[#f7f7f8]/70 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#131316] tracking-[-0.015em]">
                      Paquete {size === '30ml' ? '30 ml' : '100 ml'}
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#131316] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pkg.active}
                        onChange={(e) =>
                          setPackages({
                            ...packages,
                            [size]: { ...pkg, active: e.target.checked },
                          })
                        }
                        className="rounded accent-[#6c47ff]"
                      />
                      <span>Activo</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#131316] mb-1">
                        Llevas (unidades)
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={20}
                        value={pkg.required}
                        onChange={(e) =>
                          setPackages({
                            ...packages,
                            [size]: {
                              ...pkg,
                              required: Math.max(2, Number(e.target.value) || 2),
                            },
                          })
                        }
                        className="w-full px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#131316] mb-1">
                        Pagas (unidades)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={pkg.payFor}
                        onChange={(e) =>
                          setPackages({
                            ...packages,
                            [size]: {
                              ...pkg,
                              payFor: Math.max(1, Number(e.target.value) || 1),
                            },
                          })
                        }
                        className="w-full px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#131316] mb-1">
                      Etiqueta promocional
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={pkg.badge}
                      onChange={(e) =>
                        setPackages({
                          ...packages,
                          [size]: { ...pkg, badge: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 transition-colors"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#131316] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pkg.freeShipping}
                      onChange={(e) =>
                        setPackages({
                          ...packages,
                          [size]: { ...pkg, freeShipping: e.target.checked },
                        })
                      }
                      className="rounded accent-[#6c47ff]"
                    />
                    <span>Incluye envío gratis automáticamente</span>
                  </label>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SUBTAB 3: PROMO CODES */}
      {subTab === 'coupons' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateCoupon}
            className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6"
          >
            <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em] mb-4">
              Crear o actualizar código promocional
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">Código *</label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="VERANO15"
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm uppercase text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">Tipo</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as 'percent' | 'fixed')}
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                >
                  <option value="percent">Porcentaje (%)</option>
                  <option value="fixed">Monto fijo ($ MXN)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">Valor *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={newType === 'percent' ? 100 : 50000}
                  value={newDiscount}
                  onChange={(e) => setNewDiscount(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="10% de descuento"
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingCoupon}
                className="px-5 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
              >
                {savingCoupon ? 'Guardando...' : 'Guardar cupón'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#eeeef0] bg-[#f7f7f8]/80 font-mono text-[11px] uppercase tracking-[0.06em] text-[#747686]">
                    <th className="py-3 px-4 font-medium">Código</th>
                    <th className="py-3 px-4 font-medium">Descuento</th>
                    <th className="py-3 px-4 font-medium">Descripción</th>
                    <th className="py-3 px-4 font-medium">Estado</th>
                    <th className="py-3 px-4 font-medium text-right">Eliminar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eeeef0] text-sm">
                  {promoCodes.map((c) => (
                    <tr key={c.id} className="hover:bg-[#f7f7f8]/60 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#131316]">
                        {c.code}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#6c47ff] tabular-nums">
                        {c.type === 'percent' ? `${c.discount}%` : formatMXN(c.discount)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5e5f6e]">{c.description}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c)}
                          className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border cursor-pointer transition-colors ${
                            c.active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70'
                              : 'bg-[#f7f7f8] text-[#5e5f6e] border-[#d9d9de] hover:bg-[#eeeef0]'
                          }`}
                        >
                          {c.active ? 'Activo' : 'Inactivo'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.id)}
                          aria-label="Eliminar cupón"
                          className="p-1.5 rounded-[6px] text-[#747686] hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Body Care Edit Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setEditingProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-modal overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#eeeef0]">
              <h3 className="text-lg font-bold text-[#131316] tracking-[-0.015em]">
                Producto corporal
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-[12px] overflow-hidden bg-[#f7f7f8] border border-[#d9d9de]/80 shrink-0">
                  <SafeImage
                    src={editingProduct.image}
                    alt={editingProduct.name || 'Producto'}
                    className="w-full h-full object-cover"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline cursor-pointer hover:bg-[#f7f7f8] transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#6c47ff]" />
                  <span>Subir foto</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleProductImageFile}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  URL de imagen
                </label>
                <input
                  type="text"
                  value={editingProduct.image}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, image: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs font-mono text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">Nombre *</label>
                <input
                  type="text"
                  maxLength={120}
                  value={editingProduct.name}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, name: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  Descripción
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white resize-none transition-colors"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1">
                    Precio (MXN) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        price: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1">Orden</label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.sortOrder}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        sortOrder: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#131316] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.active}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, active: e.target.checked })
                  }
                  className="rounded accent-[#6c47ff]"
                />
                <span>Visible en tienda</span>
              </label>
            </div>
            <div className="px-6 py-4 border-t border-[#eeeef0] bg-[#f7f7f8]/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#5e5f6e] hover:text-[#131316] shadow-clerk-outline cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingProduct}
                onClick={handleSaveProduct}
                className="px-5 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
              >
                {savingProduct ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
