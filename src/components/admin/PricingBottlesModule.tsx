import { useEffect, useState, type ChangeEvent } from 'react';
import { ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { CONCENTRATIONS, GENERATED_IMAGES } from '../../data/defaults';
import { compressImageFileToDataUrl, formatMXN } from '../../lib/pricing';
import {
  deleteBottleModel,
  saveBottleModel,
  saveStoreConfig,
} from '../../lib/storeService';
import type {
  BottleModel,
  BottleSize,
  ConcentrationKey,
  StoreConfig,
} from '../../types';
import { SafeImage } from '../SafeImage';

interface PricingBottlesModuleProps {
  config: StoreConfig;
  bottles: BottleModel[];
  onNotify: (msg: string) => void;
}

export function PricingBottlesModule({
  config,
  bottles,
  onNotify,
}: PricingBottlesModuleProps) {
  const [concPrices, setConcPrices] = useState(config.concPrices);
  const [feromonasPercent, setFeromonasPercent] = useState(
    Math.round(config.feromonasRate * 100)
  );
  const [savingPrices, setSavingPrices] = useState(false);

  const [sizeTab, setSizeTab] = useState<BottleSize>('30ml');
  const [editingBottle, setEditingBottle] = useState<BottleModel | null>(null);
  const [savingBottle, setSavingBottle] = useState(false);

  useEffect(() => {
    setConcPrices(config.concPrices);
    setFeromonasPercent(Math.round(config.feromonasRate * 100));
  }, [config]);

  const sizeBottles = bottles
    .filter((b) => b.size === sizeTab)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const handlePriceChange = (
    size: BottleSize,
    conc: ConcentrationKey,
    value: string
  ) => {
    const num = Math.max(0, Number(value) || 0);
    setConcPrices((prev) => ({
      ...prev,
      [size]: { ...prev[size], [conc]: num },
    }));
  };

  const handleSavePricing = async () => {
    setSavingPrices(true);
    try {
      await saveStoreConfig({
        ...config,
        concPrices,
        feromonasRate: Math.max(0, Math.min(100, feromonasPercent)) / 100,
      });
      onNotify('Matriz de precios y feromonas guardada');
    } catch (err) {
      console.error(err);
      onNotify('Error al guardar precios');
    } finally {
      setSavingPrices(false);
    }
  };

  const handleBottleImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingBottle) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 520, 0.78);
      setEditingBottle({ ...editingBottle, image: dataUrl });
      onNotify('Imagen optimizada y lista para guardar');
    } catch (err) {
      console.error(err);
      onNotify('No se pudo procesar la imagen');
    }
  };

  const handleSaveBottle = async () => {
    if (!editingBottle || !editingBottle.name.trim()) return;
    setSavingBottle(true);
    try {
      await saveBottleModel(editingBottle);
      onNotify('Frasco guardado correctamente');
      setEditingBottle(null);
    } catch (err) {
      console.error(err);
      onNotify('Error al guardar el frasco');
    } finally {
      setSavingBottle(false);
    }
  };

  const handleDeleteBottle = async (id: string) => {
    try {
      await deleteBottleModel(id);
      onNotify('Frasco eliminado');
      if (editingBottle?.id === id) setEditingBottle(null);
    } catch (err) {
      console.error(err);
      onNotify('Error al eliminar frasco');
    }
  };

  return (
    <div className="space-y-8">
      {/* Concentration Pricing Matrix */}
      <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
              Precios base por concentración
            </h2>
            <p className="text-xs text-[#5e5f6e] mt-0.5">
              Define el precio base en MXN para cada tamaño y concentración, más el porcentaje de feromonas.
            </p>
          </div>
          <button
            type="button"
            disabled={savingPrices}
            onClick={handleSavePricing}
            className="px-4 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingPrices ? 'Guardando...' : 'Guardar precios'}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#eeeef0] font-mono text-[11px] uppercase tracking-[0.06em] text-[#747686]">
                <th className="py-2.5 pr-4 font-medium">Concentración</th>
                <th className="py-2.5 px-4 font-medium">Precio base 30 ml</th>
                <th className="py-2.5 pl-4 font-medium">Precio base 100 ml</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeef0] text-sm">
              {CONCENTRATIONS.map((c) => (
                <tr key={c.key}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-[#131316]">{c.label}</div>
                    <div className="text-xs text-[#5e5f6e]">{c.desc}</div>
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={concPrices['30ml'][c.key]}
                      onChange={(e) => handlePriceChange('30ml', c.key, e.target.value)}
                      className="w-32 px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                    />
                  </td>
                  <td className="py-3 pl-4">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={concPrices['100ml'][c.key]}
                      onChange={(e) => handlePriceChange('100ml', c.key, e.target.value)}
                      className="w-32 px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 pt-5 border-t border-[#eeeef0] flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="text-xs font-medium text-[#131316]">
            Cargo adicional por Feromonas (%):
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={feromonasPercent}
            onChange={(e) => setFeromonasPercent(Number(e.target.value) || 0)}
            className="w-24 px-3 py-1.5 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
          />
          <span className="text-xs text-[#5e5f6e]">
            Se calcula sobre el precio base del perfume (actualmente +{feromonasPercent}%).
          </span>
        </div>
      </section>

      {/* Bottle Models Manager */}
      <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
              Modelos de frasco e imágenes
            </h2>
            <p className="text-xs text-[#5e5f6e] mt-0.5">
              Edita el nombre, cargo adicional, disponibilidad e imagen de cada frasco.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 bg-[#f7f7f8] rounded-[8px] border border-[#d9d9de]/80">
              {(['30ml', '100ml'] as BottleSize[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSizeTab(s)}
                  className={`px-3 py-1 rounded-[6px] text-xs font-medium cursor-pointer transition-colors ${
                    sizeTab === s ? 'bg-[#131316] text-white' : 'text-[#5e5f6e] hover:text-[#131316]'
                  }`}
                >
                  {s === '30ml' ? '30 ml' : '100 ml'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingBottle({
                  id: `${sizeTab.replace('ml', '')}-${Date.now().toString(36)}`,
                  size: sizeTab,
                  name: `Nuevo Frasco ${sizeTab}`,
                  extra: 0,
                  image: GENERATED_IMAGES.bottleClassic,
                  active: true,
                  sortOrder: sizeBottles.length + 1,
                })
              }
              className="px-3.5 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo frasco</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sizeBottles.map((b) => (
            <div
              key={b.id}
              className={`border rounded-[12px] p-4 flex flex-col justify-between transition-colors ${
                b.active
                  ? 'border-[#d9d9de]/80 bg-[#f7f7f8]/70 hover:bg-[#f7f7f8]'
                  : 'border-[#eeeef0] bg-[#f7f7f8]/40 opacity-65'
              }`}
            >
              <div className="flex gap-3">
                <div className="w-16 h-16 rounded-[8px] overflow-hidden bg-white border border-[#eeeef0] shrink-0">
                  <SafeImage src={b.image} alt={b.name} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#131316] truncate">{b.name}</div>
                  <div className="text-xs text-[#6c47ff] font-mono font-semibold tabular-nums mt-0.5">
                    Extra: +{formatMXN(b.extra)}
                  </div>
                  <div className="text-[11px] text-[#747686] mt-1 font-mono">
                    Orden #{b.sortOrder} · {b.active ? 'Activo' : 'Oculto'}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#eeeef0]">
                <button
                  type="button"
                  onClick={() => setEditingBottle(b)}
                  className="text-xs font-medium text-[#131316] hover:text-[#6c47ff] cursor-pointer transition-colors"
                >
                  Editar frasco e imagen
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBottle(b.id)}
                  aria-label="Eliminar frasco"
                  className="p-1 rounded-[6px] text-[#747686] hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Edit Bottle Modal */}
      {editingBottle && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setEditingBottle(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-modal overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#eeeef0]">
              <h3 className="text-lg font-bold text-[#131316] tracking-[-0.015em]">
                Editar frasco ({editingBottle.size})
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-[12px] overflow-hidden bg-[#f7f7f8] border border-[#d9d9de]/80 shrink-0">
                  <SafeImage
                    src={editingBottle.image}
                    alt={editingBottle.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline cursor-pointer hover:bg-[#f7f7f8] transition-colors">
                    <ImagePlus className="w-3.5 h-3.5 text-[#6c47ff]" />
                    <span>Subir foto del dispositivo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBottleImageFile}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-[#747686]">
                    Se optimiza automáticamente para carga rápida en la nube.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  URL de imagen
                </label>
                <input
                  type="text"
                  value={editingBottle.image}
                  onChange={(e) =>
                    setEditingBottle({ ...editingBottle, image: e.target.value })
                  }
                  placeholder="https://... o imagen subida"
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs font-mono text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  Nombre del frasco
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={editingBottle.name}
                  onChange={(e) =>
                    setEditingBottle({ ...editingBottle, name: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1">
                    Costo extra (MXN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingBottle.extra}
                    onChange={(e) =>
                      setEditingBottle({
                        ...editingBottle,
                        extra: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm font-mono tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1">Orden</label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={editingBottle.sortOrder}
                    onChange={(e) =>
                      setEditingBottle({
                        ...editingBottle,
                        sortOrder: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm font-mono tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#131316] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingBottle.active}
                  onChange={(e) =>
                    setEditingBottle({ ...editingBottle, active: e.target.checked })
                  }
                  className="rounded accent-[#6c47ff]"
                />
                <span>Visible en la tienda</span>
              </label>
            </div>

            <div className="px-6 py-4 border-t border-[#eeeef0] bg-[#f7f7f8]/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBottle(null)}
                className="px-4 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#5e5f6e] hover:text-[#131316] shadow-clerk-outline cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingBottle}
                onClick={handleSaveBottle}
                className="px-5 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
              >
                {savingBottle ? 'Guardando...' : 'Guardar frasco'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
