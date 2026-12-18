import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { exportAromasToCsv, parseAromasCsv } from '../../lib/pricing';
import {
  batchImportAromas,
  deleteAroma,
  saveAroma,
} from '../../lib/storeService';
import type { Aroma } from '../../types';

interface AromasModuleProps {
  aromas: Aroma[];
  onNotify: (msg: string) => void;
}

const EMPTY_FORM = {
  id: '',
  codigo: '',
  nombre: '',
  brand: '',
  familia: 'Oriental',
  caracter_energetico: '',
  available: true,
};

export function AromasModule({ aromas, onNotify }: AromasModuleProps) {
  const [search, setSearch] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'out'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // CSV Import Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return aromas.filter((a) => {
      if (availabilityFilter === 'available' && !a.available) return false;
      if (availabilityFilter === 'out' && a.available) return false;
      if (!q) return true;
      return (
        a.codigo.toLowerCase().includes(q) ||
        a.nombre.toLowerCase().includes(q) ||
        a.brand.toLowerCase().includes(q) ||
        a.familia.toLowerCase().includes(q)
      );
    });
  }, [aromas, search, availabilityFilter]);

  const parsedPreview = useMemo(() => parseAromasCsv(csvText), [csvText]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (aroma: Aroma) => {
    setForm({
      id: aroma.id,
      codigo: aroma.codigo,
      nombre: aroma.nombre,
      brand: aroma.brand,
      familia: aroma.familia,
      caracter_energetico: aroma.caracter_energetico || '',
      available: aroma.available,
    });
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.codigo.trim() || !form.nombre.trim()) return;
    setSaving(true);
    try {
      await saveAroma(
        {
          codigo: form.codigo,
          nombre: form.nombre,
          brand: form.brand || 'AION',
          familia: form.familia || 'Oriental',
          caracter_energetico: form.caracter_energetico,
          available: form.available,
        },
        form.id || undefined
      );
      onNotify(form.id ? 'Aroma actualizado' : 'Aroma creado');
      setFormOpen(false);
    } catch (err) {
      console.error(err);
      onNotify('Error al guardar el aroma');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (aroma: Aroma) => {
    try {
      await saveAroma(
        {
          codigo: aroma.codigo,
          nombre: aroma.nombre,
          brand: aroma.brand,
          familia: aroma.familia,
          caracter_energetico: aroma.caracter_energetico || '',
          available: !aroma.available,
        },
        aroma.id
      );
      onNotify(`${aroma.codigo}: ${!aroma.available ? 'Disponible' : 'Agotado'}`);
    } catch (err) {
      console.error(err);
      onNotify('No se pudo actualizar la disponibilidad');
    }
  };

  const handleDelete = async (aroma: Aroma) => {
    try {
      await deleteAroma(aroma.id);
      onNotify(`Aroma ${aroma.codigo} eliminado`);
    } catch (err) {
      console.error(err);
      onNotify('Error al eliminar aroma');
    }
  };

  const handleCsvFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (parsedPreview.length === 0) return;
    setImporting(true);
    try {
      const count = await batchImportAromas(parsedPreview);
      onNotify(`${count} aromas importados al catálogo`);
      setCsvText('');
      setCsvOpen(false);
    } catch (err) {
      console.error(err);
      onNotify('Error al importar aromas');
    } finally {
      setImporting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportAromasToCsv(aromas);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aion-aromas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[#131316] tracking-[-0.025em]">
            Catálogo de Aromas
          </h2>
          <p className="text-xs text-[#5e5f6e] tabular-nums mt-0.5">
            {aromas.length} aromas totales · {aromas.filter((a) => a.available).length} disponibles
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] hover:bg-[#f7f7f8] shadow-clerk-outline inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#5e5f6e]" />
            <span>Exportar CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="px-3.5 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] hover:bg-[#f7f7f8] shadow-clerk-outline inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#5e5f6e]" />
            <span>Importar CSV</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 bg-[#6c47ff] text-white rounded-[6px] text-xs font-medium hover:bg-[#5b38eb] shadow-clerk-violet inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo aroma</span>
          </button>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card overflow-hidden">
        <div className="p-4 border-b border-[#eeeef0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#f7f7f8] border border-[#d9d9de]/70 rounded-[8px]">
            {[
              { id: 'all' as const, label: 'Todos' },
              { id: 'available' as const, label: 'Disponibles' },
              { id: 'out' as const, label: 'Agotados' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAvailabilityFilter(tab.id)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-medium cursor-pointer transition-colors ${
                  availabilityFilter === tab.id
                    ? 'bg-[#131316] text-white'
                    : 'text-[#5e5f6e] hover:text-[#131316]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#747686] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar código, nombre, marca..."
              className="w-full pl-9 pr-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-xs text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#eeeef0] bg-[#f7f7f8]/80 font-mono text-[11px] uppercase tracking-[0.06em] text-[#747686]">
                <th className="py-3 px-4 font-medium">Código</th>
                <th className="py-3 px-4 font-medium">Aroma</th>
                <th className="py-3 px-4 font-medium">Marca / Familia</th>
                <th className="py-3 px-4 font-medium">Disponibilidad</th>
                <th className="py-3 px-4 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeef0] text-sm">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-[#f7f7f8]/60 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#131316] whitespace-nowrap">
                    {a.codigo}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#131316]">{a.nombre}</div>
                    {a.caracter_energetico && (
                      <div className="text-xs text-[#5e5f6e] line-clamp-1">
                        {a.caracter_energetico}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#5e5f6e]">
                    <div className="font-medium text-[#131316]">{a.brand}</div>
                    <div>{a.familia}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(a)}
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border cursor-pointer transition-colors ${
                        a.available
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70'
                          : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100/70'
                      }`}
                    >
                      {a.available ? 'Disponible' : 'Agotado'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        aria-label="Editar aroma"
                        className="p-1.5 rounded-[6px] hover:bg-[#f7f7f8] text-[#5e5f6e] hover:text-[#6c47ff] cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(a)}
                        aria-label="Eliminar aroma"
                        className="p-1.5 rounded-[6px] hover:bg-red-50 text-[#747686] hover:text-red-600 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[#747686]">
                    No se encontraron aromas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Aroma Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-modal overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#eeeef0] flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#131316] tracking-[-0.015em]">
                {form.id ? 'Editar aroma' : 'Nuevo aroma'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-8 h-8 rounded-[6px] bg-[#f7f7f8] border border-[#d9d9de]/80 text-[#5e5f6e] hover:text-[#131316] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1">
                    Código *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={form.codigo}
                    onChange={(e) => setForm({ ...form, codigo: e.target.value.toUpperCase() })}
                    placeholder="D0302NA"
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm font-mono uppercase text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#131316] mb-1">
                    Marca *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value.toUpperCase() })}
                    placeholder="AFNAN"
                    className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  Nombre del aroma *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="9PM DE AFNAN"
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  Familia olfativa *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={form.familia}
                  onChange={(e) => setForm({ ...form, familia: e.target.value })}
                  placeholder="Ámbar Vainilla"
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#131316] mb-1">
                  Carácter / Notas
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={form.caracter_energetico}
                  onChange={(e) => setForm({ ...form, caracter_energetico: e.target.value })}
                  placeholder="Seductor, cálido, envolvente, nocturno"
                  className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white resize-none transition-colors"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#131316] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.available}
                  onChange={(e) => setForm({ ...form, available: e.target.checked })}
                  className="rounded accent-[#6c47ff]"
                />
                <span>Disponible para pedidos en tienda</span>
              </label>
            </div>
            <div className="px-6 py-4 border-t border-[#eeeef0] bg-[#f7f7f8]/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#5e5f6e] hover:text-[#131316] shadow-clerk-outline cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
              >
                {saving ? 'Guardando...' : 'Guardar aroma'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#131316]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setCsvOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-modal max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#eeeef0] flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#131316] tracking-[-0.015em]">
                  Importación masiva CSV
                </h3>
                <p className="text-xs text-[#5e5f6e] font-mono mt-0.5">
                  codigo, nombre, brand, familia, caracter_energetico, available
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                className="w-8 h-8 rounded-[6px] bg-[#f7f7f8] border border-[#d9d9de]/80 text-[#5e5f6e] hover:text-[#131316] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline cursor-pointer hover:bg-[#f7f7f8] transition-colors">
                  <Upload className="w-3.5 h-3.5 text-[#6c47ff]" />
                  <span>Seleccionar archivo .csv</span>
                  <input
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={handleCsvFile}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'codigo,nombre,brand,familia,caracter_energetico,available\nC0991AR,ACQUA DI GIO,ARMANI,Acuática,Fresco marino diario,true'}
                className="w-full p-3 bg-[#f7f7f8] border border-[#d9d9de] rounded-[8px] text-xs font-mono text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
              />

              {parsedPreview.length > 0 && (
                <div className="border border-[#d9d9de]/80 rounded-[12px] p-3.5 bg-[#f7f7f8]">
                  <div className="text-xs font-semibold text-[#131316] mb-2 tabular-nums">
                    Vista previa: {parsedPreview.length} aromas listos para importar
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-xs text-[#5e5f6e]">
                    {parsedPreview.slice(0, 10).map((item) => (
                      <div key={item.codigo} className="flex justify-between gap-2">
                        <span className="truncate">
                          <span className="font-mono font-semibold text-[#131316]">{item.codigo}</span> · {item.nombre}
                        </span>
                        <span className="shrink-0 text-[#747686]">{item.brand}</span>
                      </div>
                    ))}
                    {parsedPreview.length > 10 && (
                      <div className="text-[11px] italic text-[#747686]">
                        ...y {parsedPreview.length - 10} más
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#eeeef0] bg-[#f7f7f8]/70 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                className="px-4 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#5e5f6e] hover:text-[#131316] shadow-clerk-outline cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing || parsedPreview.length === 0}
                onClick={handleConfirmImport}
                className="px-5 py-2 bg-[#6c47ff] text-white text-xs font-medium rounded-[6px] hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-50 cursor-pointer transition-colors"
              >
                {importing
                  ? 'Importando...'
                  : `Importar ${parsedPreview.length} aromas`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
