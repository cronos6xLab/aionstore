import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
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
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [size, setSize] = useState<BottleSize>('30ml');
  const [conc, setConc] = useState<ConcentrationKey>('33');
  const [orderMode, setOrderMode] = useState<'individual' | 'package'>('individual');

  const sizeBottles = useMemo(
    () => bottles.filter((b) => b.active && b.size === size).sort((a, b) => a.sortOrder - b.sortOrder),
    [bottles, size]
  );

  const [selectedBottleId, setSelectedBottleId] = useState<string>('');
  const currentBottle = useMemo(
    () => sizeBottles.find((b) => b.id === selectedBottleId) || sizeBottles[0],
    [sizeBottles, selectedBottleId]
  );

  // Step 2: Aroma selection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFamily, setSelectedFamily] = useState<string>('Todos');
  const [selectedAroma, setSelectedAroma] = useState<Aroma | null>(null);
  const [withFeromonas, setWithFeromonas] = useState(false);
  const [packageAromas, setPackageAromas] = useState<PromoAromaSelection[]>([]);

  // Step 3: Quantity & coupon
  const [quantity, setQuantity] = useState(1);
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const packageRule = config.packages[size];
  const packageAvailable = Boolean(packageRule?.active);
  const effectiveMode = orderMode === 'package' && packageAvailable ? 'package' : 'individual';

  const currentConcMeta =
    CONCENTRATIONS.find((c) => c.key === conc) || CONCENTRATIONS[1];
  const baseUnitPrice = getUnitBasePrice(config, size, conc, currentBottle);
  const feromonasExtra = baseUnitPrice * config.feromonasRate;

  const totalPackageUnits = useMemo(
    () => packageAromas.reduce((sum, item) => sum + item.quantity, 0),
    [packageAromas]
  );

  const liveTotal = useMemo(() => {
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
    return aromas.filter((a) => {
      if (selectedFamily !== 'Todos' && a.familia !== selectedFamily) return false;
      if (!q) return true;
      return (
        a.codigo.toLowerCase().includes(q) ||
        a.nombre.toLowerCase().includes(q) ||
        a.brand.toLowerCase().includes(q) ||
        a.familia.toLowerCase().includes(q) ||
        (a.caracter_energetico || '').toLowerCase().includes(q)
      );
    });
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

  const canProceedToStep3 =
    effectiveMode === 'package'
      ? totalPackageUnits === packageRule.required
      : Boolean(selectedAroma);

  const handleGoNext = () => {
    if (step === 1) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (step === 2) {
      if (!canProceedToStep3) {
        onNotify(
          effectiveMode === 'package'
            ? `Completa los ${packageRule.required} aromas de tu paquete (${totalPackageUnits}/${packageRule.required})`
            : 'Elige un aroma del catálogo para continuar'
        );
        return;
      }
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    handleCommitToCart();
  };

  const handleCommitToCart = () => {
    if (!currentBottle) {
      onNotify('Selecciona un frasco disponible');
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
      setStep(1);
    }
  };

  const handleApplyCouponClick = () => {
    const res = onApplyCoupon(couponInput);
    setCouponFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
    if (res.ok) setCouponInput('');
  };

  const packageSaving = baseUnitPrice * (packageRule.required - packageRule.payFor);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10 pb-28 lg:pb-16">
      {/* Compact Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch mb-8 lg:mb-10 pb-8 border-b border-[#e8e2d8]">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs tracking-[0.2em] uppercase text-[#97783f] font-medium mb-2">
            Alta Perfumería Concentrada
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal text-[#111111] tracking-tight leading-[1.12] mb-3">
            {config.heroTitle}
          </h2>
          <p className="text-sm sm:text-base text-[#66615a] leading-relaxed max-w-xl mb-5">
            {config.heroSubtitle}. Arma tu fragancia individual o aprovecha nuestros paquetes con envío gratis en tres pasos claros.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#66615a]">
            <span className="text-[#111111] font-medium">★ {config.ratingText}</span>
            <span aria-hidden="true">·</span>
            <span>Envío gratis desde {formatMXN(config.freeShippingThreshold)}</span>
            <span aria-hidden="true">·</span>
            <span>{aromas.filter((a) => a.available).length} aromas disponibles</span>
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="aspect-[16/9] lg:h-full lg:min-h-[240px] w-full overflow-hidden rounded-xl bg-[#f3efe8] border border-[#e8e2d8]">
            <SafeImage
              src={config.heroImage}
              alt={config.heroTitle}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 3-Step Agile Stepper Bar */}
      <nav aria-label="Pasos de configuración" className="mb-8">
        <div className="grid grid-cols-3 gap-2 sm:gap-4 p-1.5 bg-[#f5f2ec] border border-[#e8e2d8] rounded-xl">
          {[
            { num: 1 as const, label: '01. Formato y frasco' },
            { num: 2 as const, label: '02. Catálogo de aromas' },
            { num: 3 as const, label: '03. Revisar y añadir' },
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
                  if (item.num === 3 && !canProceedToStep3) {
                    onNotify(
                      effectiveMode === 'package'
                        ? `Primero completa los ${packageRule.required} aromas de tu paquete`
                        : 'Primero selecciona un aroma en el paso 2'
                    );
                    return;
                  }
                  setStep(item.num);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap truncate ${
                  isActive
                    ? 'bg-[#111111] text-white shadow-sm'
                    : isCompleted
                    ? 'bg-white text-[#111111] border border-[#e8e2d8]'
                    : 'text-[#66615a] hover:text-[#111111]'
                }`}
              >
                {isCompleted && !isActive && <Check className="w-3.5 h-3.5 text-[#97783f] shrink-0" />}
                <span className="truncate">{item.label}</span>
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
            <div className="space-y-8">
              {/* Size + Mode Selection */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
                  <div>
                    <h3 className="font-serif text-2xl text-[#111111]">
                      Presentación y modalidad
                    </h3>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      Elige el volumen del frasco y si deseas compra individual o paquete con ahorro.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-5">
                  {(['30ml', '100ml'] as BottleSize[]).map((s) => {
                    const active = size === s;
                    const minPrice = config.concPrices[s].edp;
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
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-lg font-medium">{s === '30ml' ? '30 ml' : '100 ml'}</span>
                          <span
                            className={`text-xs tabular-nums ${
                              active ? 'text-[#d4b483]' : 'text-[#66615a]'
                            }`}
                          >
                            Desde {formatMXN(minPrice)}
                          </span>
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
                      <span className="text-sm font-medium tabular-nums text-[#111111]">
                        {formatMXN(baseUnitPrice)}
                      </span>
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
                          Paquete {packageRule.required}×{packageRule.payFor} ({size})
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-[#97783f]">
                          {formatMXN(baseUnitPrice * packageRule.payFor)}
                        </span>
                      </div>
                      <p className="text-xs text-[#66615a]">
                        Llevas {packageRule.required}, pagas {packageRule.payFor} · Ahorras{' '}
                        <span className="font-medium text-[#111111] tabular-nums">
                          {formatMXN(packageSaving)}
                        </span>
                        {packageRule.freeShipping ? ' · Envío gratis' : ''}
                      </p>
                    </button>
                  )}
                </div>
              </div>

              {/* Concentration Selection */}
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <h3 className="font-serif text-2xl text-[#111111] mb-1">
                  Nivel de concentración
                </h3>
                <p className="text-xs text-[#66615a] mb-5">
                  Mayor porcentaje de esencia ofrece más proyección y permanencia en piel.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {CONCENTRATIONS.map((c) => {
                    const active = conc === c.key;
                    const price = config.concPrices[size][c.key];
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setConc(c.key)}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          active
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-[#fcfaf7] text-[#111111] border-[#e8e2d8] hover:border-[#111111]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1 mb-2.5" aria-hidden="true">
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
                          <div className="text-sm font-medium leading-tight">{c.label}</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              active ? 'text-white/70' : 'text-[#66615a]'
                            }`}
                          >
                            {c.longevity}
                          </div>
                        </div>
                        <div
                          className={`text-sm font-semibold tabular-nums mt-3 pt-2 border-t ${
                            active
                              ? 'border-white/15 text-[#d4b483]'
                              : 'border-[#e8e2d8] text-[#111111]'
                          }`}
                        >
                          {formatMXN(price)}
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
                      Diseño de frasco ({size})
                    </h3>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      Precio final combinado con la concentración {currentConcMeta.label}.
                    </p>
                  </div>
                </div>

                {sizeBottles.length === 0 ? (
                  <p className="text-sm text-[#66615a] py-8 text-center">
                    No hay frascos activos configurados para {size}.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {sizeBottles.map((bottle) => {
                      const active = currentBottle?.id === bottle.id;
                      const fullPrice = getUnitBasePrice(config, size, conc, bottle);
                      return (
                        <button
                          key={bottle.id}
                          type="button"
                          onClick={() => setSelectedBottleId(bottle.id)}
                          className={`group rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#111111] bg-white ring-1 ring-[#111111]'
                              : 'border-[#e8e2d8] bg-[#fcfaf7] hover:border-[#b8975a]'
                          }`}
                        >
                          <div className="aspect-square w-full overflow-hidden rounded-lg bg-[#f3efe8] mb-3">
                            <SafeImage
                              src={bottle.image}
                              alt={bottle.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                            />
                          </div>
                          <div className="text-xs font-medium text-[#111111] line-clamp-1">
                            {bottle.name}
                          </div>
                          <div className="flex items-baseline justify-between mt-1">
                            <span className="text-sm font-semibold tabular-nums text-[#97783f]">
                              {formatMXN(fullPrice)}
                            </span>
                            {bottle.extra > 0 && (
                              <span className="text-[11px] text-[#66615a] tabular-nums">
                                +{formatMXN(bottle.extra)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 2: CATÁLOGO VISUAL DE AROMAS ================= */}
          {step === 2 && (
            <div className="space-y-6">
              {/* Package Builder Progress Bar (if package mode) */}
              {effectiveMode === 'package' && (
                <div className="bg-[#fffdf8] border border-[#e5d8bc] rounded-xl p-5">
                  <div className="flex items-center justify-between gap-4 mb-2.5">
                    <div>
                      <h3 className="text-sm font-semibold text-[#111111]">
                        Armando tu paquete {packageRule.required}×{packageRule.payFor} ({size} · {currentConcMeta.label})
                      </h3>
                      <p className="text-xs text-[#66615a]">
                        Todos los frascos comparten presentación y concentración. Puedes repetir aromas o activar feromonas (+{Math.round(config.feromonasRate * 100)}%) con el botón F.
                      </p>
                    </div>
                    <span className="text-sm font-mono font-semibold text-[#97783f] tabular-nums shrink-0">
                      {totalPackageUnits} / {packageRule.required}
                    </span>
                  </div>

                  <div className="h-1.5 bg-[#eee6d5] rounded-full overflow-hidden mb-4">
                    <div
                      className="h-full bg-[#b8975a] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (totalPackageUnits / packageRule.required) * 100)}%`,
                      }}
                    />
                  </div>

                  {packageAromas.length === 0 ? (
                    <p className="text-xs text-[#66615a] py-2">
                      Haz clic en &ldquo;+ Añadir&rdquo; sobre cualquier aroma del catálogo inferior para llenar tu paquete.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {packageAromas.map((item) => (
                        <div
                          key={item.codigo}
                          className="flex items-center justify-between gap-2 bg-white border border-[#ece6db] rounded-lg px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs text-[#66615a] font-mono">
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
                              className={`h-8 px-2.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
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
                              className="w-8 h-8 rounded-md border border-[#e8e2d8] flex items-center justify-center text-[#111111] hover:bg-[#f5f2ec] cursor-pointer"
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
                              className="w-8 h-8 rounded-md border border-[#e8e2d8] flex items-center justify-center text-[#111111] hover:bg-[#f5f2ec] disabled:opacity-35 cursor-pointer"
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
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h3 className="font-serif text-2xl text-[#111111]">
                      {effectiveMode === 'package'
                        ? 'Elige los aromas de tu paquete'
                        : 'Explora nuestro catálogo de aromas'}
                    </h3>
                    <p className="text-xs text-[#66615a] mt-0.5">
                      Filtra por familia olfativa o busca por diseñador, nombre, código o sensación.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAvailabilityInfo}
                    className="inline-flex items-center gap-1.5 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer shrink-0"
                  >
                    <Info className="w-4 h-4 text-[#b8975a]" />
                    <span className="hidden sm:inline">Disponibilidad</span>
                  </button>
                </div>

                {/* Search Box */}
                <div className="relative mb-4">
                  <Search className="w-4 h-4 text-[#66615a] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por aroma, marca (Afnan, Dior, Creed...), código o nota..."
                    className="w-full pl-10 pr-10 py-3 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-sm text-[#111111] placeholder:text-[#9c958b] focus:outline-none focus:border-[#111111] focus:bg-white transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#66615a] hover:text-[#111111] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Olfactory Family Filter Controls */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-5">
                  {families.map((fam) => {
                    const active = selectedFamily === fam;
                    return (
                      <button
                        key={fam}
                        type="button"
                        onClick={() => setSelectedFamily(fam)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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

                {/* Visual Aroma Cards Grid */}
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
                      className="px-4 py-2 text-xs font-medium border border-[#111111] rounded-lg hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                    >
                      Ver todo el catálogo
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
                    {filteredAromas.map((aroma) => {
                      const isIndividualSelected =
                        effectiveMode === 'individual' &&
                        selectedAroma?.codigo === aroma.codigo;
                      const pkgEntry = packageAromas.find((p) => p.codigo === aroma.codigo);

                      return (
                        <div
                          key={aroma.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${
                            !aroma.available
                              ? 'bg-[#f9f7f4] border-[#ece7df] opacity-60'
                              : isIndividualSelected || pkgEntry
                              ? 'bg-[#fffdf8] border-[#111111]'
                              : 'bg-white border-[#e8e2d8] hover:border-[#b8975a]'
                          }`}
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

                          <div className="mt-4 pt-3 border-t border-[#f0ebe2] flex items-center justify-between gap-2">
                            {!aroma.available ? (
                              <span className="text-xs text-[#9c4221] font-medium">
                                Temporalmente agotado
                              </span>
                            ) : effectiveMode === 'individual' ? (
                              <button
                                type="button"
                                onClick={() => setSelectedAroma(aroma)}
                                className={`w-full py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                  isIndividualSelected
                                    ? 'bg-[#111111] text-white'
                                    : 'bg-[#f5f2ec] text-[#111111] hover:bg-[#111111] hover:text-white'
                                }`}
                              >
                                {isIndividualSelected ? 'Aroma seleccionado ✓' : 'Seleccionar aroma'}
                              </button>
                            ) : (
                              <div className="flex items-center justify-between w-full gap-2">
                                <span className="text-xs text-[#66615a] tabular-nums">
                                  {pkgEntry ? `En paquete: ×${pkgEntry.quantity}` : 'Disponible'}
                                </span>
                                <button
                                  type="button"
                                  disabled={totalPackageUnits >= packageRule.required}
                                  onClick={() => handleAddPackageAroma(aroma)}
                                  className="py-1.5 px-3 rounded-lg text-xs font-medium bg-[#111111] text-white hover:bg-[#2a2a2a] disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap"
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

                {/* Individual Feromonas Switch */}
                {effectiveMode === 'individual' && selectedAroma && (
                  <div className="mt-6 pt-5 border-t border-[#e8e2d8] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-[#111111]">
                        Adición de Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                      </div>
                      <p className="text-xs text-[#66615a]">
                        Potencia la atracción e impacto olfativo · +{formatMXN(feromonasExtra)} por unidad
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={withFeromonas}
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
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 3: REVISAR, CUPÓN Y AÑADIR ================= */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="bg-white border border-[#e8e2d8] rounded-xl p-5 sm:p-6">
                <h3 className="font-serif text-2xl text-[#111111] mb-4">
                  Revisión de tu selección
                </h3>

                <div className="divide-y divide-[#f0ebe2] text-sm">
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-[#66615a]">Frasco y tamaño</span>
                    <span className="font-medium text-[#111111] text-right">
                      {currentBottle?.name} ({size})
                    </span>
                  </div>
                  <div className="py-3 flex justify-between gap-4">
                    <span className="text-[#66615a]">Concentración</span>
                    <span className="font-medium text-[#111111]">
                      {currentConcMeta.label} · {currentConcMeta.desc}
                    </span>
                  </div>

                  {effectiveMode === 'individual' && selectedAroma ? (
                    <>
                      <div className="py-3 flex justify-between gap-4">
                        <span className="text-[#66615a]">Aroma</span>
                        <span className="font-medium text-[#111111] text-right">
                          [{selectedAroma.codigo}] {selectedAroma.nombre}
                        </span>
                      </div>
                      <div className="py-3 flex justify-between gap-4">
                        <span className="text-[#66615a]">Feromonas</span>
                        <span className="font-medium text-[#111111]">
                          {withFeromonas
                            ? `Sí (+${formatMXN(feromonasExtra)} c/u)`
                            : 'No'}
                        </span>
                      </div>
                      <div className="py-4 flex items-center justify-between gap-4">
                        <span className="text-[#66615a]">Cantidad de unidades</span>
                        <div className="inline-flex items-center border border-[#e8e2d8] rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            aria-label="Reducir cantidad"
                            className="w-10 h-10 flex items-center justify-center hover:bg-[#f5f2ec] cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-10 text-center font-mono text-sm tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => q + 1)}
                            aria-label="Aumentar cantidad"
                            className="w-10 h-10 flex items-center justify-center hover:bg-[#f5f2ec] cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="py-3">
                      <div className="flex justify-between gap-4 mb-2">
                        <span className="text-[#66615a]">Paquete seleccionado</span>
                        <span className="font-medium text-[#97783f]">
                          Llevas {packageRule.required} · Pagas {packageRule.payFor}
                        </span>
                      </div>
                      <ul className="space-y-1.5 pt-2">
                        {packageAromas.map((a) => (
                          <li
                            key={a.codigo}
                            className="flex justify-between gap-3 text-xs text-[#111111] bg-[#fcfaf7] px-3 py-2 rounded-lg"
                          >
                            <span>
                              <span className="font-mono text-[#66615a] mr-1.5">{a.codigo}</span>
                              {a.nombre}
                              {a.withFeromonas ? ' · +Feromonas' : ''}
                            </span>
                            <span className="font-mono font-medium tabular-nums shrink-0">
                              ×{a.quantity}
                            </span>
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
                      className="text-xs underline cursor-pointer"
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
                        className="flex-1 px-4 py-2.5 bg-[#fcfaf7] border border-[#e8e2d8] rounded-lg text-sm font-mono uppercase tracking-wider focus:outline-none focus:border-[#111111] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCouponClick}
                        className="px-5 py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] transition-colors cursor-pointer whitespace-nowrap"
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
              <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#f3efe8] shrink-0">
                <SafeImage
                  src={currentBottle?.image}
                  alt={currentBottle?.name || 'Frasco Aion'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-[#97783f] uppercase tracking-wider font-medium">
                  {effectiveMode === 'package'
                    ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                    : 'Perfume individual'}
                </div>
                <div className="font-serif text-xl text-[#111111] truncate">
                  {currentBottle?.name || 'Selecciona frasco'}
                </div>
                <div className="text-xs text-[#66615a]">
                  {size} · {currentConcMeta.label}
                </div>
              </div>
            </div>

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

            <div className="py-4 flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-widest text-[#66615a]">Subtotal</span>
              <span className="font-serif text-3xl text-[#111111] tabular-nums">
                {formatMXN(liveTotal)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
                  className="px-4 py-3 border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#111111] hover:bg-[#f5f2ec] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleGoNext}
                className="flex-1 py-3 px-4 bg-[#111111] text-white rounded-lg text-xs font-medium uppercase tracking-widest hover:bg-[#2a2a2a] transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {step < 3 ? (
                  <>
                    <span>{step === 1 ? 'Elegir aroma' : 'Revisar pedido'}</span>
                    <ArrowRight className="w-4 h-4" />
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

      {/* Compact Mobile Sticky Bottom Action Bar (<= 64px height) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#fcfaf7]/95 backdrop-blur-md border-t border-[#e8e2d8] px-4 py-2.5">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
              aria-label="Paso anterior"
              className="w-10 h-10 rounded-lg border border-[#e8e2d8] bg-white flex items-center justify-center text-[#111111] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-[#66615a] truncate">
              Paso {step}/3 · {effectiveMode === 'package' ? `${totalPackageUnits}/${packageRule.required}` : size}
            </div>
            <div className="font-serif text-xl text-[#111111] leading-tight tabular-nums">
              {formatMXN(liveTotal)}
            </div>
          </div>
          <button
            type="button"
            onClick={handleGoNext}
            className="px-5 py-2.5 bg-[#111111] text-white rounded-lg text-xs font-medium uppercase tracking-wider whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>
              {step < 3
                ? 'Siguiente'
                : effectiveMode === 'package'
                ? 'Añadir paquete'
                : 'Añadir'}
            </span>
            {step < 3 && <ArrowRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
