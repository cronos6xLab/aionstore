import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  Gift,
  Info,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { CONCENTRATIONS } from '../../data/defaults';
import {
  calculatePackageTotal,
  formatMXN,
  getUnitBasePrice,
} from '../../lib/pricing';
import type {
  Aroma,
  BottleModel,
  BottleSize,
  CartItem,
  ConcentrationKey,
  PromoAromaSelection,
  PromoCode,
  StoreConfig,
} from '../../types';
import { SafeImage } from '../SafeImage';

interface PerfumeConfiguratorProps {
  config: StoreConfig;
  aromas: Aroma[];
  bottles: BottleModel[];
  promoCodes: PromoCode[];
  appliedCoupon: PromoCode | null;
  onApplyCoupon: (code: string) => { ok: boolean; message: string };
  onRemoveCoupon: () => void;
  onAddToCart: (item: CartItem) => void;
  onOpenAvailabilityInfo: () => void;
  onNotify: (message: string) => void;
}

type Step1FieldKey = 'size' | 'mode' | 'conc' | 'bottle';

function getFamilySwatchColor(family: string): string {
  const f = family.toLowerCase();
  if (f.includes('amader') || f.includes('madera') || f.includes('cuero')) return 'bg-[#d97706]';
  if (f.includes('dulce') || f.includes('gourmand') || f.includes('vainilla') || f.includes('frutal')) return 'bg-[#db2777]';
  if (f.includes('cítric') || f.includes('citric') || f.includes('fresc') || f.includes('acuát') || f.includes('acuat') || f.includes('aromát')) return 'bg-[#0284c7]';
  if (f.includes('floral') || f.includes('rosa')) return 'bg-[#9333ea]';
  if (f.includes('oriental') || f.includes('ámbar') || f.includes('ambar') || f.includes('especi')) return 'bg-[#059669]';
  return 'bg-[#333333]';
}

