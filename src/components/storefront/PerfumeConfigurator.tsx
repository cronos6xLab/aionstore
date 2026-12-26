import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Gift,
  Info,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { CONCENTRATIONS } from '../../data/defaults';
import {
  searchAromasOnDemand,
  type AromaFacetStat,
} from '../../lib/aromaSearchCache';
import {
  calculateDiscount,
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
  ConcentrationMeta,
  PromoAromaSelection,
  PromoCode,
  StoreConfig,
} from '../../types';
import { SafeImage } from '../SafeImage';
import { ConcentrationBurstOverlay } from './ConcentrationBurstOverlay';

interface PerfumeConfiguratorProps {
  config: StoreConfig;
  bottles: BottleModel[];
  bottlesLoaded?: boolean;
  cartItems: CartItem[];
  appliedCoupon: PromoCode | null;
  onApplyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  onRemoveCoupon: () => void;
  onAddToCart: (item: CartItem) => void;
  onOpenAvailabilityInfo: () => void;
  onNotify: (message: string) => void;
}

function getFamilySwatchColor(family: string): string {
  const f = family.toLowerCase();
  if (f.includes('amader') || f.includes('madera') || f.includes('cuero')) return 'bg-[#9A6B32]';
  if (f.includes('dulce') || f.includes('gourmand') || f.includes('vainilla') || f.includes('frutal')) return 'bg-[#B55B6A]';
  if (f.includes('cítric') || f.includes('citric') || f.includes('fresc') || f.includes('acuát') || f.includes('acuat') || f.includes('aromát')) return 'bg-[#4E7E8A]';
  if (f.includes('floral') || f.includes('rosa')) return 'bg-[#8E5B7D]';
  if (f.includes('oriental') || f.includes('ámbar') || f.includes('ambar') || f.includes('especi')) return 'bg-[#7A5434]';
  return 'bg-[#6F685F]';
}

