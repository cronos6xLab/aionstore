import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { compressImageFileToDataUrl } from '../../lib/pricing';
import { saveStoreConfig } from '../../lib/storeService';
import type { StoreConfig } from '../../types';
import { SafeImage } from '../SafeImage';

interface StoreSettingsModuleProps {
  config: StoreConfig;
  onNotify: (msg: string) => void;
}

export function StoreSettingsModule({ config, onNotify }: StoreSettingsModuleProps) {
  const [form, setForm] = useState<StoreConfig>(config);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(config);
  }, [config]);

  const handleHeroImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 960, 0.78);
      setForm((prev) => ({ ...prev, heroImage: dataUrl }));
      onNotify('Imagen principal optimizada');
    } catch {
      onNotify('No se pudo procesar la imagen');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveStoreConfig(form);
      onNotify('Configuración de tienda guardada');
    } catch (err) {
      console.error(err);
      onNotify(
        err instanceof Error ? err.message : 'Error al guardar configuración'
      );
    } finally {
      setSaving(false);
    }
  };

  const updateAnnouncement = (index: number, value: string) => {
    const next = [...form.announcements];
    next[index] = value;
    setForm({ ...form, announcements: next });
  };

  const removeAnnouncement = (index: number) => {
    setForm({
      ...form,
      announcements: form.announcements.filter((_, i) => i !== index),
    });
  };

  const addAnnouncement = () => {
    if (form.announcements.length >= 10) return;
    setForm({ ...form, announcements: [...form.announcements, ''] });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-[#111111]">Ajustes de la Tienda</h2>
          <p className="text-xs text-[#66615a]">
            Personaliza WhatsApp de recepción, envíos, imagen principal, cintillo y avisos legales.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 bg-[#111111] text-white text-xs font-medium rounded-lg hover:bg-[#2a2a2a] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
        </button>
      </div>

      {/* WhatsApp & Shipping */}
      <section className="bg-white border border-[#e8e2d8] rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111111]">Operación y Envíos</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">
              WhatsApp de pedidos (con lada) *
            </label>
            <input
              type="text"
              required
              value={form.whatsappNumber}
              onChange={(e) =>
                setForm({ ...form, whatsappNumber: e.target.value.replace(/[^0-9]/g, '') })
              }
              placeholder="528138917727"
              className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Umbral envío gratis (MXN)
            </label>
            <input
              type="number"
              min={0}
              value={form.freeShippingThreshold}
              onChange={(e) =>
                setForm({
                  ...form,
                  freeShippingThreshold: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Costo envío estándar (MXN)
            </label>
            <input
              type="number"
              min={0}
              value={form.shippingCost}
              onChange={(e) =>
                setForm({
                  ...form,
                  shippingCost: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-sm tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Hero Identity */}
      <section className="bg-white border border-[#e8e2d8] rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111111]">Portada Principal</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Título principal</label>
            <input
              type="text"
              maxLength={100}
              value={form.heroTitle}
              onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
              className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Texto de valoración</label>
            <input
              type="text"
              maxLength={60}
              value={form.ratingText}
              onChange={(e) => setForm({ ...form, ratingText: e.target.value })}
              className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Subtítulo editorial</label>
          <input
            type="text"
            maxLength={120}
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-sm"
          />
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-40 aspect-[16/9] rounded-lg overflow-hidden bg-[#f3efe8] border border-[#e8e2d8] shrink-0">
            <SafeImage
              src={form.heroImage}
              alt="Portada"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#f5f2ec] border border-[#e8e2d8] rounded-lg text-xs font-medium cursor-pointer hover:bg-[#ece6db]">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Subir nueva portada</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleHeroImageFile}
                className="hidden"
              />
            </label>
            <input
              type="text"
              value={form.heroImage}
              onChange={(e) => setForm({ ...form, heroImage: e.target.value })}
              placeholder="URL de imagen de portada"
              className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg font-mono text-xs"
            />
          </div>
        </div>
      </section>

      {/* Announcements */}
      <section className="bg-white border border-[#e8e2d8] rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#111111]">
            Mensajes del cintillo superior
          </h3>
          <button
            type="button"
            onClick={addAnnouncement}
            disabled={form.announcements.length >= 10}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#111111] hover:text-[#97783f] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir mensaje</span>
          </button>
        </div>
        <div className="space-y-2">
          {form.announcements.map((msg, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={160}
                value={msg}
                onChange={(e) => updateAnnouncement(idx, e.target.value)}
                className="flex-1 px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs"
              />
              <button
                type="button"
                onClick={() => removeAnnouncement(idx)}
                className="p-2 text-[#66615a] hover:text-[#b91c1c] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Legal & Availability */}
      <section className="bg-white border border-[#e8e2d8] rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#111111]">Avisos informativos</h3>
        <div>
          <label className="block text-xs font-medium mb-1">Aviso Legal</label>
          <textarea
            rows={3}
            maxLength={1200}
            value={form.legalNotice}
            onChange={(e) => setForm({ ...form, legalNotice: e.target.value })}
            className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs leading-relaxed"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Nota de disponibilidad de aromas</label>
          <textarea
            rows={2}
            maxLength={800}
            value={form.availabilityNotice}
            onChange={(e) => setForm({ ...form, availabilityNotice: e.target.value })}
            className="w-full px-3 py-2 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-xs leading-relaxed"
          />
        </div>
      </section>
    </form>
  );
}
