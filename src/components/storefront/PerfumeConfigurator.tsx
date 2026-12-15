import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Gift,
  Info,
  Minus,
  Plus,
  Search,
  ShoppingBag,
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

  const baseUnitPrice =
    size && conc && currentBottle ? getUnitBasePrice(config, size, conc, currentBottle) : 0;
  const feromonasExtra = baseUnitPrice * config.feromonasRate;

  const totalPackageUnits = useMemo(
    () => packageAromas.reduce((sum, item) => sum + item.quantity, 0),
    [packageAromas]
  );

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

  const families = useMemo(() => {
    const unique = Array.from(new Set(aromas.map((a) => a.familia).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'es')
    );
    return ['Todos', ...unique];
  }, [aromas]);

  const filteredAromas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return aromas
      .filter((a) => {
        if (selectedFamily !== 'Todos' && a.familia !== selectedFamily) return false;
        if (!q) return true;
        return (
          a.codigo.toLowerCase().includes(q) ||
          a.nombre.toLowerCase().includes(q) ||
          a.brand.toLowerCase().includes(q) ||
          a.familia.toLowerCase().includes(q) ||
          (a.caracter_energetico || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.available) - Number(a.available));
  }, [aromas, searchQuery, selectedFamily]);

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
      onNotify('Paquete completo. Puedes continuar al resumen.');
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
    if (!size) return 'Primero selecciona el tamaño (30 ml o 100 ml)';
    if (!effectiveMode) return 'Selecciona unidad individual o paquete';
    if (!conc) return 'Elige el nivel de concentración';
    if (!currentBottle) return 'Selecciona un diseño de frasco para ver el precio';
    return 'Completa todas las opciones del paso 1';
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-10 pb-28 lg:pb-16">
      {/* Compact Editorial Hero Split (Hidden on mobile during Steps 2 & 3 to maximize workspace) */}
      <section
        className={`${
          step === 1 ? 'grid' : 'hidden lg:grid'
        } grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-10 items-stretch mb-5 sm:mb-8 lg:mb-10 pb-5 sm:pb-8 border-b border-[#e8e2d8]`}
      >
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-[11px] sm:text-xs tracking-[0.2em] uppercase text-[#97783f] font-medium mb-1.5 sm:mb-2">
            Alta Perfumería Concentrada
          </p>
          <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-normal text-[#111111] tracking-tight leading-[1.12] mb-2 sm:mb-3">
            {config.heroTitle}
          </h2>
          <p className="text-xs sm:text-base text-[#66615a] leading-relaxed max-w-xl mb-3 sm:mb-5">
            {config.heroSubtitle}. Arma tu fragancia individual o paquete en 3 pasos rápidos.
          </p>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs text-[#66615a]">
            <span className="text-[#111111] font-medium">★ {config.ratingText}</span>
            <span aria-hidden="true">·</span>
            <span>Envío gratis desde {formatMXN(config.freeShippingThreshold)}</span>
            <span aria-hidden="true">·</span>
            <span>{aromas.filter((a) => a.available).length} aromas</span>
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="aspect-[21/9] sm:aspect-[16/9] lg:h-full lg:min-h-[240px] w-full overflow-hidden rounded-xl bg-[#f3efe8] border border-[#e8e2d8]">
            <SafeImage
              src={config.heroImage}
              alt={config.heroTitle}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 3-Step Agile Stepper Bar */}
      <nav
        ref={stepperRef}
        aria-label="Pasos de configuración"
        className="mb-5 sm:mb-8 scroll-mt-16 sm:scroll-mt-20"
      >
        <div className="grid grid-cols-3 gap-1.5 sm:gap-4 p-1.5 bg-[#f5f2ec] border border-[#e8e2d8] rounded-xl">
          {[
            { num: 1 as const, shortLabel: '1. Frasco', label: '01. Formato y frasco' },
            { num: 2 as const, shortLabel: '2. Aroma', label: '02. Catálogo de aromas' },
            { num: 3 as const, shortLabel: '3. Listo', label: '03. Revisar y añadir' },
          ].map((item) => {
            const isActive = step === item.num;
            const isCompleted =
              (item.num === 1 && step > 1) ||
              (item.num === 2 && step > 2 && canProceedToStep3);
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => {
                  if ((item.num === 2 || item.num === 3) && !isStep1Complete) {
                    onNotify(getMissingStep1Message());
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
                className={`min-h-[44px] flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111111] text-white shadow-sm'
                    : isCompleted
                    ? 'bg-white text-[#111111] border border-[#e8e2d8]'
                    : 'text-[#66615a] hover:text-[#111111]'
                }`}
              >
                {isCompleted && !isActive && <Check className="w-3.5 h-3.5 text-[#97783f] shrink-0" />}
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
        <div className="lg:col-span-8 space-y-8">
          {/* ================= STEP 1: FORMATO, CONCENTRACIÓN Y FRASCO ================= */}
          {step === 1 && (
            <div className="space-y-6 sm:space-y-8">
              {/* Size + Mode Selection */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
                  <div>
                    <h3 className="font-serif text-2xl text-[#111111]">
                      1. Presentación y modalidad
                    </h3>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      Elige el volumen del frasco y si deseas compra individual o paquete. Verás el precio exacto al completar tus 4 elecciones.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-5">
                  {(['30ml', '100ml'] as BottleSize[]).map((s) => {
                    const active = size === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => handleSizeChange(s)}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-[#fcfaf7] text-[#111111] border-[#e8e2d8] hover:border-[#111111]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-lg font-medium">{s === '30ml' ? '30 ml' : '100 ml'}</span>
                          {active && (
                            <span className="w-5 h-5 rounded-full bg-[#b8975a] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs mt-1 ${
                            active ? 'text-white/75' : 'text-[#66615a]'
                          }`}
                        >
                          {s === '30ml'
                            ? 'Portátil · Ideal para llevar y probar aromas'
                            : 'Tamaño boutique · Mayor rendimiento'}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#efeae2]">
                  <button
                    type="button"
                    onClick={() => handleModeChange('individual')}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                      effectiveMode === 'individual'
                        ? 'border-[#111111] bg-[#fcfaf7] ring-1 ring-[#111111]'
                        : 'border-[#e8e2d8] bg-white hover:border-[#b8975a]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-[#111111]">Unidad individual</span>
                      {effectiveMode === 'individual' && (
                        <Check className="w-4 h-4 text-[#111111] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[#66615a]">
                      Personaliza 1 aroma y elige cantidad en el resumen final.
                    </p>
                  </button>

                  {packageAvailable && (
                    <button
                      type="button"
                      onClick={() => handleModeChange('package')}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                        effectiveMode === 'package'
                          ? 'border-[#b8975a] bg-[#fffdf8] ring-1 ring-[#b8975a]'
                          : 'border-[#e8e2d8] bg-white hover:border-[#b8975a]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-medium text-[#111111] inline-flex items-center gap-1.5">
                          <Gift className="w-4 h-4 text-[#b8975a]" />
                          {size
                            ? `Paquete ${packageRule.required}×${packageRule.payFor} (${size})`
                            : 'Paquete con ahorro'}
                        </span>
                        {effectiveMode === 'package' && (
                          <Check className="w-4 h-4 text-[#b8975a] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#66615a]">
                        {size
                          ? `Llevas ${packageRule.required}, pagas ${packageRule.payFor}${
                              packageRule.freeShipping ? ' · Envío gratis' : ''
                            }`
                          : 'Llevas más perfumes pagando menos · Incluye beneficio especial'}
                      </p>
                    </button>
                  )}
                </div>
              </div>

              {/* Concentration Selection */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <h3 className="font-serif text-2xl text-[#111111] mb-1">
                  2. Nivel de concentración
                </h3>
                <p className="text-xs text-[#66615a] mb-5">
                  Mayor porcentaje de esencia ofrece más proyección y permanencia en piel.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {CONCENTRATIONS.map((c) => {
                    const active = conc === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setConc(c.key)}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[104px] ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-[#fcfaf7] text-[#111111] border-[#e8e2d8] hover:border-[#111111]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-2.5">
                            <div className="flex items-center gap-1" aria-hidden="true">
                              {[1, 2, 3, 4].map((dot) => (
                                <span
                                  key={dot}
                                  className={`w-2 h-2 rounded-full ${
                                    dot <= c.intensity
                                      ? active
                                        ? 'bg-[#d4b483]'
                                        : 'bg-[#111111]'
                                      : active
                                      ? 'bg-white/20'
                                      : 'bg-[#dcd5c9]'
                                  }`}
                                />
                              ))}
                            </div>
                            {active && <Check className="w-3.5 h-3.5 text-[#d4b483] shrink-0" />}
                          </div>
                          <div className="text-sm font-medium leading-tight">{c.label}</div>
                          <div
                            className={`text-[11px] mt-1 ${
                              active ? 'text-white/70' : 'text-[#66615a]'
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

              {/* Bottle Style Selection */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-4 mb-5">
                  <div>
                    <h3 className="font-serif text-2xl text-[#111111]">
                      3. Diseño de frasco {size ? `(${size})` : ''}
                    </h3>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      Selecciona el envase que prefieres para revelar tu precio final.
                    </p>
                  </div>
                </div>

                {!size ? (
                  <div className="py-10 px-4 text-center border border-dashed border-[#e8e2d8] rounded-xl bg-[#fcfaf7]">
                    <p className="text-sm text-[#111111] font-medium mb-1">
                      Primero selecciona el tamaño (30 ml o 100 ml)
                    </p>
                    <p className="text-xs text-[#66615a]">
                      Los diseños de frasco disponibles aparecerán automáticamente aquí.
                    </p>
                  </div>
                ) : sizeBottles.length === 0 ? (
                  <p className="text-sm text-[#66615a] py-8 text-center">
                    No hay frascos activos configurados para {size}.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                    {sizeBottles.map((bottle) => {
                      const active = currentBottle?.id === bottle.id;
                      return (
                        <button
                          key={bottle.id}
                          type="button"
                          onClick={() => setSelectedBottleId(bottle.id)}
                          className={`group relative rounded-xl border p-2.5 sm:p-3 text-left transition-all active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'border-[#111111] bg-white ring-1 ring-[#111111]'
                              : 'border-[#e8e2d8] bg-[#fcfaf7] hover:border-[#b8975a]'
                          }`}
                        >
                          {active && (
                            <span
                              aria-label="Seleccionado"
                              className="absolute top-4 right-4 z-10 w-6 h-6 rounded-full bg-[#111111] text-white flex items-center justify-center shadow-sm"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <div className="aspect-square w-full overflow-hidden rounded-lg bg-[#f3efe8] mb-2.5">
                            <SafeImage
                              src={bottle.image}
                              alt={bottle.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          </div>
                          <div className="text-xs font-medium text-[#111111] line-clamp-1">
                            {bottle.name}
                          </div>
                          <div className="text-[11px] text-[#66615a] mt-0.5">
                            {active ? 'Frasco elegido' : 'Tocar para elegir'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Final Step 1 Price Reveal Card */}
              {isStep1Complete && currentBottle && currentConcMeta ? (
                <div className="bg-[#111111] text-white rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-[0.2em] text-[#d4b483] font-medium mb-1">
                      Precio final configurado
                    </div>
                    <div className="font-serif text-3xl sm:text-4xl text-white tabular-nums leading-none mb-2">
                      {formatMXN(liveTotal)}
                    </div>
                    <p className="text-xs text-white/75 leading-relaxed">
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
                    className="min-h-[48px] px-6 py-3 bg-[#b8975a] hover:bg-[#97783f] text-white text-xs font-medium uppercase tracking-widest rounded-xl inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Elegir aroma</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="bg-[#f5f2ec] border border-[#e8e2d8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#111111]">
                      Completa tus 4 opciones para ver el precio final
                    </div>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      Llevas {step1SelectedCount} de 4: tamaño, modalidad, concentración y diseño de frasco.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" aria-label={`${step1SelectedCount} de 4 opciones completadas`}>
                    {[1, 2, 3, 4].map((idx) => (
                      <span
                        key={idx}
                        className={`h-2 w-7 rounded-full transition-colors ${
                          idx <= step1SelectedCount ? 'bg-[#111111]' : 'bg-[#dcd5c9]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= STEP 2: CATÁLOGO VISUAL DE AROMAS ================= */}
          {step === 2 && (
            <div className="space-y-4 sm:space-y-6">
              {/* Individual Selected Aroma Quick Card (Visible immediately at top on mobile & desktop) */}
              {effectiveMode === 'individual' && selectedAroma && (
                <div className="bg-[#111111] text-white rounded-xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-[#d4b483]">
                        Aroma elegido · {selectedAroma.codigo} · {selectedAroma.brand}
                      </div>
                      <div className="font-serif text-xl sm:text-2xl leading-snug truncate">
                        {selectedAroma.nombre}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="min-h-[40px] px-3.5 py-2 bg-[#b8975a] hover:bg-[#97783f] text-white text-xs font-medium uppercase tracking-wider rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      <span>Revisar</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white">
                        Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                      </div>
                      <div className="text-[11px] text-white/70 tabular-nums">
                        +{formatMXN(feromonasExtra)} por unidad
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={withFeromonas}
                      aria-label="Activar feromonas"
                      onClick={() => setWithFeromonas((v) => !v)}
                      className={`w-12 h-7 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                        withFeromonas ? 'bg-[#b8975a]' : 'bg-white/25'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                          withFeromonas ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* Package Builder Progress Bar (Collapsible on mobile to keep catalog accessible) */}
              {effectiveMode === 'package' && (
                <div className="bg-[#fffdf8] border border-[#e5d8bc] rounded-xl p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#111111]">
                        Paquete {packageRule.required}×{packageRule.payFor} ({size} · {currentConcMeta?.label})
                      </h3>
                      <p className="text-xs text-[#66615a]">
                        {totalPackageUnits < packageRule.required
                          ? `Elige ${packageRule.required - totalPackageUnits} ${
                              packageRule.required - totalPackageUnits === 1 ? 'aroma más' : 'aromas más'
                            } del catálogo.`
                          : 'Paquete completo. Toca Revisar para continuar.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-mono font-semibold text-[#97783f] tabular-nums">
                        {totalPackageUnits} / {packageRule.required}
                      </span>
                      {packageAromas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPackageListOpen((v) => !v)}
                          aria-label={packageListOpen ? 'Ocultar seleccionados' : 'Ver seleccionados'}
                          className="w-8 h-8 rounded-lg border border-[#e5d8bc] bg-white flex items-center justify-center text-[#66615a] cursor-pointer"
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

                  <div className="h-1.5 bg-[#eee6d5] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#b8975a] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (totalPackageUnits / packageRule.required) * 100)}%`,
                      }}
                    />
                  </div>

                  {packageAromas.length > 0 && packageListOpen && (
                    <div className="space-y-2 mt-3.5">
                      {packageAromas.map((item) => (
                        <div
                          key={item.codigo}
                          className="flex items-center justify-between gap-2 bg-white border border-[#ece6db] rounded-lg px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-[#66615a] font-mono truncate">
                              {item.codigo} · {item.brand}
                            </div>
                            <div className="text-sm font-medium text-[#111111] truncate">
                              {item.nombre}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleTogglePackageFeromonas(item.codigo)}
                              title={`Feromonas +${Math.round(config.feromonasRate * 100)}%`}
                              className={`min-h-[38px] px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                                item.withFeromonas
                                  ? 'bg-[#b8975a] text-white border-[#b8975a]'
                                  : 'bg-white text-[#66615a] border-[#e8e2d8] hover:border-[#111111]'
                              }`}
                            >
                              F {item.withFeromonas ? '✓' : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePackageQty(item.codigo, -1)}
                              aria-label="Restar unidad"
                              className="w-9 h-9 rounded-lg border border-[#e8e2d8] flex items-center justify-center text-[#111111] hover:bg-[#f5f2ec] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center text-sm font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handlePackageQty(item.codigo, 1)}
                              disabled={totalPackageUnits >= packageRule.required}
                              aria-label="Sumar unidad"
                              className="w-9 h-9 rounded-lg border border-[#e8e2d8] flex items-center justify-center text-[#111111] hover:bg-[#f5f2ec] disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Search & Olfactory Family Filter */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-4 sm:p-6">
                <div className="flex items-center justify-between gap-3 mb-3.5">
                  <div>
                    <h3 className="font-serif text-2xl text-[#111111]">
                      {effectiveMode === 'package'
                        ? 'Elige los aromas de tu paquete'
                        : 'Elige tu aroma'}
                    </h3>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      {filteredAromas.filter((a) => a.available).length} disponibles · Toca uno para seleccionarlo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAvailabilityInfo}
                    aria-label="Información de disponibilidad"
                    className="min-h-[40px] px-2.5 inline-flex items-center gap-1.5 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer shrink-0"
                  >
                    <Info className="w-4 h-4 text-[#b8975a]" />
                    <span className="hidden sm:inline">Disponibilidad</span>
                  </button>
                </div>

                {/* Search Box (16px on mobile to prevent iOS auto-zoom) */}
                <div className="relative mb-3">
                  <Search className="w-4 h-4 text-[#66615a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar aroma, marca (Dior, Creed...) o código"
                    className="w-full min-h-[46px] pl-10 pr-10 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm text-[#111111] placeholder:text-[#9c958b] focus:outline-none focus:border-[#111111] focus:bg-white transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#66615a] hover:text-[#111111] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Olfactory Family Filter Controls */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-4">
                  {families.map((fam) => {
                    const active = selectedFamily === fam;
                    return (
                      <button
                        key={fam}
                        type="button"
                        onClick={() => setSelectedFamily(fam)}
                        className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#111111] text-white'
                            : 'bg-[#f5f2ec] text-[#66615a] hover:text-[#111111]'
                        }`}
                      >
                        {fam}
                      </button>
                    );
                  })}
                </div>

                {/* Visual Aroma Cards Grid (Native page scroll on mobile, inner scroll on desktop lg+) */}
                {filteredAromas.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-[#e8e2d8] rounded-xl">
                    <p className="text-sm text-[#111111] font-medium mb-1">
                      No encontramos aromas con ese criterio
                    </p>
                    <p className="text-xs text-[#66615a] mb-4">
                      Intenta con otro nombre, marca o muestra todas las familias olfativas.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedFamily('Todos');
                      }}
                      className="min-h-[44px] px-4 py-2 text-xs font-medium border border-[#111111] rounded-lg hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                    >
                      Ver todo el catálogo
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:max-h-[560px] lg:overflow-y-auto lg:pr-1">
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
                          className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${
                            !aroma.available
                              ? 'bg-[#f9f7f4] border-[#ece7df] opacity-60'
                              : isIndividualSelected || pkgEntry
                              ? 'bg-[#fffdf8] border-[#111111] ring-1 ring-[#111111]/10'
                              : 'bg-white border-[#e8e2d8] hover:border-[#b8975a]'
                          } ${aroma.available && effectiveMode === 'individual' ? 'cursor-pointer active:scale-[0.99]' : ''}`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#66615a] mb-1">
                              <span className="font-mono text-[#111111] font-medium">
                                {aroma.codigo}
                              </span>
                              <span className="truncate">
                                {aroma.brand} · {aroma.familia}
                              </span>
                            </div>
                            <h4 className="font-serif text-lg text-[#111111] font-medium leading-snug mb-1">
                              {aroma.nombre}
                            </h4>
                            {aroma.caracter_energetico && (
                              <p className="text-xs text-[#66615a] line-clamp-2 leading-relaxed">
                                {aroma.caracter_energetico}
                              </p>
                            )}
                          </div>

                          <div className="mt-3.5 pt-3 border-t border-[#f0ebe2] flex items-center justify-between gap-2">
                            {!aroma.available ? (
                              <span className="text-xs text-[#9c4221] font-medium">
                                Temporalmente agotado
                              </span>
                            ) : effectiveMode === 'individual' ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedAroma(aroma);
                                  onNotify(`Elegiste ${aroma.nombre}`);
                                }}
                                className={`w-full min-h-[42px] py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                                  isIndividualSelected
                                    ? 'bg-[#111111] text-white'
                                    : 'bg-[#f5f2ec] text-[#111111] hover:bg-[#111111] hover:text-white'
                                }`}
                              >
                                {isIndividualSelected && <Check className="w-3.5 h-3.5 text-[#d4b483]" />}
                                <span>
                                  {isIndividualSelected ? 'Aroma seleccionado' : 'Seleccionar aroma'}
                                </span>
                              </button>
                            ) : pkgEntry ? (
                              <div className="flex items-center justify-between w-full gap-2">
                                <span className="text-xs font-medium text-[#97783f] tabular-nums">
                                  En paquete: ×{pkgEntry.quantity}
                                </span>
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handlePackageQty(aroma.codigo, -1)}
                                    aria-label={`Quitar uno de ${aroma.nombre}`}
                                    className="w-10 h-10 rounded-lg border border-[#e8e2d8] bg-white flex items-center justify-center text-[#111111] hover:bg-[#f5f2ec] cursor-pointer"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={totalPackageUnits >= packageRule.required}
                                    onClick={() => handlePackageQty(aroma.codigo, 1)}
                                    aria-label={`Añadir uno más de ${aroma.nombre}`}
                                    className="w-10 h-10 rounded-lg bg-[#111111] text-white flex items-center justify-center hover:bg-[#2a2a2a] disabled:opacity-35 cursor-pointer"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between w-full gap-2">
                                <span className="text-xs text-[#66615a]">Disponible</span>
                                <button
                                  type="button"
                                  disabled={totalPackageUnits >= packageRule.required}
                                  onClick={() => handleAddPackageAroma(aroma)}
                                  className="min-h-[40px] py-2 px-4 rounded-lg text-xs font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap"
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
            <div className="space-y-5 sm:space-y-6">
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <h3 className="font-serif text-2xl text-[#111111] mb-4">
                  Revisión de tu selección
                </h3>

                <div className="divide-y divide-[#f0ebe2] text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <span className="text-xs text-[#66615a] block">Frasco y concentración</span>
                      <span className="font-medium text-[#111111]">
                        {currentBottle?.name} ({size}) · {currentConcMeta?.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="text-xs font-medium text-[#97783f] hover:text-[#111111] underline py-1.5 px-2 shrink-0 cursor-pointer"
                    >
                      Cambiar
                    </button>
                  </div>

                  {effectiveMode === 'individual' && selectedAroma ? (
                    <>
                      <div className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <span className="text-xs text-[#66615a] block">Aroma elegido</span>
                          <span className="font-medium text-[#111111] block truncate">
                            [{selectedAroma.codigo}] {selectedAroma.nombre}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="text-xs font-medium text-[#97783f] hover:text-[#111111] underline py-1.5 px-2 shrink-0 cursor-pointer"
                        >
                          Cambiar
                        </button>
                      </div>

                      <div className="py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <span className="text-sm font-medium text-[#111111] block">
                            Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                          </span>
                          <span className="text-xs text-[#66615a] tabular-nums">
                            +{formatMXN(feromonasExtra)} por unidad
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={withFeromonas}
                          aria-label="Activar feromonas"
                          onClick={() => setWithFeromonas((v) => !v)}
                          className={`w-12 h-7 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                            withFeromonas ? 'bg-[#b8975a]' : 'bg-[#d5cfc5]'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                              withFeromonas ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="py-4 flex items-center justify-between gap-4">
                        <span className="text-[#66615a]">Cantidad de unidades</span>
                        <div className="inline-flex items-center border border-[#e8e2d8] rounded-xl overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            aria-label="Reducir cantidad"
                            className="w-11 h-11 flex items-center justify-center hover:bg-[#f5f2ec] cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-11 text-center font-mono text-sm tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => q + 1)}
                            aria-label="Aumentar cantidad"
                            className="w-11 h-11 flex items-center justify-center hover:bg-[#f5f2ec] cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-3">
                      <div className="flex items-center justify-between gap-4 mb-2">
                        <div>
                          <span className="text-xs text-[#66615a] block">Paquete seleccionado</span>
                          <span className="font-medium text-[#97783f]">
                            Llevas {packageRule.required} · Pagas {packageRule.payFor}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="text-xs font-medium text-[#97783f] hover:text-[#111111] underline py-1.5 px-2 shrink-0 cursor-pointer"
                        >
                          Editar aromas
                        </button>
                      </div>
                      <ul className="space-y-2 pt-2">
                        {packageAromas.map((a) => (
                          <li
                            key={a.codigo}
                            className="flex items-center justify-between gap-2 text-xs text-[#111111] bg-[#fcfaf7] px-3 py-2.5 rounded-lg"
                          >
                            <span className="min-w-0 truncate">
                              <span className="font-mono text-[#66615a] mr-1.5">{a.codigo}</span>
                              {a.nombre}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleTogglePackageFeromonas(a.codigo)}
                                className={`min-h-[32px] px-2.5 rounded-md text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                                  a.withFeromonas
                                    ? 'bg-[#b8975a] text-white border-[#b8975a]'
                                    : 'bg-white text-[#66615a] border-[#e8e2d8]'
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

                <div className="mt-5 pt-4 border-t border-[#b8975a]/50 flex items-baseline justify-between">
                  <span className="text-xs uppercase tracking-widest text-[#66615a] font-medium">
                    Total de este artículo
                  </span>
                  <span className="font-serif text-3xl text-[#111111] tabular-nums">
                    {formatMXN(liveTotal)}
                  </span>
                </div>
              </div>

              {/* Coupon Box */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <div className="flex items-center gap-2 text-sm font-medium text-[#111111] mb-3">
                  <Tag className="w-4 h-4 text-[#b8975a]" />
                  <span>Código promocional (opcional)</span>
                </div>

                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-3 bg-[#f1f9f4] border border-[#b7e2c7] rounded-lg px-4 py-3 text-sm text-[#166534]">
                    <span>
                      Cupón <strong>{appliedCoupon.code}</strong> activo — {appliedCoupon.description}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveCoupon();
                        setCouponFeedback(null);
                      }}
                      className="text-xs underline py-1 cursor-pointer shrink-0"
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
                        className="flex-1 min-h-[46px] px-4 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-xl text-base sm:text-sm font-mono uppercase tracking-wider focus:outline-none focus:border-[#111111] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCouponClick}
                        className="min-h-[46px] px-5 py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-xl hover:bg-[#2a2a2a] transition-colors cursor-pointer whitespace-nowrap"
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
          <div className="bg-white border border-[#e8e2d8] rounded-xl p-6">
            <div className="flex items-center gap-3 pb-4 border-b border-[#f0ebe2]">
              <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#f3efe8] shrink-0 flex items-center justify-center">
                {currentBottle ? (
                  <SafeImage
                    src={currentBottle.image}
                    alt={currentBottle.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ShoppingBag className="w-5 h-5 text-[#9c958b]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs text-[#97783f] uppercase tracking-wider font-medium">
                  {effectiveMode === 'package'
                    ? size
                      ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                      : 'Paquete ahorro'
                    : effectiveMode === 'individual'
                    ? 'Perfume individual'
                    : 'Configura tu perfume'}
                </div>
                <div className="font-serif text-xl text-[#111111] truncate">
                  {currentBottle?.name || 'Frasco por elegir'}
                </div>
                <div className="text-xs text-[#66615a]">
                  {size || 'Tamaño pendiente'} · {currentConcMeta?.label || 'Concentración pendiente'}
                </div>
              </div>
            </div>

            {!isStep1Complete ? (
              <div className="py-4 space-y-2.5 text-xs border-b border-[#f0ebe2]">
                {[
                  { label: 'Tamaño', value: size ? (size === '30ml' ? '30 ml' : '100 ml') : null },
                  {
                    label: 'Modalidad',
                    value:
                      effectiveMode === 'package'
                        ? size
                          ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                          : 'Paquete'
                        : effectiveMode === 'individual'
                        ? 'Individual'
                        : null,
                  },
                  { label: 'Concentración', value: currentConcMeta?.label || null },
                  { label: 'Frasco', value: currentBottle?.name || null },
                ].map((row) => (
                  <div key={row.label} className="flex justify-between gap-2">
                    <span className="text-[#66615a]">{row.label}</span>
                    <span
                      className={
                        row.value
                          ? 'text-[#111111] font-medium truncate max-w-[160px]'
                          : 'text-[#9c958b]'
                      }
                    >
                      {row.value || 'Pendiente'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-4 space-y-2.5 text-xs border-b border-[#f0ebe2]">
                <div className="flex justify-between">
                  <span className="text-[#66615a]">Precio base unitario</span>
                  <span className="font-mono text-[#111111] tabular-nums">
                    {formatMXN(baseUnitPrice)}
                  </span>
                </div>
                {effectiveMode === 'individual' ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#66615a]">Aroma</span>
                      <span className="text-[#111111] font-medium truncate max-w-[180px]">
                        {selectedAroma ? selectedAroma.nombre : 'Por elegir'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#66615a]">Feromonas</span>
                      <span className="text-[#111111]">
                        {withFeromonas ? `+${formatMXN(feromonasExtra)}` : 'No'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#66615a]">Cantidad</span>
                      <span className="font-mono text-[#111111] tabular-nums">×{quantity}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#66615a]">Aromas elegidos</span>
                      <span className="font-mono text-[#111111] tabular-nums">
                        {totalPackageUnits} / {packageRule.required}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#66615a]">Ahorro del paquete</span>
                      <span className="font-mono text-[#166534] tabular-nums">
                        -{formatMXN(packageSaving)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="py-4 flex items-baseline justify-between gap-2">
              <span className="text-xs uppercase tracking-widest text-[#66615a]">
                {isStep1Complete ? 'Precio' : 'Progreso'}
              </span>
              {isStep1Complete ? (
                <span className="font-serif text-3xl text-[#111111] tabular-nums">
                  {formatMXN(liveTotal)}
                </span>
              ) : (
                <span className="text-xs font-medium text-[#97783f] tabular-nums">
                  {step1SelectedCount} de 4 opciones
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
                  className="px-4 py-3 border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#111111] hover:bg-[#f5f2ec] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleGoNext}
                className={`flex-1 py-3 px-4 rounded-lg text-xs font-medium uppercase tracking-widest transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  step === 1 && !isStep1Complete
                    ? 'bg-[#e8e2d8] text-[#66615a] hover:bg-[#dcd5c9]'
                    : 'bg-[#111111] text-white hover:bg-[#2a2a2a]'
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

      {/* Compact Mobile Sticky Bottom Action Bar (<= 64px + safe-area) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#fcfaf7]/95 backdrop-blur-md border-t border-[#e8e2d8] px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
              aria-label="Paso anterior"
              className="w-11 h-11 rounded-xl border border-[#e8e2d8] bg-white flex items-center justify-center text-[#111111] active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-[#66615a] truncate">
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
              <div className="text-sm font-medium text-[#111111] leading-tight truncate">
                Completa para ver precio
              </div>
            ) : (
              <div className="font-serif text-xl text-[#111111] leading-tight tabular-nums">
                {formatMXN(liveTotal)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleGoNext}
            className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl text-xs font-medium uppercase tracking-wider whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
              (step === 1 && !isStep1Complete) || (step === 2 && !canProceedToStep3)
                ? 'bg-[#e8e2d8] text-[#66615a]'
                : 'bg-[#111111] text-white'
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
            {step < 3 && (step !== 1 || isStep1Complete) && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