export function PerfumeConfigurator({
  config,
  aromas,
  bottles,
  appliedCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  onAddToCart,
  onOpenAvailabilityInfo,
  onNotify,
}: PerfumeConfiguratorProps) {
  const stepperRef = useRef<HTMLElement | null>(null);
  const sizeSectionRef = useRef<HTMLDivElement | null>(null);
  const modeSectionRef = useRef<HTMLDivElement | null>(null);
  const concSectionRef = useRef<HTMLDivElement | null>(null);
  const bottleSectionRef = useRef<HTMLDivElement | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [size, setSize] = useState<BottleSize | null>(null);
  const [conc, setConc] = useState<ConcentrationKey | null>(null);
  const [orderMode, setOrderMode] = useState<'individual' | 'package' | null>(null);

  const sizeBottles = useMemo(
    () =>
      size
        ? bottles.filter((b) => b.active && b.size === size).sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [bottles, size]
  );

  const [selectedBottleId, setSelectedBottleId] = useState<string>('');
  const currentBottle = useMemo(
    () => (size && selectedBottleId ? sizeBottles.find((b) => b.id === selectedBottleId) || null : null),
    [size, sizeBottles, selectedBottleId]
  );

  // Step 2: Aroma selection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFamily, setSelectedFamily] = useState<string>('Todos');
  const [selectedBrand, setSelectedBrand] = useState<string>('Todas');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(true);
  const [selectedAroma, setSelectedAroma] = useState<Aroma | null>(null);
  const [withFeromonas, setWithFeromonas] = useState(false);
  const [packageAromas, setPackageAromas] = useState<PromoAromaSelection[]>([]);
  const [packageListOpen, setPackageListOpen] = useState(true);

  // Step 3: Quantity & coupon
  const [quantity, setQuantity] = useState(1);
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const scrollToStepper = () => {
    requestAnimationFrame(() => {
      stepperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const scrollToStep1Section = (field: Step1FieldKey) => {
    const map: Record<Step1FieldKey, HTMLDivElement | null> = {
      size: sizeSectionRef.current,
      mode: modeSectionRef.current,
      conc: concSectionRef.current,
      bottle: bottleSectionRef.current,
    };
    map[field]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const goToStep = (next: 1 | 2 | 3) => {
    setStep(next);
    scrollToStepper();
  };

  const packageRule = size ? config.packages[size] : config.packages['30ml'];
  const packageAvailable = size
    ? Boolean(config.packages[size]?.active)
    : Boolean(config.packages['30ml']?.active || config.packages['100ml']?.active);
  const effectiveMode: 'individual' | 'package' | null = !orderMode
    ? null
    : orderMode === 'package' && packageAvailable
    ? 'package'
    : 'individual';

  const currentConcMeta = conc ? CONCENTRATIONS.find((c) => c.key === conc) || null : null;
  const isStep1Complete = Boolean(size && effectiveMode && conc && currentBottle);
  const step1SelectedCount = [size, effectiveMode, conc, currentBottle].filter(Boolean).length;

  const nextMissingField: Step1FieldKey | null = !size
    ? 'size'
    : !effectiveMode
    ? 'mode'
    : !conc
    ? 'conc'
    : !currentBottle
    ? 'bottle'
    : null;

  const step1Checklist: Array<{
    key: Step1FieldKey;
    label: string;
    value: string | null;
    done: boolean;
  }> = [
    {
      key: 'size',
      label: 'Tamaño',
      value: size ? (size === '30ml' ? '30 ml' : '100 ml') : null,
      done: Boolean(size),
    },
    {
      key: 'mode',
      label: 'Modalidad',
      value:
        effectiveMode === 'package'
          ? size
            ? `Paquete ${packageRule.required}×${packageRule.payFor}`
            : 'Paquete'
          : effectiveMode === 'individual'
          ? 'Individual'
          : null,
      done: Boolean(effectiveMode),
    },
    {
      key: 'conc',
      label: 'Concentración',
      value: currentConcMeta?.label || null,
      done: Boolean(conc),
    },
    {
      key: 'bottle',
      label: 'Frasco',
      value: currentBottle?.name || null,
      done: Boolean(currentBottle),
    },
  ];

  const baseUnitPrice =
    size && conc && currentBottle ? getUnitBasePrice(config, size, conc, currentBottle) : 0;
  const feromonasExtra = baseUnitPrice * config.feromonasRate;

  const totalPackageUnits = useMemo(
    () => packageAromas.reduce((sum, item) => sum + item.quantity, 0),
    [packageAromas]
  );

  const packageSlots = useMemo(() => {
    const flat: Array<{ codigo: string; nombre: string }> = [];
    for (const entry of packageAromas) {
      for (let i = 0; i < entry.quantity; i += 1) {
        flat.push({ codigo: entry.codigo, nombre: entry.nombre });
      }
    }
    return Array.from({ length: packageRule.required }, (_, idx) => flat[idx] || null);
  }, [packageAromas, packageRule.required]);

  const liveTotal = useMemo(() => {
    if (!isStep1Complete || !effectiveMode) return 0;
    if (effectiveMode === 'package') {
      return calculatePackageTotal(
        baseUnitPrice,
        packageRule.payFor,
        config.feromonasRate,
        packageAromas
      );
    }
    const unit = withFeromonas ? baseUnitPrice * (1 + config.feromonasRate) : baseUnitPrice;
    return unit * quantity;
  }, [
    isStep1Complete,
    effectiveMode,
    baseUnitPrice,
    packageRule.payFor,
    config.feromonasRate,
    packageAromas,
    withFeromonas,
    quantity,
  ]);

  const familyStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of aromas) {
      if (onlyAvailable && !a.available) continue;
      if (!a.familia) continue;
      counts.set(a.familia, (counts.get(a.familia) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
    const totalCount = aromas.filter((a) => (!onlyAvailable ? true : a.available)).length;
    return [{ name: 'Todos', count: totalCount }, ...sorted.map(([name, count]) => ({ name, count }))];
  }, [aromas, onlyAvailable]);

  const topBrands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of aromas) {
      if (onlyAvailable && !a.available) continue;
      if (!a.brand) continue;
      counts.set(a.brand, (counts.get(a.brand) || 0) + 1);
    }
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
      .slice(0, 10)
      .map(([brand]) => brand);
    return ['Todas', ...top];
  }, [aromas, onlyAvailable]);

  const filteredAromas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return aromas
      .filter((a) => {
        if (onlyAvailable && !a.available) return false;
        if (selectedFamily !== 'Todos' && a.familia !== selectedFamily) return false;
        if (selectedBrand !== 'Todas' && a.brand !== selectedBrand) return false;
        if (!q) return true;
        return (
          a.codigo.toLowerCase().includes(q) ||
          a.nombre.toLowerCase().includes(q) ||
          a.brand.toLowerCase().includes(q) ||
          a.familia.toLowerCase().includes(q) ||
          (a.caracter_energetico || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.available) - Number(a.available) || a.nombre.localeCompare(b.nombre, 'es'));
  }, [aromas, searchQuery, selectedFamily, selectedBrand, onlyAvailable]);

  const hasActiveAromaFilters =
    Boolean(searchQuery.trim()) || selectedFamily !== 'Todos' || selectedBrand !== 'Todas';

  const handleSizeChange = (newSize: BottleSize) => {
    setSize(newSize);
    setSelectedBottleId('');
    if (packageAromas.length > 0) {
      setPackageAromas([]);
      onNotify(`Selección de paquete reiniciada para ${newSize}`);
    }
    if (!config.packages[newSize]?.active && orderMode === 'package') {
      setOrderMode('individual');
      onNotify(`Paquete no disponible para ${newSize}, cambiado a unidad individual`);
    }
  };

  const handleModeChange = (mode: 'individual' | 'package') => {
    if (mode === 'package' && !packageAvailable) return;
    setOrderMode(mode);
  };

  const handleAddPackageAroma = (aroma: Aroma) => {
    if (!aroma.available) return;
    if (totalPackageUnits >= packageRule.required) {
      onNotify(`Ya completaste las ${packageRule.required} unidades del paquete`);
      return;
    }
    setPackageAromas((prev) => {
      const existing = prev.find((i) => i.codigo === aroma.codigo);
      if (existing) {
        return prev.map((i) =>
          i.codigo === aroma.codigo ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          codigo: aroma.codigo,
          nombre: aroma.nombre,
          brand: aroma.brand,
          quantity: 1,
          withFeromonas: false,
        },
      ];
    });
    const nextTotal = totalPackageUnits + 1;
    if (nextTotal === packageRule.required) {
      onNotify('Paquete completo. Toca Revisar para continuar.');
    }
  };

  const handlePackageQty = (codigo: string, delta: number) => {
    setPackageAromas((prev) => {
      if (delta > 0 && totalPackageUnits >= packageRule.required) return prev;
      return prev
        .map((i) =>
          i.codigo === codigo ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0);
    });
  };

  const handleTogglePackageFeromonas = (codigo: string) => {
    setPackageAromas((prev) =>
      prev.map((i) =>
        i.codigo === codigo ? { ...i, withFeromonas: !i.withFeromonas } : i
      )
    );
  };

  const getMissingStep1Message = () => {
    if (!size) return 'Te falta elegir el tamaño (30 ml o 100 ml)';
    if (!effectiveMode) return 'Te falta elegir modalidad (individual o paquete)';
    if (!conc) return 'Te falta elegir el nivel de concentración';
    if (!currentBottle) return 'Te falta elegir el diseño de frasco';
    return 'Completa tus 4 elecciones del paso 1';
  };

  const canProceedToStep3 =
    isStep1Complete &&
    (effectiveMode === 'package'
      ? totalPackageUnits === packageRule.required
      : Boolean(selectedAroma));

  const handleGoNext = () => {
    if (step === 1) {
      if (!isStep1Complete) {
        onNotify(getMissingStep1Message());
        if (nextMissingField) {
          scrollToStep1Section(nextMissingField);
        }
        return;
      }
      goToStep(2);
      return;
    }
    if (step === 2) {
      if (!canProceedToStep3) {
        onNotify(
          effectiveMode === 'package'
            ? `Completa los ${packageRule.required} aromas de tu paquete (${totalPackageUnits}/${packageRule.required})`
            : 'Toca un aroma del catálogo para continuar'
        );
        return;
      }
      goToStep(3);
      return;
    }
    handleCommitToCart();
  };

  const handleCommitToCart = () => {
    if (!size || !conc || !currentBottle || !effectiveMode || !currentConcMeta) {
      onNotify(getMissingStep1Message());
      setStep(1);
      return;
    }

    if (effectiveMode === 'package') {
      if (totalPackageUnits !== packageRule.required) {
        onNotify(`Faltan ${packageRule.required - totalPackageUnits} aromas en tu paquete`);
        setStep(2);
        return;
      }
      onAddToCart({
        id: `promo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'promo',
        volume: size,
        modelId: currentBottle.id,
        modelName: currentBottle.name,
        modelImage: currentBottle.image,
        concentrationKey: conc,
        concentrationLabel: currentConcMeta.label,
        required: packageRule.required,
        payFor: packageRule.payFor,
        basePrice: baseUnitPrice,
        aromas: packageAromas,
        total: liveTotal,
      });
      setPackageAromas([]);
      setSize(null);
      setConc(null);
      setOrderMode(null);
      setSelectedBottleId('');
      setStep(1);
    } else {
      if (!selectedAroma) {
        onNotify('Selecciona un aroma del catálogo primero');
        setStep(2);
        return;
      }
      const unitPrice = withFeromonas
        ? baseUnitPrice * (1 + config.feromonasRate)
        : baseUnitPrice;
      onAddToCart({
        id: `ind_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'individual',
        size,
        modelId: currentBottle.id,
        modelName: currentBottle.name,
        modelImage: currentBottle.image,
        concentrationKey: conc,
        concentrationLabel: currentConcMeta.label,
        aromaCodigo: selectedAroma.codigo,
        aromaNombre: selectedAroma.nombre,
        aromaBrand: selectedAroma.brand,
        withFeromonas,
        quantity,
        unitPrice,
        total: unitPrice * quantity,
      });
      setSelectedAroma(null);
      setWithFeromonas(false);
      setQuantity(1);
      setSize(null);
      setConc(null);
      setOrderMode(null);
      setSelectedBottleId('');
      setStep(1);
    }
  };

  const handleApplyCouponClick = () => {
    const res = onApplyCoupon(couponInput);
    setCouponFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) setCouponInput('');
  };

  const packageSaving = isStep1Complete
    ? baseUnitPrice * (packageRule.required - packageRule.payFor)
    : 0;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-12 lg:pt-14 pb-28 lg:pb-20">
      {/* Gallery Hero — Monochrome precision + paired Filled/Outlined CTAs + 18px showcase frame */}
      <section
        className={`${
          step === 1 ? 'grid' : 'hidden lg:grid'
        } grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch mb-12 sm:mb-16`}
      >
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-sm font-medium text-[#666666] mb-3">
            Alta Perfumería Concentrada
          </p>
          <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold text-[#000000] tracking-[-0.025em] leading-[1.1] mb-4">
            {config.heroTitle}
          </h1>
          <p className="text-base sm:text-lg font-normal text-[#4d4d4d] leading-[1.55] max-w-xl mb-6">
            {config.heroSubtitle}. Configura tu fragancia individual o paquete con ahorro en 3 pasos claros.
          </p>

          {/* Signature Paired Filled Primary + Outlined Secondary CTA Row */}
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <button
              type="button"
              onClick={scrollToStepper}
              className="min-h-[46px] px-6 py-3 bg-[#121212] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn hover:bg-[#292929] active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>Configurar perfume</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenAvailabilityInfo}
              className="min-h-[46px] px-5 py-3 bg-white text-[#000000] border border-[#eaebee] hover:border-[#999999] text-sm font-medium rounded-[12px] shadow-pixso-outline transition-colors cursor-pointer whitespace-nowrap"
            >
              Disponibilidad
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#666666]">
            <span className="text-[#000000] font-medium">★ {config.ratingText}</span>
            <span className="text-[#999999]" aria-hidden="true">·</span>
            <span>Envío gratis desde {formatMXN(config.freeShippingThreshold)}</span>
            <span className="text-[#999999]" aria-hidden="true">·</span>
            <span className="tabular-nums">{aromas.filter((a) => a.available).length} aromas</span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="aspect-[16/10] lg:h-full lg:min-h-[300px] w-full overflow-hidden rounded-[18px] bg-white p-2 shadow-pixso-card">
            <div className="w-full h-full overflow-hidden rounded-[12px] bg-[#f9f9fa]">
              <SafeImage
                src={config.heroImage}
                alt={config.heroTitle}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Clean 3-Step Segmented Stepper */}
      <nav
        ref={stepperRef}
        aria-label="Pasos de configuración"
        className="mb-8 scroll-mt-20"
      >
        <div className="grid grid-cols-3 gap-2 p-1.5 bg-white rounded-[12px] shadow-pixso-card">
          {[
            { num: 1 as const, shortLabel: '1. Frasco', label: '01. Formato y frasco' },
            { num: 2 as const, shortLabel: '2. Aroma', label: '02. Elegir aroma' },
            { num: 3 as const, shortLabel: '3. Listo', label: '03. Revisar y añadir' },
          ].map((item) => {
            const isActive = step === item.num;
            const isCompleted =
              (item.num === 1 && isStep1Complete && step > 1) ||
              (item.num === 2 && step > 2 && canProceedToStep3);
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  if ((item.num === 2 || item.num === 3) && !isStep1Complete) {
                    onNotify(getMissingStep1Message());
                    if (nextMissingField) scrollToStep1Section(nextMissingField);
                    return;
                  }
                  if (item.num === 3 && !canProceedToStep3) {
                    onNotify(
                      effectiveMode === 'package'
                        ? `Primero completa los ${packageRule.required} aromas de tu paquete`
                        : 'Primero selecciona un aroma en el paso 2'
                    );
                    return;
                  }
                  goToStep(item.num);
                }}
                className={`min-h-[44px] flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-[8px] text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#121212] text-white shadow-pixso-btn'
                    : isCompleted
                    ? 'bg-[#f9f9fa] text-[#000000] border border-[#eaebee] hover:border-[#999999]'
                    : 'text-[#666666] hover:bg-[#f9f9fa] hover:text-[#000000]'
                }`}
              >
                {isCompleted && !isActive && (
                  <Check className="w-4 h-4 text-[#121212] shrink-0" />
                )}
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Interactive Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* ================= STEP 1: FORMATO, CONCENTRACIÓN Y FRASCO ================= */}
          {step === 1 && (
            <div className="space-y-6">
              {/* Interactive Visual Selection Guide — Shows exactly what is done and what's left */}
              <div className="bg-white rounded-[8px] shadow-pixso-card p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
                  <div>
                    <div className="text-base font-semibold text-[#000000]">
                      {isStep1Complete
                        ? 'Configuración completa — tu precio está listo abajo'
                        : `Guía de selección · Te ${4 - step1SelectedCount === 1 ? 'falta 1 opción' : `faltan ${4 - step1SelectedCount} opciones`}`}
                    </div>
                    <p className="text-sm text-[#666666] mt-0.5">
                      {isStep1Complete
                        ? 'Elegiste las 4 opciones. Ya puedes continuar al catálogo de aromas.'
                        : 'Toca cualquier recuadro pendiente para ir directo y revelar tu precio final.'}
                    </p>
                  </div>
                  <span className="text-sm font-mono font-medium text-[#000000] tabular-nums shrink-0">
                    {step1SelectedCount} / 4
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 bg-[#eaebee] rounded-[4px] overflow-hidden mb-4">
                  <div
                    className="h-full bg-[#121212] transition-all duration-300"
                    style={{ width: `${(step1SelectedCount / 4) * 100}%` }}
                  />
                </div>

                {/* 4 Clickable Checklist Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {step1Checklist.map((item, idx) => {
                    const isNext = nextMissingField === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => scrollToStep1Section(item.key)}
                        className={`p-3 rounded-[8px] border text-left transition-all cursor-pointer ${
                          item.done
                            ? 'bg-[#f9f9fa] border-[#121212]'
                            : isNext
                            ? 'bg-[#cfe7ed] border-[#121212]'
                            : 'bg-white border-[#eaebee] hover:border-[#999999]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <span className="text-xs font-medium text-[#4d4d4d]">
                            {idx + 1}. {item.label}
                          </span>
                          {item.done ? (
                            <span className="w-4 h-4 rounded-[4px] bg-[#121212] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" strokeWidth={2.5} />
                            </span>
                          ) : (
                            <CircleDashed
                              className={`w-4 h-4 shrink-0 ${
                                isNext ? 'text-[#000000]' : 'text-[#999999]'
                              }`}
                            />
                          )}
                        </div>
                        <div
                          className={`text-sm font-semibold truncate ${
                            item.done
                              ? 'text-[#000000]'
                              : isNext
                              ? 'text-[#000000]'
                              : 'text-[#808080]'
                          }`}
                        >
                          {item.value || (isNext ? 'Elegir ahora' : 'Falta elegir')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1A. Size Section */}
              <div
                ref={sizeSectionRef}
                className={`rounded-[8px] p-5 sm:p-6 transition-colors scroll-mt-24 ${
                  nextMissingField === 'size'
                    ? 'bg-[#cfe7ed]/45 border border-[#121212]'
                    : 'bg-white shadow-pixso-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#000000] tracking-tight">
                      1. Tamaño del frasco
                    </h2>
                    <p className="text-sm text-[#666666] mt-1">
                      Elige el volumen que mejor se adapte a tu uso diario.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 whitespace-nowrap ${
                      size
                        ? 'text-[#000000]'
                        : nextMissingField === 'size'
                        ? 'text-[#000000] underline underline-offset-4'
                        : 'text-[#808080]'
                    }`}
                  >
                    {size ? 'Elegido ✓' : 'Siguiente paso'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {(['30ml', '100ml'] as BottleSize[]).map((s) => {
                    const active = size === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleSizeChange(s)}
                        className={`p-4 sm:p-5 rounded-[8px] border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#121212] border-[#121212] text-white shadow-pixso-btn'
                            : 'bg-white border-[#eaebee] text-[#000000] hover:border-[#999999]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-lg font-semibold">
                            {s === '30ml' ? '30 ml' : '100 ml'}
                          </span>
                          {active && <Check className="w-4 h-4 text-white shrink-0" />}
                        </div>
                        <p
                          className={`text-sm mt-1 leading-snug ${
                            active ? 'text-white/80' : 'text-[#666666]'
                          }`}
                        >
                          {s === '30ml'
                            ? 'Portátil · Ideal para llevar y probar aromas'
                            : 'Tamaño boutique · Máximo rendimiento'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1B. Mode Section */}
              <div
                ref={modeSectionRef}
                className={`rounded-[8px] p-5 sm:p-6 transition-colors scroll-mt-24 ${
                  nextMissingField === 'mode'
                    ? 'bg-[#cfe7ed]/45 border border-[#121212]'
                    : 'bg-white shadow-pixso-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#000000] tracking-tight">
                      2. Modalidad de compra
                    </h2>
                    <p className="text-sm text-[#666666] mt-1">
                      Compra una unidad individual o aprovecha un paquete con ahorro.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 whitespace-nowrap ${
                      effectiveMode
                        ? 'text-[#000000]'
                        : nextMissingField === 'mode'
                        ? 'text-[#000000] underline underline-offset-4'
                        : 'text-[#808080]'
                    }`}
                  >
                    {effectiveMode
                      ? 'Elegido ✓'
                      : nextMissingField === 'mode'
                      ? 'Siguiente paso'
                      : 'Pendiente'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleModeChange('individual')}
                    className={`p-4 sm:p-5 rounded-[8px] border text-left transition-all cursor-pointer ${
                      effectiveMode === 'individual'
                        ? 'bg-[#121212] border-[#121212] text-white shadow-pixso-btn'
                        : 'bg-white border-[#eaebee] text-[#000000] hover:border-[#999999]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-base font-semibold">Unidad individual</span>
                      {effectiveMode === 'individual' && (
                        <Check className="w-4 h-4 text-white shrink-0" />
                      )}
                    </div>
                    <p
                      className={`text-sm leading-snug ${
                        effectiveMode === 'individual' ? 'text-white/80' : 'text-[#666666]'
                      }`}
                    >
                      Personaliza 1 aroma y ajusta la cantidad en el resumen final.
                    </p>
                  </button>

                  {packageAvailable && (
                    <button
                      type="button"
                      onClick={() => handleModeChange('package')}
                      className={`p-4 sm:p-5 rounded-[8px] border text-left transition-all cursor-pointer ${
                        effectiveMode === 'package'
                          ? 'bg-[#121212] border-[#121212] text-white shadow-pixso-btn'
                          : 'bg-[#cfe7ed]/55 border-[#cfe7ed] text-[#000000] hover:border-[#999999]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-base font-semibold inline-flex items-center gap-2">
                          <Gift className="w-4 h-4 shrink-0" />
                          <span>
                            {size
                              ? `Paquete ${packageRule.required}×${packageRule.payFor} (${size})`
                              : 'Paquete con ahorro'}
                          </span>
                        </span>
                        {effectiveMode === 'package' && (
                          <Check className="w-4 h-4 text-white shrink-0" />
                        )}
                      </div>
                      <p
                        className={`text-sm leading-snug ${
                          effectiveMode === 'package' ? 'text-white/80' : 'text-[#333333]'
                        }`}
                      >
                        {size
                          ? `Llevas ${packageRule.required}, pagas ${packageRule.payFor}${
                              packageRule.freeShipping ? ' · Envío gratis' : ''
                            }`
                          : 'Llevas más perfumes pagando menos · Beneficio especial'}
                      </p>
                    </button>
                  )}
                </div>
              </div>

              {/* 1C. Concentration Selection */}
              <div
                ref={concSectionRef}
                className={`rounded-[8px] p-5 sm:p-6 transition-colors scroll-mt-24 ${
                  nextMissingField === 'conc'
                    ? 'bg-[#cfe7ed]/45 border border-[#121212]'
                    : 'bg-white shadow-pixso-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#000000] tracking-tight">
                      3. Nivel de concentración
                    </h2>
                    <p className="text-sm text-[#666666] mt-1">
                      Mayor porcentaje de esencia brinda más proyección y duración en piel.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 whitespace-nowrap ${
                      conc
                        ? 'text-[#000000]'
                        : nextMissingField === 'conc'
                        ? 'text-[#000000] underline underline-offset-4'
                        : 'text-[#808080]'
                    }`}
                  >
                    {conc
                      ? 'Elegido ✓'
                      : nextMissingField === 'conc'
                      ? 'Siguiente paso'
                      : 'Pendiente'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {CONCENTRATIONS.map((c) => {
                    const active = conc === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setConc(c.key)}
                        className={`p-4 rounded-[8px] border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[108px] ${
                          active
                            ? 'bg-[#121212] border-[#121212] text-white shadow-pixso-btn'
                            : 'bg-white border-[#eaebee] text-[#000000] hover:border-[#999999]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-3">
                            <div className="flex items-center gap-1" aria-hidden="true">
                              {[1, 2, 3, 4].map((dot) => (
                                <span
                                  key={dot}
                                  className={`w-2 h-2 rounded-[2px] ${
                                    dot <= c.intensity
                                      ? active
                                        ? 'bg-white'
                                        : 'bg-[#121212]'
                                      : active
                                      ? 'bg-white/25'
                                      : 'bg-[#eaebee]'
                                  }`}
                                />
                              ))}
                            </div>
                            {active && <Check className="w-4 h-4 text-white shrink-0" />}
                          </div>
                          <div className="text-sm font-semibold leading-tight">{c.label}</div>
                          <div
                            className={`text-xs mt-1 ${
                              active ? 'text-white/75' : 'text-[#666666]'
                            }`}
                          >
                            {c.longevity}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1D. Bottle Style Selection */}
              <div
                ref={bottleSectionRef}
                className={`rounded-[8px] p-5 sm:p-6 transition-colors scroll-mt-24 ${
                  nextMissingField === 'bottle'
                    ? 'bg-[#cfe7ed]/45 border border-[#121212]'
                    : 'bg-white shadow-pixso-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#000000] tracking-tight">
                      4. Diseño de frasco {size ? `(${size})` : ''}
                    </h2>
                    <p className="text-sm text-[#666666] mt-1">
                      Selecciona tu envase para revelar el precio exacto de tu configuración.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 whitespace-nowrap ${
                      currentBottle
                        ? 'text-[#000000]'
                        : nextMissingField === 'bottle'
                        ? 'text-[#000000] underline underline-offset-4'
                        : 'text-[#808080]'
                    }`}
                  >
                    {currentBottle
                      ? 'Elegido ✓'
                      : nextMissingField === 'bottle'
                      ? 'Último paso'
                      : 'Pendiente'}
                  </span>
                </div>

                {!size ? (
                  <div className="py-10 px-4 text-center border border-dashed border-[#eaebee] rounded-[8px] bg-[#f9f9fa]">
                    <p className="text-sm text-[#000000] font-medium mb-1">
                      Primero selecciona el tamaño (30 ml o 100 ml)
                    </p>
                    <p className="text-sm text-[#666666] mb-4">
                      Los diseños de frasco disponibles aparecerán automáticamente aquí.
                    </p>
                    <button
                      type="button"
                      onClick={() => scrollToStep1Section('size')}
                      className="min-h-[40px] px-4 py-2 rounded-[12px] bg-white border border-[#eaebee] hover:border-[#999999] text-[#000000] text-sm font-medium shadow-pixso-outline cursor-pointer"
                    >
                      Ir a elegir tamaño
                    </button>
                  </div>
                ) : sizeBottles.length === 0 ? (
                  <p className="text-sm text-[#666666] py-8 text-center">
                    No hay frascos activos configurados para {size}.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {sizeBottles.map((bottle) => {
                      const active = currentBottle?.id === bottle.id;
                      return (
                        <button
                          key={bottle.id}
                          type="button"
                          onClick={() => setSelectedBottleId(bottle.id)}
                          className={`group relative rounded-[8px] overflow-hidden text-left transition-all active:scale-[0.98] cursor-pointer bg-white ${
                            active
                              ? 'ring-2 ring-[#121212] shadow-pixso-btn'
                              : 'shadow-pixso-card hover:ring-1 hover:ring-[#999999]'
                          }`}
                        >
                          {active && (
                            <span
                              aria-label="Seleccionado"
                              className="absolute top-2.5 right-2.5 z-10 w-6 h-6 rounded-[6px] bg-[#121212] text-white flex items-center justify-center"
                            >
                              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                            </span>
                          )}
                          <div className="aspect-square w-full overflow-hidden bg-[#f9f9fa]">
                            <SafeImage
                              src={bottle.image}
                              alt={bottle.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          </div>
                          <div className="p-3.5">
                            <div className="text-sm font-semibold text-[#000000] line-clamp-1">
                              {bottle.name}
                            </div>
                            <div className="text-xs text-[#666666] mt-0.5">
                              {active ? 'Frasco elegido' : 'Tocar para elegir'}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Final Step 1 Price Reveal Card — Only shown once all 4 fields selected */}
              {isStep1Complete && currentBottle && currentConcMeta ? (
                <div className="bg-[#cfe7ed] rounded-[12px] border border-[#121212]/15 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#333333] mb-1">
                      Precio final configurado
                    </div>
                    <div className="text-4xl font-bold text-[#000000] tracking-tight tabular-nums leading-none mb-2">
                      {formatMXN(liveTotal)}
                    </div>
                    <p className="text-sm text-[#333333] leading-relaxed">
                      {size} · {currentConcMeta.label} · {currentBottle.name} ·{' '}
                      {effectiveMode === 'package'
                        ? `Paquete ${packageRule.required}×${packageRule.payFor} (ahorras ${formatMXN(packageSaving)}${
                            packageRule.freeShipping ? ' · Envío gratis' : ''
                          })`
                        : 'Unidad individual'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGoNext}
                    className="min-h-[48px] px-6 py-3 bg-[#121212] hover:bg-[#292929] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Elegir aroma</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-[8px] shadow-pixso-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <div className="text-base font-semibold text-[#000000]">
                      Completa las opciones faltantes para ver el precio
                    </div>
                    <p className="text-sm text-[#666666] mt-0.5">
                      {getMissingStep1Message()}.
                    </p>
                  </div>
                  {nextMissingField && (
                    <button
                      type="button"
                      onClick={() => scrollToStep1Section(nextMissingField)}
                      className="min-h-[44px] px-5 py-2.5 bg-white border border-[#eaebee] hover:border-[#999999] text-[#000000] text-sm font-medium rounded-[12px] shadow-pixso-outline transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      Ir a lo que falta
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= STEP 2: CATÁLOGO FÁCIL Y VISUAL DE AROMAS ================= */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Individual Selected Aroma Quick Card */}
              {effectiveMode === 'individual' && selectedAroma && (
                <div className="bg-[#cfe7ed] rounded-[12px] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#333333]">
                        Aroma elegido · {selectedAroma.codigo} · {selectedAroma.brand}
                      </div>
                      <div className="text-2xl font-bold text-[#000000] leading-snug truncate mt-0.5">
                        {selectedAroma.nombre}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="min-h-[44px] px-5 py-2.5 bg-[#121212] hover:bg-[#292929] text-white text-sm font-medium rounded-[12px] shadow-pixso-btn inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <span>Continuar al resumen</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="pt-3.5 border-t border-black/10 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#000000]">
                        Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                      </div>
                      <div className="text-xs text-[#333333] tabular-nums">
                        +{formatMXN(feromonasExtra)} por unidad
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={withFeromonas}
                      aria-label="Activar feromonas"
                      onClick={() => setWithFeromonas((v) => !v)}
                      className={`w-12 h-7 rounded-[8px] transition-colors relative shrink-0 cursor-pointer ${
                        withFeromonas ? 'bg-[#121212]' : 'bg-white border border-[#999999]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-[6px] transform transition-transform ${
                          withFeromonas
                            ? 'translate-x-6 bg-white'
                            : 'translate-x-1 bg-[#666666]'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* Package Visual Slot Tracker */}
              {effectiveMode === 'package' && (
                <div className="bg-[#cfe7ed] rounded-[12px] p-5">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#000000]">
                        Paquete {packageRule.required}×{packageRule.payFor} ({size} · {currentConcMeta?.label})
                      </h3>
                      <p className="text-sm text-[#333333]">
                        {totalPackageUnits < packageRule.required
                          ? `Elige ${packageRule.required - totalPackageUnits} ${
                              packageRule.required - totalPackageUnits === 1 ? 'aroma más' : 'aromas más'
                            } tocando "+ Añadir" abajo.`
                          : 'Paquete completo. Ya puedes continuar al resumen.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-mono font-semibold text-[#000000] tabular-nums">
                        {totalPackageUnits} / {packageRule.required}
                      </span>
                      {packageAromas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPackageListOpen((v) => !v)}
                          aria-label={packageListOpen ? 'Ocultar detalle' : 'Ver detalle'}
                          className="w-9 h-9 rounded-[8px] bg-white border border-[#eaebee] flex items-center justify-center text-[#000000] cursor-pointer"
                        >
                          {packageListOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="h-1.5 bg-white/80 rounded-[4px] overflow-hidden mb-4">
                    <div
                      className="h-full bg-[#121212] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (totalPackageUnits / packageRule.required) * 100)}%`,
                      }}
                    />
                  </div>

                  {/* Visual Package Slots */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {packageSlots.map((slot, idx) => (
                      <div
                        key={idx}
                        className={`rounded-[8px] px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 ${
                          slot
                            ? 'bg-white text-[#000000] shadow-pixso-card'
                            : 'bg-white/55 border border-dashed border-[#666666]/40 text-[#4d4d4d]'
                        }`}
                      >
                        <span className="truncate">
                          {slot ? `${idx + 1}. ${slot.nombre}` : `Espacio ${idx + 1} vacío`}
                        </span>
                        {slot && (
                          <button
                            type="button"
                            onClick={() => handlePackageQty(slot.codigo, -1)}
                            aria-label={`Quitar ${slot.nombre}`}
                            className="w-5 h-5 rounded-[4px] bg-[#f9f9fa] hover:bg-[#eaebee] text-[#000000] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {packageAromas.length > 0 && packageListOpen && (
                    <div className="space-y-2 mt-4 pt-3 border-t border-black/10">
                      {packageAromas.map((item) => (
                        <div
                          key={item.codigo}
                          className="flex items-center justify-between gap-2 bg-white rounded-[8px] px-3.5 py-2.5 shadow-pixso-card"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs text-[#666666] font-mono truncate">
                              {item.codigo} · {item.brand}
                            </div>
                            <div className="text-sm font-semibold text-[#000000] truncate">
                              {item.nombre}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleTogglePackageFeromonas(item.codigo)}
                              title={`Feromonas +${Math.round(config.feromonasRate * 100)}%`}
                              className={`min-h-[36px] px-2.5 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                                item.withFeromonas
                                  ? 'bg-[#121212] text-white border-[#121212]'
                                  : 'bg-white text-[#333333] border-[#eaebee] hover:border-[#999999]'
                              }`}
                            >
                              +Fero {item.withFeromonas ? '✓' : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePackageQty(item.codigo, -1)}
                              aria-label="Restar unidad"
                              className="w-9 h-9 rounded-[8px] border border-[#eaebee] flex items-center justify-center text-[#000000] hover:border-[#999999] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-sm font-mono tabular-nums text-[#000000]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handlePackageQty(item.codigo, 1)}
                              disabled={totalPackageUnits >= packageRule.required}
                              aria-label="Sumar unidad"
                              className="w-9 h-9 rounded-[8px] border border-[#eaebee] flex items-center justify-center text-[#000000] hover:border-[#999999] disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {totalPackageUnits === packageRule.required && (
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="min-h-[44px] px-6 py-2.5 bg-[#121212] text-white hover:bg-[#292929] text-sm font-medium rounded-[12px] shadow-pixso-btn inline-flex items-center gap-2 cursor-pointer"
                      >
                        <span>Continuar al resumen</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Smart Aroma Discovery Panel */}
              <div className="bg-white rounded-[8px] shadow-pixso-card p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#000000] tracking-tight">
                      {effectiveMode === 'package'
                        ? 'Explora y añade tus aromas'
                        : 'Encuentra tu aroma ideal'}
                    </h2>
                    <p className="text-sm text-[#666666] mt-0.5">
                      Filtra por familia olfativa, marca inspiradora o busca por nombre ·{' '}
                      <span className="text-[#000000] font-medium tabular-nums">
                        {filteredAromas.length} resultados
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOnlyAvailable((v) => !v)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        onlyAvailable
                          ? 'bg-[#121212] border-[#121212] text-white'
                          : 'bg-white border-[#eaebee] text-[#333333] hover:border-[#999999]'
                      }`}
                    >
                      {onlyAvailable ? 'Solo disponibles ✓' : 'Mostrar agotados'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenAvailabilityInfo}
                      aria-label="Información de disponibilidad"
                      className="w-9 h-9 rounded-[8px] border border-[#eaebee] text-[#333333] hover:border-[#999999] flex items-center justify-center cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Fast Search Bar */}
                <div className="relative mb-4">
                  <Search className="w-4 h-4 text-[#808080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nombre, marca (Dior, Creed, YSL...), nota o código"
                    className="w-full min-h-[46px] pl-10 pr-10 py-2.5 bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] text-base sm:text-sm text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212] focus:bg-white transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#808080] hover:text-[#000000] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Filter Row 1: Olfactory Families */}
                <div className="mb-3">
                  <div className="text-xs font-medium text-[#666666] mb-2">
                    Familia olfativa
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {familyStats.map((fam) => {
                      const active = selectedFamily === fam.name;
                      return (
                        <button
                          key={fam.name}
                          type="button"
                          onClick={() => setSelectedFamily(fam.name)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-[8px] text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer inline-flex items-center gap-2 border ${
                            active
                              ? 'bg-[#121212] border-[#121212] text-white'
                              : 'bg-[#f9f9fa] border-[#eaebee] text-[#333333] hover:border-[#999999]'
                          }`}
                        >
                          {fam.name !== 'Todos' && (
                            <span
                              className={`w-2 h-2 rounded-[2px] ${getFamilySwatchColor(fam.name)} shrink-0`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{fam.name}</span>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              active ? 'text-white/75' : 'text-[#808080]'
                            }`}
                          >
                            {fam.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Filter Row 2: Popular Designer Brands */}
                {topBrands.length > 2 && (
                  <div className="mb-5">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-[#666666]">
                        Casa / Inspiración popular
                      </span>
                      {hasActiveAromaFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedFamily('Todos');
                            setSelectedBrand('Todas');
                          }}
                          className="text-xs font-medium text-[#000000] underline cursor-pointer"
                        >
                          Limpiar filtros
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      {topBrands.map((brand) => {
                        const active = selectedBrand === brand;
                        return (
                          <button
                            key={brand}
                            type="button"
                            onClick={() => setSelectedBrand(brand)}
                            className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                              active
                                ? 'bg-[#cfe7ed] text-[#000000] border-[#121212]'
                                : 'bg-white border-[#eaebee] text-[#4d4d4d] hover:border-[#999999] hover:text-[#000000]'
                            }`}
                          >
                            {brand}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Aroma Cards Grid */}
                {filteredAromas.length === 0 ? (
                  <div className="py-12 px-4 text-center border border-dashed border-[#eaebee] rounded-[8px] bg-[#f9f9fa]">
                    <p className="text-sm text-[#000000] font-semibold mb-1">
                      No encontramos aromas con esos filtros
                    </p>
                    <p className="text-sm text-[#666666] mb-4">
                      Prueba limpiando la búsqueda o cambiando la familia olfativa.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedFamily('Todos');
                        setSelectedBrand('Todas');
                        setOnlyAvailable(false);
                      }}
                      className="min-h-[44px] px-5 py-2 text-sm font-medium bg-[#121212] text-white rounded-[12px] shadow-pixso-btn hover:bg-[#292929] transition-colors cursor-pointer"
                    >
                      Ver todo el catálogo
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:max-h-[580px] lg:overflow-y-auto lg:pr-1">
                    {filteredAromas.map((aroma) => {
                      const isIndividualSelected =
                        effectiveMode === 'individual' &&
                        selectedAroma?.codigo === aroma.codigo;
                      const pkgEntry = packageAromas.find((p) => p.codigo === aroma.codigo);

                      return (
                        <div
                          key={aroma.id}
                          onClick={() => {
                            if (!aroma.available) return;
                            if (effectiveMode === 'individual') {
                              setSelectedAroma(aroma);
                              onNotify(`Elegiste ${aroma.nombre}`);
                            }
                          }}
                          className={`rounded-[8px] border p-4 flex flex-col justify-between transition-all ${
                            !aroma.available
                              ? 'bg-[#f9f9fa] border-[#eaebee] opacity-60'
                              : isIndividualSelected || pkgEntry
                              ? 'bg-[#cfe7ed]/45 border-[#121212]'
                              : 'bg-white border-[#eaebee] hover:border-[#999999]'
                          } ${aroma.available && effectiveMode === 'individual' ? 'cursor-pointer active:scale-[0.99]' : ''}`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                              <span className="inline-flex items-center gap-1.5 font-mono text-[#000000] font-medium">
                                <span
                                  className={`w-2 h-2 rounded-[2px] ${getFamilySwatchColor(aroma.familia)}`}
                                  aria-hidden="true"
                                />
                                <span>{aroma.codigo}</span>
                              </span>
                              <span className="text-[#666666] truncate">
                                {aroma.brand} · {aroma.familia}
                              </span>
                            </div>
                            <h4 className="text-base font-semibold text-[#000000] leading-snug mb-1">
                              {aroma.nombre}
                            </h4>
                            {aroma.caracter_energetico && (
                              <p className="text-sm text-[#666666] line-clamp-2 leading-snug">
                                {aroma.caracter_energetico}
                              </p>
                            )}
                          </div>

                          <div className="mt-4 pt-3 border-t border-[#eaebee] flex items-center justify-between gap-2">
                            {!aroma.available ? (
                              <span className="text-xs text-[#808080] font-medium">
                                Temporalmente agotado
                              </span>
                            ) : effectiveMode === 'individual' ? (
                              isIndividualSelected ? (
                                <div className="flex items-center gap-2 w-full">
                                  <span className="flex-1 text-xs font-semibold text-[#000000] inline-flex items-center gap-1">
                                    <Check className="w-4 h-4 shrink-0" />
                                    <span>Seleccionado</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      goToStep(3);
                                    }}
                                    className="min-h-[38px] px-4 py-1.5 rounded-[12px] bg-[#121212] text-white text-xs font-medium hover:bg-[#292929] shadow-pixso-btn inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <span>Continuar</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAroma(aroma);
                                    onNotify(`Elegiste ${aroma.nombre}`);
                                  }}
                                  className="w-full min-h-[40px] py-2 px-4 rounded-[12px] text-sm font-medium bg-[#f9f9fa] border border-[#eaebee] text-[#000000] hover:bg-[#121212] hover:text-white hover:border-[#121212] transition-colors cursor-pointer"
                                >
                                  Elegir este aroma
                                </button>
                              )
                            ) : pkgEntry ? (
                              <div className="flex items-center justify-between w-full gap-2">
                                <span className="text-xs font-semibold text-[#000000] tabular-nums">
                                  En paquete · ×{pkgEntry.quantity}
                                </span>
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handlePackageQty(aroma.codigo, -1)}
                                    aria-label={`Quitar uno de ${aroma.nombre}`}
                                    className="w-9 h-9 rounded-[8px] border border-[#eaebee] bg-white flex items-center justify-center text-[#000000] hover:border-[#999999] cursor-pointer"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={totalPackageUnits >= packageRule.required}
                                    onClick={() => handlePackageQty(aroma.codigo, 1)}
                                    aria-label={`Añadir uno más de ${aroma.nombre}`}
                                    className="w-9 h-9 rounded-[8px] bg-[#121212] text-white flex items-center justify-center hover:bg-[#292929] disabled:opacity-35 cursor-pointer"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between w-full gap-2">
                                <span className="text-xs text-[#666666]">Disponible</span>
                                <button
                                  type="button"
                                  disabled={totalPackageUnits >= packageRule.required}
                                  onClick={() => handleAddPackageAroma(aroma)}
                                  className="min-h-[38px] py-1.5 px-4 rounded-[12px] text-xs font-medium bg-[#121212] text-white hover:bg-[#292929] shadow-pixso-btn disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  + Añadir
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 3: REVISAR, CUPÓN Y AÑADIR ================= */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="bg-white rounded-[8px] shadow-pixso-card p-5 sm:p-6">
                <h2 className="text-xl font-semibold text-[#000000] tracking-tight mb-4">
                  Revisión de tu selección
                </h2>

                <div className="divide-y divide-[#eaebee] text-sm">
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <span className="text-xs text-[#666666] block">Frasco y concentración</span>
                      <span className="font-semibold text-[#000000]">
                        {currentBottle?.name} ({size}) · {currentConcMeta?.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="text-xs font-medium text-[#000000] underline py-1.5 px-2 shrink-0 cursor-pointer"
                    >
                      Cambiar
                    </button>
                  </div>

                  {effectiveMode === 'individual' && selectedAroma ? (
                    <>
                      <div className="py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <span className="text-xs text-[#666666] block">Aroma elegido</span>
                          <span className="font-semibold text-[#000000] block truncate">
                            [{selectedAroma.codigo}] {selectedAroma.nombre}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="text-xs font-medium text-[#000000] underline py-1.5 px-2 shrink-0 cursor-pointer"
                        >
                          Cambiar
                        </button>
                      </div>

                      <div className="py-4 flex items-center justify-between gap-4">
                        <div>
                          <span className="text-sm font-medium text-[#000000] block">
                            Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                          </span>
                          <span className="text-xs text-[#666666] tabular-nums">
                            +{formatMXN(feromonasExtra)} por unidad
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={withFeromonas}
                          aria-label="Activar feromonas"
                          onClick={() => setWithFeromonas((v) => !v)}
                          className={`w-12 h-7 rounded-[8px] transition-colors relative shrink-0 cursor-pointer ${
                            withFeromonas ? 'bg-[#121212]' : 'bg-[#eaebee]'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-[6px] bg-white transform transition-transform ${
                              withFeromonas ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="py-4 flex items-center justify-between gap-4">
                        <span className="text-[#4d4d4d]">Cantidad de unidades</span>
                        <div className="inline-flex items-center border border-[#eaebee] rounded-[8px] overflow-hidden bg-white">
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            aria-label="Reducir cantidad"
                            className="w-11 h-11 flex items-center justify-center text-[#000000] hover:bg-[#f9f9fa] cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-11 text-center font-mono text-sm text-[#000000] tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => q + 1)}
                            aria-label="Aumentar cantidad"
                            className="w-11 h-11 flex items-center justify-center text-[#000000] hover:bg-[#f9f9fa] cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-4">
                      <div className="flex items-center justify-between gap-4 mb-3">
                        <div>
                          <span className="text-xs text-[#666666] block">Paquete seleccionado</span>
                          <span className="font-semibold text-[#000000]">
                            Llevas {packageRule.required} · Pagas {packageRule.payFor}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="text-xs font-medium text-[#000000] underline py-1.5 px-2 shrink-0 cursor-pointer"
                        >
                          Editar aromas
                        </button>
                      </div>
                      <ul className="space-y-2">
                        {packageAromas.map((a) => (
                          <li
                            key={a.codigo}
                            className="flex items-center justify-between gap-2 text-xs text-[#000000] bg-[#f9f9fa] border border-[#eaebee] px-3.5 py-2.5 rounded-[8px]"
                          >
                            <span className="min-w-0 truncate">
                              <span className="font-mono text-[#666666] mr-1.5">{a.codigo}</span>
                              {a.nombre}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleTogglePackageFeromonas(a.codigo)}
                                className={`min-h-[32px] px-2.5 rounded-[8px] text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                                  a.withFeromonas
                                    ? 'bg-[#121212] text-white border-[#121212]'
                                    : 'bg-white text-[#4d4d4d] border-[#eaebee]'
                                }`}
                              >
                                +Fero {a.withFeromonas ? '✓' : ''}
                              </button>
                              <span className="font-mono font-medium tabular-nums">
                                ×{a.quantity}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-[#eaebee] flex items-baseline justify-between">
                  <span className="text-sm font-medium text-[#4d4d4d]">
                    Total de este artículo
                  </span>
                  <span className="text-3xl font-bold text-[#000000] tabular-nums">
                    {formatMXN(liveTotal)}
                  </span>
                </div>
              </div>

              {/* Coupon Box */}
              <div className="bg-white rounded-[8px] shadow-pixso-card p-5 sm:p-6">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#000000] mb-3">
                  <Tag className="w-4 h-4 text-[#333333]" />
                  <span>Código promocional (opcional)</span>
                </div>

                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-3 bg-[#cfe7ed] rounded-[8px] px-4 py-3 text-sm text-[#000000]">
                    <span>
                      Cupón <strong>{appliedCoupon.code}</strong> activo — {appliedCoupon.description}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveCoupon();
                        setCouponFeedback(null);
                      }}
                      className="text-xs font-medium underline py-1 cursor-pointer shrink-0"
                    >
                      Quitar
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Ej. A10N"
                        maxLength={24}
                        className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#f9f9fa] border border-[#eaebee] rounded-[8px] text-base sm:text-sm font-mono uppercase text-[#000000] placeholder:text-[#808080] focus:outline-none focus:border-[#121212] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCouponClick}
                        className="min-h-[46px] px-5 py-2.5 bg-white border border-[#eaebee] hover:border-[#999999] text-[#000000] text-sm font-medium rounded-[12px] shadow-pixso-outline transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Aplicar
                      </button>
                    </div>
                    {couponFeedback && (
                      <p
                        className={`text-xs mt-2 ${
                          couponFeedback.type === 'success' ? 'text-[#166534]' : 'text-[#b91c1c]'
                        }`}
                      >
                        {couponFeedback.text}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Live Summary Panel (Desktop) */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-24">
          <div className="bg-white rounded-[12px] shadow-pixso-card p-6">
            <div className="flex items-center gap-3.5 pb-4 border-b border-[#eaebee]">
              <div className="w-16 h-16 rounded-[8px] overflow-hidden bg-[#f9f9fa] border border-[#eaebee] shrink-0 flex items-center justify-center">
                {currentBottle ? (
                  <SafeImage
                    src={currentBottle.image}
                    alt={currentBottle.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Sparkles className="w-5 h-5 text-[#8b8c8f]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#666666]">
                  {effectiveMode === 'package'
                    ? size
                      ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                      : 'Paquete con ahorro'
                    : effectiveMode === 'individual'
                    ? 'Perfume individual'
                    : 'Configura tu perfume'}
                </div>
                <div className="text-lg font-semibold text-[#000000] truncate">
                  {currentBottle?.name || 'Frasco por elegir'}
                </div>
                <div className="text-xs text-[#666666]">
                  {size || 'Tamaño pendiente'} · {currentConcMeta?.label || 'Concentración pendiente'}
                </div>
              </div>
            </div>

            {!isStep1Complete ? (
              <div className="py-4 space-y-2.5 text-sm border-b border-[#eaebee]">
                {step1Checklist.map((row) => {
                  const isNext = nextMissingField === row.key;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => scrollToStep1Section(row.key)}
                      className="w-full flex items-center justify-between gap-2 text-left hover:opacity-80 cursor-pointer"
                    >
                      <span className="text-[#4d4d4d] inline-flex items-center gap-1.5">
                        {row.done ? (
                          <Check className="w-4 h-4 text-[#000000]" />
                        ) : (
                          <CircleDashed
                            className={`w-4 h-4 ${
                              isNext ? 'text-[#000000]' : 'text-[#999999]'
                            }`}
                          />
                        )}
                        <span>{row.label}</span>
                      </span>
                      <span
                        className={
                          row.value
                            ? 'text-[#000000] font-medium truncate max-w-[160px]'
                            : isNext
                            ? 'text-[#000000] font-semibold underline underline-offset-2'
                            : 'text-[#808080]'
                        }
                      >
                        {row.value || (isNext ? 'Elegir ahora' : 'Falta elegir')}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-4 space-y-2.5 text-sm border-b border-[#eaebee]">
                <div className="flex justify-between">
                  <span className="text-[#666666]">Precio base unitario</span>
                  <span className="font-mono text-[#000000] tabular-nums">
                    {formatMXN(baseUnitPrice)}
                  </span>
                </div>
                {effectiveMode === 'individual' ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#666666]">Aroma</span>
                      <span className="text-[#000000] font-medium truncate max-w-[170px]">
                        {selectedAroma ? selectedAroma.nombre : 'Por elegir'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Feromonas</span>
                      <span className="text-[#000000]">
                        {withFeromonas ? `+${formatMXN(feromonasExtra)}` : 'No'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Cantidad</span>
                      <span className="font-mono text-[#000000] tabular-nums">×{quantity}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Aromas elegidos</span>
                      <span className="font-mono text-[#000000] tabular-nums">
                        {totalPackageUnits} / {packageRule.required}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666666]">Ahorro del paquete</span>
                      <span className="font-mono text-[#166534] font-medium tabular-nums">
                        -{formatMXN(packageSaving)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="py-4 flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-[#666666]">
                {isStep1Complete ? 'Precio final' : 'Progreso'}
              </span>
              {isStep1Complete ? (
                <span className="text-3xl font-bold text-[#000000] tabular-nums">
                  {formatMXN(liveTotal)}
                </span>
              ) : (
                <span className="text-sm font-mono font-medium text-[#000000] tabular-nums">
                  {step1SelectedCount} de 4 opciones
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
                  aria-label="Paso anterior"
                  className="min-h-[46px] px-4 py-3 bg-white border border-[#eaebee] hover:border-[#999999] rounded-[12px] text-[#000000] shadow-pixso-outline transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleGoNext}
                className={`flex-1 min-h-[46px] py-3 px-5 rounded-[12px] text-sm font-medium transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  (step === 1 && !isStep1Complete) || (step === 2 && !canProceedToStep3)
                    ? 'bg-white border border-[#eaebee] hover:border-[#999999] text-[#000000] shadow-pixso-outline'
                    : 'bg-[#121212] text-white hover:bg-[#292929] shadow-pixso-btn'
                }`}
              >
                {step < 3 ? (
                  <>
                    <span>
                      {step === 1
                        ? isStep1Complete
                          ? 'Elegir aroma'
                          : `Faltan ${4 - step1SelectedCount}`
                        : 'Revisar pedido'}
                    </span>
                    {(step !== 1 || isStep1Complete) && <ArrowRight className="w-4 h-4" />}
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>
                      {effectiveMode === 'package' ? 'Añadir paquete' : 'Añadir al carrito'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Compact Mobile Sticky Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#faf8fd]/95 backdrop-blur-md border-t border-[#eaebee] px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
              aria-label="Paso anterior"
              className="w-11 h-11 rounded-[12px] border border-[#eaebee] bg-white flex items-center justify-center text-[#000000] shadow-pixso-outline active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs text-[#666666] truncate">
              {step === 1 &&
                (isStep1Complete
                  ? `${size} · ${currentConcMeta?.label}`
                  : `Paso 1 · ${step1SelectedCount} de 4 opciones`)}
              {step === 2 &&
                (effectiveMode === 'package'
                  ? `Paquete ${totalPackageUnits}/${packageRule.required} aromas`
                  : selectedAroma
                  ? selectedAroma.nombre
                  : 'Elige un aroma')}
              {step === 3 &&
                (effectiveMode === 'package'
                  ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                  : `${selectedAroma?.nombre || ''} · ×${quantity}`)}
            </div>
            {step === 1 && !isStep1Complete ? (
              <div className="text-sm font-semibold text-[#000000] leading-tight truncate">
                {nextMissingField === 'size' && 'Falta elegir tamaño'}
                {nextMissingField === 'mode' && 'Falta elegir modalidad'}
                {nextMissingField === 'conc' && 'Falta elegir concentración'}
                {nextMissingField === 'bottle' && 'Falta elegir frasco'}
              </div>
            ) : (
              <div className="text-xl font-bold text-[#000000] leading-tight tabular-nums">
                {formatMXN(liveTotal)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleGoNext}
            className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-[12px] text-sm font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
              (step === 1 && !isStep1Complete) || (step === 2 && !canProceedToStep3)
                ? 'bg-white border border-[#eaebee] text-[#000000] shadow-pixso-outline'
                : 'bg-[#121212] text-white shadow-pixso-btn'
            }`}
          >
            <span>
              {step === 1
                ? isStep1Complete
                  ? 'Elegir aroma'
                  : `Faltan ${4 - step1SelectedCount}`
                : step === 2
                ? canProceedToStep3
                  ? 'Revisar'
                  : effectiveMode === 'package'
                  ? `Faltan ${packageRule.required - totalPackageUnits}`
                  : 'Elige aroma'
                : effectiveMode === 'package'
                ? 'Añadir paquete'
                : 'Añadir'}
            </span>
            {step < 3 && (step !== 1 || isStep1Complete) && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
