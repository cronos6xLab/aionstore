import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { compressImageFileToDataUrl } from '../../lib/pricing';
import { saveStoreConfig } from '../../lib/storeService';
import type { StoreConfig } from '../../types';
import { SafeImage } from '../SafeImage';
import { ServerSecretsCheckCard } from './ServerSecretsCheckCard';
import { TelegramBotSettingsCard } from './TelegramBotSettingsCard';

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
    <div className="space-y-6 max-w-4xl">
      <TelegramBotSettingsCard onNotify={onNotify} />
      <ServerSecretsCheckCard />

      <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
            Ajustes de la Tienda
          </h2>
          <p className="text-xs text-[#5e5f6e] mt-0.5">
            Personaliza WhatsApp de recepción, envíos, imagen principal, cintillo y avisos legales.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
        </button>
      </div>

      {/* WhatsApp & Shipping */}
      <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
          Operación y Envíos
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#131316] mb-1">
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
              className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#131316] mb-1">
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
              className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#131316] mb-1">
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
              className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-sm tabular-nums text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
        </div>
      </section>

      {/* Hero Identity */}
      <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
          Portada Principal
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#131316] mb-1">
              Título principal
            </label>
            <input
              type="text"
              maxLength={100}
              value={form.heroTitle}
              onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
              className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#131316] mb-1">
              Texto de valoración
            </label>
            <input
              type="text"
              maxLength={60}
              value={form.ratingText}
              onChange={(e) => setForm({ ...form, ratingText: e.target.value })}
              className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#131316] mb-1">
            Subtítulo editorial
          </label>
          <input
            type="text"
            maxLength={120}
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
          />
        </div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-40 aspect-[16/9] rounded-[12px] overflow-hidden bg-[#f7f7f8] border border-[#d9d9de]/80 shrink-0">
            <SafeImage
              src={form.heroImage}
              alt="Portada"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline cursor-pointer hover:bg-[#f7f7f8] transition-colors">
              <ImagePlus className="w-3.5 h-3.5 text-[#6c47ff]" />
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
              className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-xs text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
        </div>
      </section>

      {/* Announcements */}
      <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
            Mensajes del cintillo superior
          </h3>
          <button
            type="button"
            onClick={addAnnouncement}
            disabled={form.announcements.length >= 10}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#6c47ff] hover:text-[#5b38eb] disabled:opacity-40 cursor-pointer transition-colors"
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
                className="flex-1 px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
              />
              <button
                type="button"
                onClick={() => removeAnnouncement(idx)}
                aria-label="Eliminar mensaje"
                className="p-2 rounded-[6px] text-[#747686] hover:text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Legal & Availability */}
      <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#131316] tracking-[-0.01em]">
          Avisos informativos
        </h3>
        <div>
          <label className="block text-xs font-medium text-[#131316] mb-1">Aviso Legal</label>
          <textarea
            rows={3}
            maxLength={1200}
            value={form.legalNotice}
            onChange={(e) => setForm({ ...form, legalNotice: e.target.value })}
            className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs leading-relaxed text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#131316] mb-1">
            Nota de disponibilidad de aromas
          </label>
          <textarea
            rows={2}
            maxLength={800}
            value={form.availabilityNotice}
            onChange={(e) => setForm({ ...form, availabilityNotice: e.target.value })}
            className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs leading-relaxed text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
          />
        </div>
      </section>
      </form>
    </div>
  );
}
