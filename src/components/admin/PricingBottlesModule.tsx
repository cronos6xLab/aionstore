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
      <section className="bg-white border border-[#e8e2d8] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-serif text-2xl text-[#111111]">
              Precios base por concentración
            </h2>
            <p className="text-xs text-[#66615a]">
              Define el precio base en MXN para cada tamaño y concentración, más el porcentaje de feromonas.
            </p>
          </div>
          <button
            type="button"
            disabled={savingPrices}
            onClick={handleSavePricing}
            className="px-4 py-2 bg-[#111111] text-white text-xs font-medium rounded-lg hover:bg-[#2a2a2a] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingPrices ? 'Guardando...' : 'Guardar precios'}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e8e2d8] text-[11px] uppercase tracking-wider text-[#66615a]">
                <th className="py-2.5 pr-4 font-medium">Concentración</th>
                <th className="py-2.5 px-4 font-medium">Precio base 30 ml</th>
                <th className="py-2.5 pl-4 font-medium">Precio base 100 ml</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ebe2] text-sm">
              {CONCENTRATIONS.map((c) => (
                <tr key={c.key}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-[#111111]">{c.label}</div>
                    <div className="text-xs text-[#66615a]">{c.desc}</div>
                  </td>
                  <td className="py-3 px-4">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={concPrices['30ml'][c.key]}
                      onChange={(e) => handlePriceChange('30ml', c.key, e.target.value)}
                      className="w-32 px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                    />
                  </td>
                  <td className="py-3 pl-4">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={concPrices['100ml'][c.key]}
                      onChange={(e) => handlePriceChange('100ml', c.key, e.target.value)}
                      className="w-32 px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 pt-5 border-t border-[#f0ebe2] flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="text-xs font-medium text-[#111111]">
            Cargo adicional por Feromonas (%):
          </label>
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={feromonasPercent}
            onChange={(e) => setFeromonasPercent(Number(e.target.value) || 0)}
            className="w-24 px-3 py-1.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-sm tabular-nums"
          />
          <span className="text-xs text-[#66615a]">
            Se calcula sobre el precio base del perfume (actualmente +{feromonasPercent}%).
          </span>
        </div>
      </section>

      {/* Bottle Models Manager */}
      <section className="bg-white border border-[#e8e2d8] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="font-serif text-2xl text-[#111111]">
              Modelos de frasco e imágenes
            </h2>
            <p className="text-xs text-[#66615a]">
              Edita el nombre, cargo adicional, disponibilidad e imagen de cada frasco.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 bg-[#f5f2ec] rounded-lg border border-[#e8e2d8]">
              {(['30ml', '100ml'] as BottleSize[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSizeTab(s)}
                  className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                    sizeTab === s ? 'bg-[#111111] text-white' : 'text-[#66615a]'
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
              className="px-3.5 py-2 bg-[#111111] text-white text-xs font-medium rounded-lg hover:bg-[#2a2a2a] inline-flex items-center gap-1.5 cursor-pointer"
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
              className={`border rounded-xl p-4 flex flex-col justify-between ${
                b.active ? 'border-[#e8e2d8] bg-[#fcfaf7]' : 'border-[#ece7df] bg-[#f8f6f2] opacity-65'
              }`}
            >
              <div className="flex gap-3">
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#f0ebe2] shrink-0">
                  <SafeImage src={b.image} alt={b.name} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-[#111111] truncate">{b.name}</div>
                  <div className="text-xs text-[#97783f] font-mono tabular-nums mt-0.5">
                    Extra: +{formatMXN(b.extra)}
                  </div>
                  <div className="text-[11px] text-[#66615a] mt-1">
                    Orden #{b.sortOrder} · {b.active ? 'Activo' : 'Oculto'}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#ebe5da]">
                <button
                  type="button"
                  onClick={() => setEditingBottle(b)}
                  className="text-xs font-medium text-[#111111] hover:text-[#97783f] cursor-pointer"
                >
                  Editar frasco e imagen
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBottle(b.id)}
                  aria-label="Eliminar frasco"
                  className="text-[#66615a] hover:text-[#b91c1c] cursor-pointer"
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingBottle(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-2xl border border-[#e8e2d8] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#e8e2d8]">
              <h3 className="font-serif text-2xl text-[#111111]">
                Editar frasco ({editingBottle.size})
              </h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#f3efe8] border border-[#e8e2d8] shrink-0">
                  <SafeImage
                    src={editingBottle.image}
                    alt={editingBottle.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#f5f2ec] border border-[#e8e2d8] rounded-lg text-xs font-medium cursor-pointer hover:bg-[#ece6db]">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Subir foto del dispositivo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBottleImageFile}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-[#66615a]">
                    Se optimiza automáticamente para carga rápida en la nube.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">URL de imagen</label>
                <input
                  type="text"
                  value={editingBottle.image}
                  onChange={(e) =>
                    setEditingBottle({ ...editingBottle, image: e.target.value })
                  }
                  placeholder="https://... o imagen subida"
                  className="w-full px-3 py-2 border border-[#e8e2d8] rounded-lg text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Nombre del frasco</label>
                <input
                  type="text"
                  maxLength={100}
                  value={editingBottle.name}
                  onChange={(e) =>
                    setEditingBottle({ ...editingBottle, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#e8e2d8] rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Costo extra (MXN)</label>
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
                    className="w-full px-3 py-2 border border-[#e8e2d8] rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Orden</label>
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
                    className="w-full px-3 py-2 border border-[#e8e2d8] rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingBottle.active}
                  onChange={(e) =>
                    setEditingBottle({ ...editingBottle, active: e.target.checked })
                  }
                />
                <span>Visible en la tienda</span>
              </label>
            </div>

            <div className="px-6 py-4 border-t border-[#e8e2d8] bg-[#fcfaf7] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBottle(null)}
                className="px-4 py-2 text-xs text-[#66615a] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingBottle}
                onClick={handleSaveBottle}
                className="px-5 py-2 bg-[#111111] text-white text-xs font-medium rounded-lg hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer"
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