export function PerfumeConfigurator({
  config,
  bottles,
  bottlesLoaded = true,
  cartItems,
  appliedCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  onAddToCart,
  onOpenAvailabilityInfo,
  onNotify,
}: PerfumeConfiguratorProps) {
  const stepperRef = useRef<HTMLElement | null>(null);
  const concCarouselRef = useRef<HTMLDivElement | null>(null);
  const bottleCarouselRef = useRef<HTMLDivElement | null>(null);

  // Smart luxury defaults so real prices & bottle photography shine immediately
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [size, setSize] = useState<BottleSize>('100ml');
  const [conc, setConc] = useState<ConcentrationKey>('edp');
  const [orderMode, setOrderMode] = useState<'individual' | 'package'>('individual');

  const sizeBottles = useMemo(
    () =>
      bottles
        .filter((b) => b.active && b.size === size)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [bottles, size]
  );

  const [selectedBottleId, setSelectedBottleId] = useState<string>('');
  const currentBottle = useMemo(
    () =>
      sizeBottles.find((b) => b.id === selectedBottleId) ||
      sizeBottles[0] ||
      null,
    [sizeBottles, selectedBottleId]
  );

  // Step 2: Aroma selection (on-demand paginated search + LRU cache)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedFamily, setSelectedFamily] = useState<string>('Todos');
  const [selectedBrand, setSelectedBrand] = useState<string>('Todas');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(true);
  const [showAllAromas, setShowAllAromas] = useState<boolean>(false);
  const [aromaPage, setAromaPage] = useState<number>(1);
  const [displayedAromas, setDisplayedAromas] = useState<Aroma[]>([]);
  const [totalMatches, setTotalMatches] = useState<number>(0);
  const [hasMoreAromas, setHasMoreAromas] = useState<boolean>(false);
  const [aromasLoading, setAromasLoading] = useState<boolean>(false);
  const [aromasHasLoaded, setAromasHasLoaded] = useState<boolean>(false);
  const [familyStats, setFamilyStats] = useState<AromaFacetStat[]>([
    { name: 'Todos', count: 0 },
  ]);
  const [brandStats, setBrandStats] = useState<AromaFacetStat[]>([
    { name: 'Todas', count: 0 },
  ]);
  const [selectedAroma, setSelectedAroma] = useState<Aroma | null>(null);
  const [withFeromonas, setWithFeromonas] = useState(false);
  const [packageAromas, setPackageAromas] = useState<PromoAromaSelection[]>([]);
  const [packageListOpen, setPackageListOpen] = useState(true);

  // Concentration visual burst overlay (only fires on explicit user click)
  const [concBurst, setConcBurst] = useState<{ meta: ConcentrationMeta; id: number } | null>(null);

  // Step 3: Quantity & coupon
  const [quantity, setQuantity] = useState(1);
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const scrollToStepper = () => {
    requestAnimationFrame(() => {
      stepperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const scrollCarousel = (
    ref: { current: HTMLDivElement | null },
    direction: 'left' | 'right'
  ) => {
    const el = ref.current;
    if (!el) return;
    const distance = Math.max(200, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  const goToStep = (next: 1 | 2 | 3) => {
    setStep(next);
    scrollToStepper();
  };

  const packageRule = config.packages[size];
  const packageAvailable = Boolean(packageRule?.active);
  const effectiveMode: 'individual' | 'package' =
    orderMode === 'package' && packageAvailable ? 'package' : 'individual';

  const currentConcMeta =
    CONCENTRATIONS.find((c) => c.key === conc) || CONCENTRATIONS[0];
  const isStep1Complete = Boolean(currentBottle);

  // Upfront minimum prices per size (base EDP + lowest active bottle extra)
  const minPriceBySize = useMemo(() => {
    const computeMin = (s: BottleSize) => {
      const activeForSize = bottles.filter((b) => b.active && b.size === s);
      const minExtra =
        activeForSize.length > 0
          ? Math.min(...activeForSize.map((b) => b.extra ?? 0))
          : 0;
      return (config.concPrices?.[s]?.edp ?? 0) + minExtra;
    };
    return {
      '30ml': computeMin('30ml'),
      '100ml': computeMin('100ml'),
    };
  }, [bottles, config.concPrices]);

  const baseUnitPrice = currentBottle
    ? getUnitBasePrice(config, size, conc, currentBottle)
    : config.concPrices?.[size]?.[conc] ?? 0;
  const edpUnitPrice = currentBottle
    ? getUnitBasePrice(config, size, 'edp', currentBottle)
    : config.concPrices?.[size]?.edp ?? 0;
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
    if (!isStep1Complete) return 0;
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

  const liveDiscount = useMemo(
    () => (isStep1Complete ? calculateDiscount(liveTotal, appliedCoupon) : 0),
    [isStep1Complete, liveTotal, appliedCoupon]
  );
  const liveFinalTotal = Math.max(0, liveTotal - liveDiscount);

  const packageSaving = isStep1Complete
    ? baseUnitPrice * (packageRule.required - packageRule.payFor)
    : 0;
  const packagePreviewTotal = baseUnitPrice * packageRule.payFor;

  // Debounce search text by 240ms to prevent intermediate queries while typing
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setAromaPage(1);
      setDebouncedSearch(trimmed);
    }, trimmed ? 240 : 0);
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedSearch]);

  const quickFamilyChips = useMemo(() => familyStats.slice(0, 7), [familyStats]);

  const hasActiveAromaFilters =
    Boolean(debouncedSearch) || selectedFamily !== 'Todos' || selectedBrand !== 'Todas';
  const hasAnyFilterInput =
    Boolean(searchQuery.trim()) || selectedFamily !== 'Todos' || selectedBrand !== 'Todas';
  const isFeaturedMode = !showAllAromas && !hasActiveAromaFilters;

  // Lazy on-demand aroma query: ONLY executes when user enters Step 2
  useEffect(() => {
    if (step !== 2) return;
    const controller = new AbortController();
    let active = true;
    setAromasLoading(true);

    searchAromasOnDemand(
      {
        q: debouncedSearch,
        familia: selectedFamily,
        brand: selectedBrand,
        onlyAvailable,
        featured: isFeaturedMode,
        includeFacets: true,
        page: aromaPage,
        limit: isFeaturedMode ? 6 : 36,
      },
      controller.signal
    )
      .then((res) => {
        if (!active) return;
        setDisplayedAromas((prev) => {
          if (aromaPage <= 1) return res.items;
          const seen = new Set(prev.map((item) => item.id || item.codigo));
          const merged = [...prev];
          for (const item of res.items) {
            const key = item.id || item.codigo;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
            }
          }
          return merged;
        });
        setTotalMatches(res.totalMatches);
        setHasMoreAromas(res.hasMore);
        if (res.families && res.families.length > 0) {
          setFamilyStats(res.families);
        }
        if (res.brands && res.brands.length > 0) {
          setBrandStats(res.brands);
        }
        setAromasHasLoaded(true);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      })
      .finally(() => {
        if (active) setAromasLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    step,
    debouncedSearch,
    selectedFamily,
    selectedBrand,
    onlyAvailable,
    isFeaturedMode,
    aromaPage,
  ]);

  const showingFeaturedOnly =
    isFeaturedMode && totalMatches > displayedAromas.length;

  const handleSizeChange = (newSize: BottleSize) => {
    if (newSize === size) return;
    setSize(newSize);
    const nextSizeBottles = bottles
      .filter((b) => b.active && b.size === newSize)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setSelectedBottleId(nextSizeBottles[0]?.id || '');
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

  const handleConcChange = (nextConc: ConcentrationKey) => {
    setConc(nextConc);
    const meta = CONCENTRATIONS.find((c) => c.key === nextConc);
    if (meta) {
      setConcBurst({ meta, id: Date.now() });
    }
  };

  const handleClearConcBurst = useCallback(() => {
    setConcBurst(null);
  }, []);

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
        .map((i) => (i.codigo === codigo ? { ...i, quantity: i.quantity + delta } : i))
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
    isStep1Complete &&
    (effectiveMode === 'package'
      ? totalPackageUnits === packageRule.required
      : Boolean(selectedAroma));

  const handleGoNext = () => {
    if (step === 1) {
      if (!isStep1Complete) {
        onNotify('Selecciona un frasco disponible para continuar');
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
            : 'Elige un aroma del catálogo para continuar'
        );
        return;
      }
      goToStep(3);
      return;
    }
    handleCommitToCart();
  };

  const handleCommitToCart = () => {
    if (!currentBottle) {
      onNotify('Selecciona un frasco para continuar');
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
      // Keep Step 1 format preferences so adding another item is effortless
      setPackageAromas([]);
      setStep(2);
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
      // Preserve Step 1 preferences (size, concentration, bottle) and return to Step 2
      setSelectedAroma(null);
      setWithFeromonas(false);
      setQuantity(1);
      setStep(2);
    }
  };

  const handleApplyCouponClick = async () => {
    if (applyingCoupon) return;
    setApplyingCoupon(true);
    try {
      const res = await onApplyCoupon(couponInput);
      setCouponFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
      if (res.ok) setCouponInput('');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const cartSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.total, 0),
    [cartItems]
  );
  const hasCartFreeShippingPromo = useMemo(
    () =>
      cartItems.some(
        (item) =>
          item.type === 'promo' && (config.packages?.[item.volume]?.freeShipping ?? true)
      ),
    [cartItems, config.packages]
  );
  const rawProjectedSubtotal = cartSubtotal + liveTotal;
  const projectedDiscount = calculateDiscount(rawProjectedSubtotal, appliedCoupon);
  const projectedSubtotal = Math.max(0, rawProjectedSubtotal - projectedDiscount);
  const projectedFreeShipping =
    (effectiveMode === 'package' && packageRule.freeShipping) ||
    hasCartFreeShippingPromo ||
    (config.freeShippingThreshold > 0 && projectedSubtotal >= config.freeShippingThreshold);
  const missingForFreeShipping = Math.max(0, config.freeShippingThreshold - projectedSubtotal);
  const freeShippingProgressPct = projectedFreeShipping
    ? 100
    : config.freeShippingThreshold > 0
    ? Math.min(100, (projectedSubtotal / config.freeShippingThreshold) * 100)
    : 100;

  return (
    <div className="pb-28 lg:pb-20">
      <ConcentrationBurstOverlay
        concentration={concBurst?.meta || null}
        triggerId={concBurst?.id || 0}
        onComplete={handleClearConcBurst}
      />

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-9">
        {/* Clean 3-Step Segmented Stepper */}
        <nav
          ref={stepperRef}
          aria-label="Pasos de configuración"
          className="mb-7 scroll-mt-20"
        >
          <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-white rounded-[12px] border border-[#E5E5E5] shadow-boutique-card">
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
                    if (item.num === 3 && !canProceedToStep3) {
                      onNotify(
                        effectiveMode === 'package'
                          ? `Primero completa los ${packageRule.required} aromas de tu paquete`
                          : 'Primero selecciona un aroma en el paso 2'
                      );
                      goToStep(2);
                      return;
                    }
                    goToStep(item.num);
                  }}
                  className={`min-h-[42px] flex items-center justify-center gap-1.5 sm:gap-2 py-2 px-3 rounded-[8px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#161412] text-white'
                      : isCompleted
                      ? 'bg-[#F7F7F7] text-[#161412] hover:bg-[#F2F2F2]'
                      : 'text-[#555555] hover:bg-[#F7F7F7] hover:text-[#161412]'
                  }`}
                >
                  {isCompleted && !isActive && (
                    <Check className="w-3.5 h-3.5 text-[#8C6A3B] shrink-0" strokeWidth={2.5} />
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
          <div className="lg:col-span-8 space-y-5">
            {/* ================= STEP 1: FORMATO, CONCENTRACIÓN Y FRASCO ================= */}
            {step === 1 && (
              <div className="space-y-5">
                {/* 1A. Size Section with Upfront "Desde $XXX" Pricing */}
                <div className="rounded-[16px] p-4 sm:p-5 bg-white shadow-boutique-card border border-[#E5E5E5]">
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="min-w-0">
                      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#161412] leading-tight">
                        1. Tamaño del frasco
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#555555] mt-0.5">
                        Elige el volumen ideal para tu rutina.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {(['30ml', '100ml'] as BottleSize[]).map((s) => {
                      const active = size === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleSizeChange(s)}
                          className={`p-3.5 sm:p-4 rounded-[12px] border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between min-h-[94px] ${
                            active
                              ? 'bg-[#161412] border-[#161412] text-white shadow-boutique-card'
                              : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#161412] hover:bg-white hover:border-[#BDBDBD]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-lg sm:text-xl font-semibold tracking-[-0.015em]">
                              {s === '30ml' ? '30 ml' : '100 ml'}
                            </span>
                            {active && <Check className="w-4 h-4 text-[#D4B47A] shrink-0" />}
                          </div>
                          <div className="mt-2 space-y-0.5">
                            <p
                              className={`text-[11px] sm:text-xs leading-snug ${
                                active ? 'text-[#C5C5C5]' : 'text-[#555555]'
                              }`}
                            >
                              {s === '30ml'
                                ? 'Portátil · Ideal para llevar'
                                : 'Boutique · Máximo rendimiento'}
                            </p>
                            <div
                              className={`text-xs sm:text-[13px] font-semibold tabular-nums ${
                                active ? 'text-[#D4B47A]' : 'text-[#8C6A3B]'
                              }`}
                            >
                              Desde {formatMXN(minPriceBySize[s])}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1B. Mode Section with Live Price & Savings Preview */}
                <div className="rounded-[16px] p-4 sm:p-5 bg-white shadow-boutique-card border border-[#E5E5E5]">
                  <div className="mb-3.5">
                    <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#161412] leading-tight">
                      2. Modalidad de compra
                    </h2>
                    <p className="text-xs sm:text-[13px] text-[#555555] mt-0.5">
                      Lleva una pieza individual o arma un paquete con descuento directo.
                    </p>
                  </div>

                  <div
                    className={`grid gap-3 ${packageAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleModeChange('individual')}
                      className={`p-3.5 sm:p-4 rounded-[12px] border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between min-h-[100px] ${
                        effectiveMode === 'individual'
                          ? 'bg-[#161412] border-[#161412] text-white shadow-boutique-card'
                          : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#161412] hover:bg-white hover:border-[#BDBDBD]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5 mb-1">
                        <span className="text-[13px] sm:text-[15px] font-semibold leading-tight">
                          Unidad individual
                        </span>
                        {effectiveMode === 'individual' && (
                          <Check className="w-4 h-4 text-[#D4B47A] shrink-0" />
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <p
                          className={`text-[11px] sm:text-xs leading-snug ${
                            effectiveMode === 'individual' ? 'text-[#C5C5C5]' : 'text-[#555555]'
                          }`}
                        >
                          1 fragancia personalizada
                        </p>
                        <div
                          className={`text-xs sm:text-[13px] font-semibold tabular-nums ${
                            effectiveMode === 'individual' ? 'text-[#D4B47A]' : 'text-[#161412]'
                          }`}
                        >
                          {formatMXN(baseUnitPrice)} c/u
                        </div>
                      </div>
                    </button>

                    {packageAvailable && (
                      <button
                        type="button"
                        onClick={() => handleModeChange('package')}
                        className={`p-3.5 sm:p-4 rounded-[12px] border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between min-h-[100px] ${
                          effectiveMode === 'package'
                            ? 'bg-[#161412] border-[#161412] text-white shadow-boutique-card'
                            : 'bg-[#FAFAFA] border-[#D8C5A3] text-[#161412] hover:border-[#8C6A3B]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5 mb-1">
                          <span className="text-[13px] sm:text-[15px] font-semibold inline-flex items-center gap-1 min-w-0 leading-tight">
                            <Gift
                              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                                effectiveMode === 'package' ? 'text-[#D4B47A]' : 'text-[#8C6A3B]'
                              }`}
                            />
                            <span className="truncate">
                              Paquete {packageRule.required}×{packageRule.payFor}
                            </span>
                          </span>
                          {effectiveMode === 'package' && (
                            <Check className="w-4 h-4 text-[#D4B47A] shrink-0" />
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <p
                            className={`text-[11px] sm:text-xs leading-snug ${
                              effectiveMode === 'package' ? 'text-[#C5C5C5]' : 'text-[#555555]'
                            }`}
                          >
                            Ahorras {formatMXN(packageSaving)}
                            {packageRule.freeShipping ? ' · Envío gratis' : ''}
                          </p>
                          <div
                            className={`text-xs sm:text-[13px] font-semibold tabular-nums ${
                              effectiveMode === 'package' ? 'text-[#D4B47A]' : 'text-[#8C6A3B]'
                            }`}
                          >
                            {formatMXN(packagePreviewTotal)} total
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                {/* 1C. Concentration Selection with Transparent Prices & Deltas */}
                <div className="rounded-[16px] p-4 sm:p-5 bg-white shadow-boutique-card border border-[#E5E5E5]">
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="min-w-0">
                      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#161412] leading-tight">
                        3. Nivel de concentración
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#555555] mt-0.5">
                        A mayor concentración, mayor estela y duración en piel.
                      </p>
                    </div>
                    <div className="hidden sm:flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="Deslizar concentraciones a la izquierda"
                        onClick={() => scrollCarousel(concCarouselRef, 'left')}
                        className="w-7 h-7 rounded-[6px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[#161412] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Deslizar concentraciones a la derecha"
                        onClick={() => scrollCarousel(concCarouselRef, 'right')}
                        className="w-7 h-7 rounded-[6px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[#161412] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={concCarouselRef}
                    className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-1 px-1"
                  >
                    {CONCENTRATIONS.map((c) => {
                      const active = conc === c.key;
                      const concPrice = currentBottle
                        ? getUnitBasePrice(config, size, c.key, currentBottle)
                        : config.concPrices?.[size]?.[c.key] ?? 0;
                      const deltaFromEdp = Math.max(0, concPrice - edpUnitPrice);

                      return (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => handleConcChange(c.key)}
                          className={`w-[158px] sm:w-[178px] shrink-0 snap-start p-3.5 rounded-[12px] border text-left transition-all active:scale-[0.97] cursor-pointer flex flex-col justify-between min-h-[116px] ${
                            active
                              ? 'bg-[#161412] border-[#161412] text-white shadow-boutique-card'
                              : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#161412] hover:bg-white hover:border-[#BDBDBD]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-2">
                              <div className="flex items-center gap-1" aria-hidden="true">
                                {[1, 2, 3, 4].map((dot) => (
                                  <span
                                    key={dot}
                                    className={`w-2 h-2 rounded-full ${
                                      dot <= c.intensity
                                        ? active
                                          ? c.intensity === 4
                                            ? 'bg-[#F0C97A]'
                                            : 'bg-[#D4B47A]'
                                          : 'bg-[#8C6A3B]'
                                        : active
                                        ? 'bg-white/20'
                                        : 'bg-[#D4D4D4]'
                                    }`}
                                  />
                                ))}
                              </div>
                              {active && <Check className="w-4 h-4 text-[#D4B47A] shrink-0" />}
                            </div>
                            <div className="text-sm font-semibold leading-tight">{c.label}</div>
                            <div
                              className={`text-xs mt-0.5 ${
                                active ? 'text-[#C5C5C5]' : 'text-[#555555]'
                              }`}
                            >
                              {c.longevity} en piel
                            </div>
                          </div>

                          <div className="mt-2.5 pt-2 border-t border-current/10 flex items-baseline justify-between gap-1">
                            <span
                              className={`text-[13px] font-semibold tabular-nums ${
                                active ? 'text-[#D4B47A]' : 'text-[#161412]'
                              }`}
                            >
                              {formatMXN(concPrice)}
                            </span>
                            {deltaFromEdp > 0 && (
                              <span
                                className={`text-[10px] font-medium tabular-nums ${
                                  active ? 'text-[#A3A3A3]' : 'text-[#737373]'
                                }`}
                              >
                                +{formatMXN(deltaFromEdp)}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1D. Bottle Style Selection — Always Visible with Transparent "Incluido / +$XX" */}
                <div className="rounded-[16px] p-4 sm:p-5 bg-white shadow-boutique-card border border-[#E5E5E5]">
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="min-w-0">
                      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#161412] leading-tight">
                        4. Diseño de frasco ({size})
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#555555] mt-0.5">
                        Elige el acabado de tu envase; el precio se actualiza al instante.
                      </p>
                    </div>
                    {sizeBottles.length > 2 && (
                      <div className="hidden sm:flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label="Deslizar frascos a la izquierda"
                          onClick={() => scrollCarousel(bottleCarouselRef, 'left')}
                          className="w-7 h-7 rounded-[6px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[#161412] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Deslizar frascos a la derecha"
                          onClick={() => scrollCarousel(bottleCarouselRef, 'right')}
                          className="w-7 h-7 rounded-[6px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] text-[#161412] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {sizeBottles.length === 0 ? (
                    <p className="text-sm text-[#555555] py-6 text-center">
                      No hay frascos activos configurados para {size}.
                    </p>
                  ) : (
                    <div
                      ref={bottleCarouselRef}
                      className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1.5 -mx-1 px-1"
                    >
                      {sizeBottles.map((bottle) => {
                        const active = currentBottle?.id === bottle.id;
                        return (
                          <button
                            key={bottle.id}
                            type="button"
                            onClick={() => setSelectedBottleId(bottle.id)}
                            className={`w-[154px] sm:w-[176px] shrink-0 snap-start group relative rounded-[12px] overflow-hidden text-left transition-all active:scale-[0.98] cursor-pointer bg-white border ${
                              active
                                ? 'border-[#8C6A3B] ring-2 ring-[#8C6A3B]/20 shadow-boutique-card'
                                : 'border-[#E5E5E5] hover:border-[#BDBDBD]'
                            }`}
                          >
                            {active && (
                              <span
                                aria-label="Seleccionado"
                                className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-[#161412] text-[#D4B47A] flex items-center justify-center shadow-boutique-card"
                              >
                                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                              </span>
                            )}
                            <div className="aspect-square w-full overflow-hidden bg-[#F5F5F5]">
                              {bottlesLoaded ? (
                                <SafeImage
                                  src={bottle.image}
                                  cacheKey={bottle.updatedAt}
                                  alt={bottle.name}
                                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                />
                              ) : (
                                <div
                                  className="w-full h-full bg-[#EFEFEF] animate-pulse"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <div className="p-3">
                              <div className="text-[13px] font-semibold text-[#161412] line-clamp-1">
                                {bottle.name}
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-1">
                                <span
                                  className={`text-xs font-semibold tabular-nums ${
                                    bottle.extra > 0
                                      ? 'text-[#8C6A3B]'
                                      : 'text-[#1F6B48]'
                                  }`}
                                >
                                  {bottle.extra > 0
                                    ? `+${formatMXN(bottle.extra)}`
                                    : 'Incluido'}
                                </span>
                                {active && (
                                  <span className="text-[10px] font-medium text-[#555555]">
                                    Elegido
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Final Step 1 Summary Card — Warm Obsidian */}
                {isStep1Complete && currentBottle && (
                  <div className="bg-[#1B1815] bg-atelier-dark-radial rounded-[16px] shadow-boutique-dark p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4B47A] mb-1">
                        Tu configuración actual
                      </div>
                      <div className="flex flex-wrap items-baseline gap-2.5 mb-2">
                        <span className="text-3xl sm:text-4xl font-bold text-white tracking-[-0.025em] tabular-nums leading-none">
                          {formatMXN(liveFinalTotal)}
                        </span>
                        {liveDiscount > 0 && appliedCoupon && (
                          <>
                            <span className="text-base text-[#A3A3A3] line-through tabular-nums">
                              {formatMXN(liveTotal)}
                            </span>
                            <span className="text-xs font-semibold text-[#6EC59A] tabular-nums">
                              -{formatMXN(liveDiscount)} ({appliedCoupon.code})
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-[13px] text-[#C5C5C5] leading-relaxed">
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
                      className="min-h-[46px] px-6 py-2.5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Elegir aroma</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ================= STEP 2: CATÁLOGO DE AROMAS ================= */}
            {step === 2 && (
              <div className="space-y-5">
                {/* Individual Selected Aroma Quick Card */}
                {effectiveMode === 'individual' && selectedAroma && (
                  <div className="bg-[#1B1815] bg-atelier-dark-radial rounded-[16px] shadow-boutique-dark p-5 text-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#D4B47A] truncate">
                          Aroma elegido · {selectedAroma.brand}
                        </div>
                        <div className="font-serif text-2xl sm:text-3xl font-semibold text-white leading-snug truncate mt-0.5">
                          {selectedAroma.nombre}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="min-h-[44px] px-5 py-2.5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <span>Continuar al resumen</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="pt-3.5 border-t border-white/10 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white">
                          Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                        </div>
                        <div className="text-xs text-[#A3A3A3] tabular-nums">
                          +{formatMXN(feromonasExtra)} por unidad
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={withFeromonas}
                        aria-label="Activar feromonas"
                        onClick={() => setWithFeromonas((v) => !v)}
                        className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                          withFeromonas ? 'bg-[#8C6A3B]' : 'bg-[#3A332C]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transform transition-transform ${
                            withFeromonas ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}

                {/* Package Visual Slot Tracker */}
                {effectiveMode === 'package' && (
                  <div className="bg-[#1B1815] bg-atelier-dark-radial rounded-[16px] shadow-boutique-dark p-5 text-white">
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-white">
                          Paquete {packageRule.required}×{packageRule.payFor} ({size} ·{' '}
                          {currentConcMeta.label})
                        </h3>
                        <p className="text-[13px] text-[#C5C5C5] mt-0.5">
                          {totalPackageUnits < packageRule.required
                            ? `Elige ${packageRule.required - totalPackageUnits} ${
                                packageRule.required - totalPackageUnits === 1
                                  ? 'aroma más'
                                  : 'aromas más'
                              } tocando "+ Añadir" abajo.`
                            : 'Paquete completo. Ya puedes continuar al resumen.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-[#D4B47A] bg-white/[0.08] px-2.5 py-1 rounded-[6px] tabular-nums">
                          {totalPackageUnits} / {packageRule.required}
                        </span>
                        {packageAromas.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPackageListOpen((v) => !v)}
                            aria-label={packageListOpen ? 'Ocultar detalle' : 'Ver detalle'}
                            className="w-8 h-8 rounded-[6px] bg-[#2D2721] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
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

                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden mb-4">
                      <div
                        className="h-full bg-[#D4B47A] transition-all duration-300 rounded-full"
                        style={{
                          width: `${Math.min(100, (totalPackageUnits / packageRule.required) * 100)}%`,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {packageSlots.map((slot, idx) => (
                        <div
                          key={idx}
                          className={`rounded-[8px] px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 ${
                            slot
                              ? 'bg-[#2B251F] text-white shadow-boutique-dark-elevated'
                              : 'bg-white/[0.04] border border-dashed border-white/15 text-[#A3A3A3]'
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
                              className="w-5 h-5 rounded-[4px] bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {packageAromas.length > 0 && packageListOpen && (
                      <div className="space-y-2 mt-4 pt-3.5 border-t border-white/10">
                        {packageAromas.map((item) => (
                          <div
                            key={item.codigo}
                            className="flex items-center justify-between gap-2 bg-[#2B251F] rounded-[8px] px-3.5 py-2.5 shadow-boutique-dark-elevated"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] text-[#D4B47A] font-medium truncate">
                                {item.brand}
                              </div>
                              <div className="text-sm font-semibold text-white truncate">
                                {item.nombre}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleTogglePackageFeromonas(item.codigo)}
                                title={`Feromonas +${Math.round(config.feromonasRate * 100)}%`}
                                className={`min-h-[34px] px-2.5 rounded-[6px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                  item.withFeromonas
                                    ? 'bg-[#8C6A3B] text-white'
                                    : 'bg-white/[0.08] text-[#E5E5E5] hover:bg-white/15'
                                }`}
                              >
                                +Fero {item.withFeromonas ? '✓' : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePackageQty(item.codigo, -1)}
                                aria-label="Restar unidad"
                                className="w-8 h-8 rounded-[6px] bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-sm font-semibold tabular-nums text-white">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePackageQty(item.codigo, 1)}
                                disabled={totalPackageUnits >= packageRule.required}
                                aria-label="Sumar unidad"
                                className="w-8 h-8 rounded-[6px] bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-35 cursor-pointer"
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
                          className="min-h-[42px] px-5 py-2.5 bg-[#8C6A3B] hover:bg-[#74562E] text-white text-sm font-medium rounded-[8px] shadow-boutique-gold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Continuar al resumen</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Smart Aroma Discovery Panel */}
                <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-boutique-card p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="font-serif text-2xl font-semibold text-[#161412] leading-tight">
                        {effectiveMode === 'package'
                          ? 'Explora y añade tus aromas'
                          : 'Encuentra tu aroma ideal'}
                      </h2>
                      <p className="text-[13px] text-[#555555] mt-0.5">
                        Busca por nombre, casa de inspiración o explora por familia olfativa.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setAromaPage(1);
                          setOnlyAvailable((v) => !v);
                        }}
                        className={`min-h-[36px] px-3 py-1.5 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          onlyAvailable
                            ? 'bg-[#161412] border-[#161412] text-white'
                            : 'bg-white border-[#E5E5E5] text-[#555555] hover:border-[#BDBDBD]'
                        }`}
                      >
                        {onlyAvailable ? 'Solo disponibles ✓' : 'Mostrar agotados'}
                      </button>
                      <button
                        type="button"
                        onClick={onOpenAvailabilityInfo}
                        aria-label="Información de disponibilidad"
                        className="w-9 h-9 rounded-[8px] border border-[#E5E5E5] text-[#555555] hover:text-[#161412] hover:border-[#BDBDBD] flex items-center justify-center cursor-pointer"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Prominent Boutique Search Bar */}
                  <div className="p-2.5 sm:p-3 rounded-[14px] bg-[#F7F7F7] border border-[#E5E5E5] mb-4">
                    <label
                      htmlFor="aion-aroma-search"
                      className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8C6A3B] mb-1.5 px-0.5"
                    >
                      Buscador de fragancias
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#8C6A3B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="aion-aroma-search"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Escribe el perfume, casa (Dior, Creed, YSL...) o nota"
                        className="w-full min-h-[46px] pl-10 pr-10 py-2.5 bg-white border border-[#D4D4D4] rounded-[10px] text-base sm:text-[15px] font-medium text-[#161412] placeholder:text-[#8F8F8F] placeholder:font-normal focus:outline-none focus:border-[#8C6A3B] focus:ring-3 focus:ring-[#8C6A3B]/15 transition-all"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setDebouncedSearch('');
                            setAromaPage(1);
                          }}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] flex items-center justify-center text-[#555555] hover:text-[#161412] hover:bg-[#F7F7F7] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Olfactory Profile Selector Bar */}
                  {quickFamilyChips.length > 2 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-3">
                      {quickFamilyChips.map((fam) => {
                        const active = selectedFamily === fam.name;
                        return (
                          <button
                            key={fam.name}
                            type="button"
                            onClick={() => {
                              setAromaPage(1);
                              setSelectedFamily(fam.name);
                            }}
                            className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                              active
                                ? 'bg-[#161412] border-[#161412] text-white'
                                : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#555555] hover:border-[#BDBDBD] hover:text-[#161412]'
                            }`}
                          >
                            {fam.name !== 'Todos' && (
                              <span
                                className={`w-2 h-2 rounded-full ${getFamilySwatchColor(fam.name)}`}
                                aria-hidden="true"
                              />
                            )}
                            <span>{fam.name === 'Todos' ? 'Todas las familias' : fam.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Full Dropdown Filters: Olfactory Family & House / Inspiration */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                    <div>
                      <label
                        htmlFor="aion-family-select"
                        className="block text-xs font-medium text-[#555555] mb-1.5"
                      >
                        Familia olfativa ({Math.max(0, familyStats.length - 1)})
                      </label>
                      <div className="relative">
                        <select
                          id="aion-family-select"
                          value={selectedFamily}
                          onChange={(e) => {
                            setAromaPage(1);
                            setSelectedFamily(e.target.value);
                          }}
                          className="w-full min-h-[42px] appearance-none pl-3.5 pr-9 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm font-medium text-[#161412] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white transition-all cursor-pointer"
                        >
                          {familyStats.map((fam) => (
                            <option key={fam.name} value={fam.name}>
                              {fam.name === 'Todos'
                                ? `Todas las familias (${fam.count})`
                                : `${fam.name} (${fam.count})`}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#555555] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="aion-brand-select"
                        className="block text-xs font-medium text-[#555555] mb-1.5"
                      >
                        Casa / Inspiración ({Math.max(0, brandStats.length - 1)})
                      </label>
                      <div className="relative">
                        <select
                          id="aion-brand-select"
                          value={selectedBrand}
                          onChange={(e) => {
                            setAromaPage(1);
                            setSelectedBrand(e.target.value);
                          }}
                          className="w-full min-h-[42px] appearance-none pl-3.5 pr-9 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm font-medium text-[#161412] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white transition-all cursor-pointer"
                        >
                          {brandStats.map((b) => (
                            <option key={b.name} value={b.name}>
                              {b.name === 'Todas'
                                ? `Todas las casas (${b.count})`
                                : `${b.name} (${b.count})`}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#555555] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>

                  {/* Single Clean Status Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-[#EFEFEF]">
                    <span className="text-xs text-[#555555] inline-flex items-center gap-1.5">
                      {aromasLoading && (
                        <Loader2 className="w-3.5 h-3.5 text-[#8C6A3B] animate-spin shrink-0" />
                      )}
                      {showingFeaturedOnly ? (
                        <span>
                          <strong className="text-[#161412]">Selección destacada</strong> · Mostrando{' '}
                          <span className="tabular-nums font-medium">{displayedAromas.length}</span>{' '}
                          de <span className="tabular-nums font-medium">{totalMatches}</span>{' '}
                          fragancias
                        </span>
                      ) : displayedAromas.length < totalMatches ? (
                        <span>
                          Mostrando{' '}
                          <strong className="text-[#161412] tabular-nums">
                            {displayedAromas.length}
                          </strong>{' '}
                          de{' '}
                          <strong className="text-[#161412] tabular-nums">{totalMatches}</strong>{' '}
                          {totalMatches === 1 ? 'aroma' : 'aromas'}
                        </span>
                      ) : (
                        <span>
                          Mostrando{' '}
                          <strong className="text-[#161412] tabular-nums">{totalMatches}</strong>{' '}
                          {totalMatches === 1 ? 'aroma' : 'aromas'}
                        </span>
                      )}
                    </span>

                    <div className="flex items-center gap-2">
                      {hasAnyFilterInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setDebouncedSearch('');
                            setSelectedFamily('Todos');
                            setSelectedBrand('Todas');
                            setAromaPage(1);
                          }}
                          className="min-h-[32px] px-3 py-1 rounded-[8px] text-xs font-medium text-[#8C6A3B] bg-[#FAFAFA] hover:bg-[#EFEFEF] transition-colors cursor-pointer"
                        >
                          Limpiar filtros
                        </button>
                      )}
                      {!hasActiveAromaFilters && showAllAromas && (
                        <button
                          type="button"
                          onClick={() => {
                            setAromaPage(1);
                            setShowAllAromas(false);
                          }}
                          className="min-h-[32px] px-3 py-1 rounded-[8px] text-xs font-medium bg-[#F7F7F7] border border-[#E5E5E5] text-[#161412] hover:bg-[#F2F2F2] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Ver solo destacados</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Aroma Results Grid (No nested desktop scroll trap) */}
                  {aromasLoading && !aromasHasLoaded && displayedAromas.length === 0 ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3" aria-busy="true">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div
                          key={n}
                          className="rounded-[12px] border border-[#EFEFEF] bg-[#F7F7F7] p-4 h-36 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : displayedAromas.length === 0 ? (
                    <div className="py-10 px-4 text-center border border-dashed border-[#E5E5E5] rounded-[12px] bg-[#F7F7F7]">
                      <p className="text-sm text-[#161412] font-semibold mb-1">
                        No encontramos aromas con esos filtros
                      </p>
                      <p className="text-[13px] text-[#555555] mb-4">
                        Prueba limpiando la búsqueda o cambiando la familia olfativa o casa.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setDebouncedSearch('');
                          setSelectedFamily('Todos');
                          setSelectedBrand('Todas');
                          setOnlyAvailable(false);
                          setShowAllAromas(true);
                          setAromaPage(1);
                        }}
                        className="min-h-[40px] px-5 py-2 text-[13px] font-medium bg-[#161412] text-white rounded-[8px] hover:bg-[#2B2621] transition-colors cursor-pointer"
                      >
                        Ver todo el catálogo
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                        {displayedAromas.map((aroma) => {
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
                              className={`rounded-[12px] border p-3 sm:p-4 flex flex-col justify-between transition-all ${
                                !aroma.available
                                  ? 'bg-[#F7F7F7] border-[#EFEFEF] opacity-60'
                                  : isIndividualSelected || pkgEntry
                                  ? 'bg-[#FAFAFA] border-[#8C6A3B] ring-1 ring-[#8C6A3B]/20'
                                  : 'bg-white border-[#E5E5E5] hover:border-[#BDBDBD]'
                              } ${
                                aroma.available && effectiveMode === 'individual'
                                  ? 'cursor-pointer active:scale-[0.99]'
                                  : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#737373] mb-1">
                                  <span
                                    className={`w-2 h-2 rounded-full ${getFamilySwatchColor(aroma.familia)} shrink-0`}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{aroma.familia || 'Perfumería'}</span>
                                </div>
                                <h4 className="text-[13px] sm:text-[15px] font-semibold text-[#161412] leading-snug line-clamp-2">
                                  {aroma.nombre}
                                </h4>
                                <div className="text-[11px] sm:text-xs font-medium text-[#8C6A3B] truncate mt-0.5">
                                  {aroma.brand}
                                </div>
                                {aroma.caracter_energetico && (
                                  <p className="text-[11px] sm:text-[13px] text-[#555555] line-clamp-2 leading-snug mt-1">
                                    {aroma.caracter_energetico}
                                  </p>
                                )}
                              </div>

                              <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-[#EFEFEF] flex items-center justify-between gap-1.5">
                                {!aroma.available ? (
                                  <span className="text-[11px] sm:text-xs text-[#737373] font-medium">
                                    Agotado
                                  </span>
                                ) : effectiveMode === 'individual' ? (
                                  isIndividualSelected ? (
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full">
                                      <span className="text-[11px] sm:text-xs font-semibold text-[#8C6A3B] inline-flex items-center gap-1">
                                        <Check className="w-3.5 h-3.5 shrink-0" />
                                        <span>Elegido</span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          goToStep(3);
                                        }}
                                        className="w-full sm:w-auto sm:ml-auto min-h-[34px] px-2.5 sm:px-3.5 py-1.5 rounded-[7px] bg-[#161412] text-white text-xs font-medium hover:bg-[#2B2621] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <span>Continuar</span>
                                        <ArrowRight className="w-3.5 h-3.5 text-[#D4B47A]" />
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
                                      className="w-full min-h-[36px] py-1.5 px-2.5 sm:px-4 rounded-[7px] text-xs sm:text-[13px] font-medium bg-[#F7F7F7] border border-[#E5E5E5] text-[#161412] hover:bg-[#161412] hover:text-white hover:border-[#161412] transition-colors cursor-pointer"
                                    >
                                      <span className="sm:hidden">Elegir</span>
                                      <span className="hidden sm:inline">Elegir este aroma</span>
                                    </button>
                                  )
                                ) : pkgEntry ? (
                                  <div className="flex items-center justify-between w-full gap-1">
                                    <span className="text-[11px] sm:text-xs font-semibold text-[#8C6A3B] tabular-nums">
                                      ×{pkgEntry.quantity}
                                    </span>
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handlePackageQty(aroma.codigo, -1)}
                                        aria-label={`Quitar uno de ${aroma.nombre}`}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] border border-[#E5E5E5] bg-white flex items-center justify-center text-[#161412] hover:border-[#BDBDBD] cursor-pointer"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={totalPackageUnits >= packageRule.required}
                                        onClick={() => handlePackageQty(aroma.codigo, 1)}
                                        aria-label={`Añadir uno más de ${aroma.nombre}`}
                                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] bg-[#161412] text-white flex items-center justify-center hover:bg-[#2B2621] disabled:opacity-35 cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={totalPackageUnits >= packageRule.required}
                                    onClick={() => handleAddPackageAroma(aroma)}
                                    className="w-full min-h-[36px] py-1.5 px-3 rounded-[7px] text-xs font-medium bg-[#161412] text-white hover:bg-[#2B2621] disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    + Añadir
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Single Clean Expand Catalog CTA or Paginated Load More */}
                      {showingFeaturedOnly && (
                        <div className="mt-5 pt-4 border-t border-[#EFEFEF] text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setAromaPage(1);
                              setShowAllAromas(true);
                            }}
                            className="min-h-[44px] px-6 py-2.5 bg-[#161412] hover:bg-[#2B2621] text-white text-sm font-medium rounded-[8px] shadow-boutique-card inline-flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4 text-[#D4B47A]" />
                            <span>Explorar todo el catálogo ({totalMatches} aromas)</span>
                          </button>
                        </div>
                      )}

                      {!showingFeaturedOnly && hasMoreAromas && (
                        <div className="mt-5 pt-4 border-t border-[#EFEFEF] text-center">
                          <button
                            type="button"
                            disabled={aromasLoading}
                            onClick={() => setAromaPage((p) => p + 1)}
                            className="min-h-[42px] px-5 py-2.5 bg-white hover:bg-[#F7F7F7] border border-[#D4D4D4] hover:border-[#8C6A3B] text-[#161412] text-sm font-medium rounded-[8px] inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {aromasLoading && <Loader2 className="w-4 h-4 animate-spin text-[#8C6A3B]" />}
                            <span>
                              Cargar más aromas (mostrando {displayedAromas.length} de {totalMatches})
                            </span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ================= STEP 3: REVISAR, CUPÓN Y AÑADIR ================= */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-boutique-card p-5 sm:p-6">
                  <h2 className="font-serif text-2xl font-semibold text-[#161412] mb-4">
                    Revisión de tu selección
                  </h2>

                  <div className="divide-y divide-[#EFEFEF] text-sm">
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="text-xs text-[#555555] block">Frasco y concentración</span>
                        <span className="font-semibold text-[#161412]">
                          {currentBottle?.name} ({size}) · {currentConcMeta.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="text-xs font-medium text-[#8C6A3B] hover:underline py-1.5 px-2 shrink-0 cursor-pointer"
                      >
                        Cambiar
                      </button>
                    </div>

                    {effectiveMode === 'individual' && selectedAroma ? (
                      <>
                        <div className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <span className="text-xs text-[#555555] block">Aroma elegido</span>
                            <span className="font-semibold text-[#161412] block truncate">
                              {selectedAroma.nombre}
                            </span>
                            {selectedAroma.brand && (
                              <span className="text-xs text-[#8C6A3B] block truncate">
                                {selectedAroma.brand}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(2)}
                            className="text-xs font-medium text-[#8C6A3B] hover:underline py-1.5 px-2 shrink-0 cursor-pointer"
                          >
                            Cambiar
                          </button>
                        </div>

                        <div className="py-4 flex items-center justify-between gap-4">
                          <div>
                            <span className="text-sm font-medium text-[#161412] block">
                              Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                            </span>
                            <span className="text-xs text-[#555555] tabular-nums">
                              +{formatMXN(feromonasExtra)} por unidad
                            </span>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={withFeromonas}
                            aria-label="Activar feromonas"
                            onClick={() => setWithFeromonas((v) => !v)}
                            className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                              withFeromonas ? 'bg-[#8C6A3B]' : 'bg-[#D4D4D4]'
                            }`}
                          >
                            <span
                              className={`block w-4 h-4 rounded-full bg-white transform transition-transform ${
                                withFeromonas ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="py-4 flex items-center justify-between gap-4">
                          <span className="text-[#555555]">Cantidad de unidades</span>
                          <div className="inline-flex items-center border border-[#E5E5E5] rounded-[8px] overflow-hidden bg-white">
                            <button
                              type="button"
                              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                              aria-label="Reducir cantidad"
                              className="w-10 h-10 flex items-center justify-center text-[#161412] hover:bg-[#F7F7F7] cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="w-10 text-center text-sm font-semibold text-[#161412] tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => setQuantity((q) => q + 1)}
                              aria-label="Aumentar cantidad"
                              className="w-10 h-10 flex items-center justify-center text-[#161412] hover:bg-[#F7F7F7] cursor-pointer"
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
                            <span className="text-xs text-[#555555] block">Paquete seleccionado</span>
                            <span className="font-semibold text-[#161412]">
                              Llevas {packageRule.required} · Pagas {packageRule.payFor}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(2)}
                            className="text-xs font-medium text-[#8C6A3B] hover:underline py-1.5 px-2 shrink-0 cursor-pointer"
                          >
                            Editar aromas
                          </button>
                        </div>
                        <ul className="space-y-2">
                          {packageAromas.map((a) => (
                            <li
                              key={a.codigo}
                              className="flex items-center justify-between gap-2 text-xs text-[#161412] bg-[#F7F7F7] border border-[#EFEFEF] px-3.5 py-2.5 rounded-[8px]"
                            >
                              <span className="min-w-0 truncate">
                                <span className="font-medium text-[#161412]">{a.nombre}</span>
                                {a.brand && (
                                  <span className="text-[#555555] ml-1.5">· {a.brand}</span>
                                )}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleTogglePackageFeromonas(a.codigo)}
                                  className={`min-h-[30px] px-2.5 rounded-[6px] text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                                    a.withFeromonas
                                      ? 'bg-[#8C6A3B] text-white border-[#8C6A3B]'
                                      : 'bg-white text-[#555555] border-[#E5E5E5]'
                                  }`}
                                >
                                  +Fero {a.withFeromonas ? '✓' : ''}
                                </button>
                                <span className="font-semibold tabular-nums">×{a.quantity}</span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#EFEFEF] space-y-3">
                    {liveDiscount > 0 && appliedCoupon ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs sm:text-sm text-[#555555]">
                          <span>Subtotal de este artículo</span>
                          <span className="tabular-nums font-medium">{formatMXN(liveTotal)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs sm:text-sm text-[#1F6B48] font-semibold">
                          <span>
                            Descuento cupón{' '}
                            <span className="font-mono">{appliedCoupon.code}</span>
                          </span>
                          <span className="tabular-nums">-{formatMXN(liveDiscount)}</span>
                        </div>
                        <div className="pt-2 border-t border-[#EFEFEF] flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-[#161412]">
                            Total con descuento
                          </span>
                          <div className="flex items-baseline gap-2">
                            <span className="text-sm text-[#737373] line-through tabular-nums">
                              {formatMXN(liveTotal)}
                            </span>
                            <span className="text-3xl font-bold text-[#161412] tracking-[-0.025em] tabular-nums">
                              {formatMXN(liveFinalTotal)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-baseline justify-between">
                        <span className="text-sm font-medium text-[#555555]">
                          Total de este artículo
                        </span>
                        <span className="text-3xl font-bold text-[#161412] tracking-[-0.025em] tabular-nums">
                          {formatMXN(liveTotal)}
                        </span>
                      </div>
                    )}

                    {/* Free-Shipping Progress Indicator */}
                    {config.freeShippingThreshold > 0 && (
                      <div className="bg-[#F7F7F7] border border-[#EFEFEF] rounded-[10px] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#161412]">
                            <Truck
                              className={`w-3.5 h-3.5 ${
                                projectedFreeShipping ? 'text-[#1F6B48]' : 'text-[#8C6A3B]'
                              }`}
                            />
                            {projectedFreeShipping ? (
                              <span className="text-[#1F6B48] font-semibold">
                                ¡Envío gratis incluido!
                              </span>
                            ) : (
                              <span>
                                Te faltan{' '}
                                <strong className="tabular-nums">
                                  {formatMXN(missingForFreeShipping)}
                                </strong>{' '}
                                para envío gratis
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-[#737373] tabular-nums shrink-0">
                            {Math.round(freeShippingProgressPct)}%
                          </span>
                        </div>
                        <div className="h-1.5 bg-[#E5E5E5] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 rounded-full ${
                              projectedFreeShipping ? 'bg-[#1F6B48]' : 'bg-[#8C6A3B]'
                            }`}
                            style={{ width: `${freeShippingProgressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Coupon Box */}
                <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-boutique-card p-5 sm:p-6">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#161412] mb-3">
                    <Tag className="w-4 h-4 text-[#8C6A3B]" />
                    <span>Código promocional (opcional)</span>
                  </div>

                  {appliedCoupon ? (
                    <div className="flex items-center justify-between gap-3 bg-[#1B1815] shadow-boutique-dark rounded-[8px] px-4 py-3 text-[13px] text-white">
                      <div className="min-w-0">
                        <div>
                          Cupón{' '}
                          <strong className="font-mono text-[#D4B47A]">{appliedCoupon.code}</strong>{' '}
                          activo — {appliedCoupon.description}
                        </div>
                        {liveDiscount > 0 && (
                          <div className="text-xs text-[#6EC59A] font-medium mt-0.5 tabular-nums">
                            Ahorro aplicado en este artículo: -{formatMXN(liveDiscount)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveCoupon();
                          setCouponFeedback(null);
                        }}
                        className="text-xs font-medium text-[#C5C5C5] hover:text-white underline py-1 cursor-pointer shrink-0"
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
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleApplyCouponClick();
                            }
                          }}
                          placeholder="Ej. A10N"
                          maxLength={24}
                          className="flex-1 min-h-[42px] px-3.5 py-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded-[8px] text-base sm:text-sm font-mono uppercase text-[#161412] placeholder:text-[#8F8F8F] focus:outline-none focus:border-[#8C6A3B] focus:ring-2 focus:ring-[#8C6A3B]/20 focus:bg-white"
                        />
                        <button
                          type="button"
                          disabled={applyingCoupon}
                          onClick={() => void handleApplyCouponClick()}
                          className="min-h-[42px] px-5 py-2 bg-white border border-[#E5E5E5] hover:bg-[#F7F7F7] disabled:opacity-60 text-[#161412] text-[13px] font-medium rounded-[8px] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {applyingCoupon ? 'Validando...' : 'Aplicar'}
                        </button>
                      </div>
                      {couponFeedback && (
                        <p
                          className={`text-xs mt-2 ${
                            couponFeedback.type === 'success'
                              ? 'text-[#1F6B48]'
                              : 'text-[#b91c1c]'
                          }`}
                        >
                          {couponFeedback.text}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Inline Add-to-Cart Action Bar right after Coupons */}
                <div className="bg-white rounded-[16px] border border-[#E5E5E5] shadow-boutique-card p-4 sm:p-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      aria-label="Volver al paso anterior"
                      className="w-11 h-11 rounded-[10px] border border-[#E5E5E5] bg-white hover:bg-[#F7F7F7] flex items-center justify-center text-[#161412] active:scale-95 transition-all shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="text-xs text-[#555555] truncate">
                        {effectiveMode === 'package'
                          ? `Paquete ${packageRule.required}×${packageRule.payFor} · ${size}`
                          : `${selectedAroma?.nombre || 'Tu perfume'} · ×${quantity}`}
                      </div>
                      <div className="flex flex-wrap items-baseline gap-1.5 leading-tight tabular-nums mt-0.5">
                        <span className="text-2xl font-bold text-[#161412]">
                          {formatMXN(liveFinalTotal)}
                        </span>
                        {liveDiscount > 0 && appliedCoupon && (
                          <>
                            <span className="text-xs text-[#737373] line-through">
                              {formatMXN(liveTotal)}
                            </span>
                            <span className="text-xs font-semibold text-[#1F6B48]">
                              -{formatMXN(liveDiscount)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoNext}
                    className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 bg-[#161412] hover:bg-[#2B2621] active:scale-[0.98] text-white text-sm font-medium rounded-[10px] shadow-boutique-card transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 text-[#D4B47A]" />
                    <span>
                      {effectiveMode === 'package' ? 'Añadir paquete' : 'Añadir al carrito'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Sticky Live Summary Panel (Desktop) — Warm Obsidian */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24">
            <div className="bg-[#1B1815] bg-atelier-dark-radial rounded-[16px] shadow-boutique-dark p-6 text-white">
              <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
                <div className="w-16 h-16 rounded-[10px] overflow-hidden bg-[#2B251F] shadow-boutique-dark-elevated shrink-0 flex items-center justify-center">
                  {bottlesLoaded && currentBottle ? (
                    <SafeImage
                      src={currentBottle.image}
                      cacheKey={currentBottle.updatedAt}
                      alt={currentBottle.name}
                      className="w-full h-full object-cover"
                    />
                  ) : !bottlesLoaded ? (
                    <div className="w-full h-full bg-[#2F2923] animate-pulse" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-5 h-5 text-[#D4B47A]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4B47A]">
                    {effectiveMode === 'package'
                      ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                      : 'Perfume individual'}
                  </div>
                  <div className="text-[16px] font-semibold text-white truncate mt-0.5">
                    {currentBottle?.name || 'Frasco'}
                  </div>
                  <div className="text-xs text-[#A3A3A3] truncate">
                    {size} · {currentConcMeta.label}
                  </div>
                </div>
              </div>

              <div className="py-4 space-y-2.5 text-[13px] border-b border-white/10">
                <div className="flex justify-between">
                  <span className="text-[#A3A3A3]">Precio base unitario</span>
                  <span className="text-white font-medium tabular-nums">
                    {formatMXN(baseUnitPrice)}
                  </span>
                </div>
                {effectiveMode === 'individual' ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#A3A3A3]">Aroma</span>
                      <span className="text-white font-medium truncate max-w-[170px]">
                        {selectedAroma ? selectedAroma.nombre : 'Por elegir'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A3A3A3]">Feromonas</span>
                      <span className="text-white">
                        {withFeromonas ? `+${formatMXN(feromonasExtra)}` : 'No'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A3A3A3]">Cantidad</span>
                      <span className="text-white font-medium tabular-nums">×{quantity}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[#A3A3A3]">Aromas elegidos</span>
                      <span className="text-white font-medium tabular-nums">
                        {totalPackageUnits} / {packageRule.required}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A3A3A3]">Ahorro del paquete</span>
                      <span className="text-[#D4B47A] font-medium tabular-nums">
                        -{formatMXN(packageSaving)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="py-4 space-y-3">
                {liveDiscount > 0 && appliedCoupon ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-[#A3A3A3]">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatMXN(liveTotal)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-[#6EC59A] font-semibold">
                      <span>Cupón {appliedCoupon.code}</span>
                      <span className="tabular-nums">-{formatMXN(liveDiscount)}</span>
                    </div>
                    <div className="pt-1.5 border-t border-white/10 flex items-baseline justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#D4D4D4]">
                        Precio con descuento
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs text-[#A3A3A3] line-through tabular-nums">
                          {formatMXN(liveTotal)}
                        </span>
                        <span className="text-3xl font-bold text-white tracking-[-0.025em] tabular-nums">
                          {formatMXN(liveFinalTotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#A3A3A3]">Precio final</span>
                    <span className="text-3xl font-bold text-white tracking-[-0.025em] tabular-nums">
                      {formatMXN(liveTotal)}
                    </span>
                  </div>
                )}

                {config.freeShippingThreshold > 0 && (
                  <div className="bg-white/[0.05] border border-white/10 rounded-[10px] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[#E5E5E5]">
                        <Truck
                          className={`w-3.5 h-3.5 shrink-0 ${
                            projectedFreeShipping ? 'text-[#6EC59A]' : 'text-[#D4B47A]'
                          }`}
                        />
                        {projectedFreeShipping ? (
                          <span className="text-[#6EC59A] font-semibold">
                            ¡Envío gratis incluido!
                          </span>
                        ) : (
                          <span>
                            Faltan{' '}
                            <strong className="text-white tabular-nums">
                              {formatMXN(missingForFreeShipping)}
                            </strong>{' '}
                            para envío gratis
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 rounded-full ${
                          projectedFreeShipping ? 'bg-[#6EC59A]' : 'bg-[#D4B47A]'
                        }`}
                        style={{ width: `${freeShippingProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
                    aria-label="Paso anterior"
                    className="min-h-[44px] px-3.5 py-2.5 bg-[#2B251F] hover:bg-white/15 rounded-[8px] text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGoNext}
                  className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-[8px] text-sm font-medium transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                    step === 2 && !canProceedToStep3
                      ? 'bg-[#2B251F] text-[#C5C5C5] hover:bg-white/15'
                      : 'bg-[#8C6A3B] text-white hover:bg-[#74562E] shadow-boutique-gold'
                  }`}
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
      </div>

      {/* Compact Mobile Sticky Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/96 backdrop-blur-md border-t border-[#E5E5E5] px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
              aria-label="Paso anterior"
              className="w-10 h-10 rounded-[8px] border border-[#E5E5E5] bg-white flex items-center justify-center text-[#161412] active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs text-[#555555] truncate">
              {step === 1 && `${size} · ${currentConcMeta.label} · ${currentBottle?.name || ''}`}
              {step === 2 &&
                (effectiveMode === 'package'
                  ? `Paquete ${totalPackageUnits}/${packageRule.required} aromas`
                  : selectedAroma
                  ? selectedAroma.nombre
                  : 'Elige tu aroma')}
              {step === 3 &&
                (effectiveMode === 'package'
                  ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                  : `${selectedAroma?.nombre || ''} · ×${quantity}`)}
            </div>
            <div className="flex items-baseline gap-1.5 leading-tight tabular-nums">
              <span className="text-xl font-bold text-[#161412]">
                {formatMXN(liveFinalTotal)}
              </span>
              {liveDiscount > 0 && appliedCoupon && (
                <>
                  <span className="text-xs text-[#737373] line-through">
                    {formatMXN(liveTotal)}
                  </span>
                  <span className="text-[11px] font-semibold text-[#1F6B48]">
                    -{formatMXN(liveDiscount)}
                  </span>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleGoNext}
            className={`min-h-[42px] px-4 sm:px-5 py-2 rounded-[8px] text-[13px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
              step === 2 && !canProceedToStep3
                ? 'bg-[#F7F7F7] border border-[#E5E5E5] text-[#161412]'
                : 'bg-[#161412] text-white hover:bg-[#2B2621]'
            }`}
          >
            <span>
              {step === 1
                ? 'Elegir aroma'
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
            {step < 3 && (
              <ArrowRight
                className={`w-4 h-4 ${
                  step === 2 && !canProceedToStep3 ? 'text-[#8C6A3B]' : 'text-[#D4B47A]'
                }`}
              />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
