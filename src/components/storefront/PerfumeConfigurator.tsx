import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDashed,
  Eye,
  EyeOff,
  Gift,
  Info,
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
  aromas: Aroma[];
  bottles: BottleModel[];
  cartItems: CartItem[];
  appliedCoupon: PromoCode | null;
  onApplyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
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
  cartItems,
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
  const [showAllAromas, setShowAllAromas] = useState<boolean>(false);
  const [selectedAroma, setSelectedAroma] = useState<Aroma | null>(null);
  const [withFeromonas, setWithFeromonas] = useState(false);
  const [packageAromas, setPackageAromas] = useState<PromoAromaSelection[]>([]);
  const [packageListOpen, setPackageListOpen] = useState(true);

  // Concentration visual burst overlay
  const [concBurst, setConcBurst] = useState<{ meta: ConcentrationMeta; id: number } | null>(null);

  // Step 3: Quantity & coupon
  const [quantity, setQuantity] = useState(1);
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const scrollToStepper = () => {
    requestAnimationFrame(() => {
      stepperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const concCarouselRef = useRef<HTMLDivElement | null>(null);
  const bottleCarouselRef = useRef<HTMLDivElement | null>(null);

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

  const brandStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of aromas) {
      if (onlyAvailable && !a.available) continue;
      if (!a.brand) continue;
      counts.set(a.brand, (counts.get(a.brand) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
    const totalCount = aromas.filter((a) => (!onlyAvailable ? true : a.available)).length;
    return [{ name: 'Todas', count: totalCount }, ...sorted.map(([name, count]) => ({ name, count }))];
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

  const shouldShowAromaList = showAllAromas || hasActiveAromaFilters;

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

  const packageSaving = isStep1Complete
    ? baseUnitPrice * (packageRule.required - packageRule.payFor)
    : 0;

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
  const projectedSubtotal = cartSubtotal + liveTotal;
  const projectedFreeShipping =
    (effectiveMode === 'package' && packageRule.freeShipping) ||
    hasCartFreeShippingPromo ||
    (config.freeShippingThreshold > 0 && projectedSubtotal >= config.freeShippingThreshold);
  const missingForFreeShipping = Math.max(0, config.freeShippingThreshold - projectedSubtotal);
  const freeShippingProgressPct =
    projectedFreeShipping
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
      {/* Clerk Atmospheric Hero Halo Band */}
      <section
        className={`${
          step === 1 ? 'block' : 'hidden lg:block'
        } bg-clerk-hero-halo border-b border-[#d9d9de] mb-8 sm:mb-10`}
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 lg:pt-14 pb-10 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="mb-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-[#d9d9de] text-xs font-medium text-[#6c47ff] shadow-clerk-outline">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Alta Perfumería Concentrada</span>
                </span>
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-[52px] font-bold text-[#131316] tracking-[-0.035em] leading-[1.08] mb-4">
                {config.heroTitle}
              </h1>
              <p className="text-base sm:text-[17px] font-normal text-[#5e5f6e] leading-[1.55] max-w-xl mb-7">
                {config.heroSubtitle}. Configura tu fragancia individual o paquete con ahorro en 3 pasos claros.
              </p>

              {/* Signature Paired Electric Violet Primary + White Outlined Secondary CTA Row */}
              <div className="flex flex-wrap items-center gap-3 mb-7">
                <button
                  type="button"
                  onClick={scrollToStepper}
                  className="min-h-[44px] px-5 py-2.5 bg-[#6c47ff] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet hover:bg-[#5b38eb] active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>Configurar perfume</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenAvailabilityInfo}
                  className="min-h-[44px] px-5 py-2.5 bg-white text-[#131316] border border-[#d9d9de] hover:bg-[#f7f7f8] text-sm font-medium rounded-[6px] shadow-clerk-outline transition-colors cursor-pointer whitespace-nowrap"
                >
                  Disponibilidad
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#5e5f6e]">
                <span className="text-[#131316] font-semibold inline-flex items-center gap-1">
                  <span className="text-[#6c47ff]">★</span> {config.ratingText}
                </span>
                <span className="text-[#d9d9de]" aria-hidden="true">·</span>
                <span>Envío gratis desde {formatMXN(config.freeShippingThreshold)}</span>
                <span className="text-[#d9d9de]" aria-hidden="true">·</span>
                <span className="font-mono text-xs tabular-nums text-[#131316]">
                  {aromas.filter((a) => a.available).length} aromas
                </span>
              </div>
            </div>

            {/* Right Dark Obsidian Showcase Frame */}
            <div className="lg:col-span-6">
              <div className="aspect-[16/10] lg:h-full lg:min-h-[320px] w-full overflow-hidden rounded-[16px] bg-[#212126] bg-clerk-dark-radial p-2.5 shadow-clerk-dark">
                <div className="w-full h-full overflow-hidden rounded-[12px] bg-[#1a1a1f]">
                  <SafeImage
                    src={config.heroImage}
                    alt={config.heroTitle}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-2">
        {/* Clean 3-Step Segmented Stepper */}
        <nav
          ref={stepperRef}
          aria-label="Pasos de configuración"
          className="mb-8 scroll-mt-20"
        >
          <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-white rounded-[12px] border border-[#d9d9de] shadow-clerk-card">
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
                  className={`min-h-[42px] flex items-center justify-center gap-1.5 sm:gap-2 py-2 px-3 rounded-[8px] text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#131316] text-white'
                      : isCompleted
                      ? 'bg-[#f7f7f8] text-[#131316] hover:bg-[#eeeef0]'
                      : 'text-[#5e5f6e] hover:bg-[#f7f7f8] hover:text-[#131316]'
                  }`}
                >
                  {isCompleted && !isActive && (
                    <Check className="w-3.5 h-3.5 text-[#6c47ff] shrink-0" strokeWidth={2.5} />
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
                <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
                    <div>
                      <div className="text-[15px] font-semibold text-[#131316] tracking-[-0.015em]">
                        {isStep1Complete
                          ? 'Configuración completa — tu precio está listo abajo'
                          : `Guía de selección · Te ${4 - step1SelectedCount === 1 ? 'falta 1 opción' : `faltan ${4 - step1SelectedCount} opciones`}`}
                      </div>
                      <p className="text-[13px] text-[#5e5f6e] mt-0.5">
                        {isStep1Complete
                          ? 'Elegiste las 4 opciones. Ya puedes continuar al catálogo de aromas.'
                          : 'Toca cualquier recuadro pendiente para ir directo y revelar tu precio final.'}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#6c47ff] bg-[#6c47ff]/[0.08] px-2.5 py-1 rounded-full tabular-nums shrink-0 self-start sm:self-center">
                      {step1SelectedCount} / 4
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-1.5 bg-[#eeeef0] rounded-full overflow-hidden mb-4">
                    <div
                      className="h-full bg-[#6c47ff] transition-all duration-300 rounded-full"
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
                              ? 'bg-[#f7f7f8] border-[#131316]/30'
                              : isNext
                              ? 'bg-[#6c47ff]/[0.06] border-[#6c47ff] ring-2 ring-[#6c47ff]/15'
                              : 'bg-white border-[#d9d9de] hover:border-[#9394a1]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 mb-1">
                            <span className="text-xs font-medium text-[#5e5f6e]">
                              {idx + 1}. {item.label}
                            </span>
                            {item.done ? (
                              <span className="w-4 h-4 rounded-full bg-[#131316] text-white flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5" strokeWidth={2.75} />
                              </span>
                            ) : (
                              <CircleDashed
                                className={`w-4 h-4 shrink-0 ${
                                  isNext ? 'text-[#6c47ff]' : 'text-[#9394a1]'
                                }`}
                              />
                            )}
                          </div>
                          <div
                            className={`text-[13px] font-semibold truncate ${
                              item.done
                                ? 'text-[#131316]'
                                : isNext
                                ? 'text-[#6c47ff]'
                                : 'text-[#747686]'
                            }`}
                          >
                            {item.value || (isNext ? 'Elegir ahora' : 'Falta elegir')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1A. Size Section (2-column fit on mobile & desktop, no horizontal scroll) */}
                <div
                  ref={sizeSectionRef}
                  className={`rounded-[16px] p-4 sm:p-5 transition-all scroll-mt-24 bg-white shadow-clerk-card border ${
                    nextMissingField === 'size'
                      ? 'border-[#6c47ff]/60 ring-2 ring-[#6c47ff]/10'
                      : 'border-[#d9d9de]/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                        1. Tamaño del frasco
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#5e5f6e] mt-0.5">
                        Elige el volumen ideal para ti.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                          size
                            ? 'bg-[#eeeef0] text-[#131316]'
                            : nextMissingField === 'size'
                            ? 'bg-[#6c47ff]/[0.1] text-[#6c47ff]'
                            : 'text-[#747686]'
                        }`}
                      >
                        {size ? 'Elegido ✓' : 'Siguiente paso'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {(['30ml', '100ml'] as BottleSize[]).map((s) => {
                      const active = size === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => handleSizeChange(s)}
                          className={`p-3 sm:p-4 rounded-[12px] border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between min-h-[82px] ${
                            active
                              ? 'bg-[#131316] border-[#131316] text-white'
                              : 'bg-[#f7f7f8]/70 border-[#d9d9de] text-[#131316] hover:bg-white hover:border-[#9394a1]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-base sm:text-lg font-semibold tracking-[-0.015em]">
                              {s === '30ml' ? '30 ml' : '100 ml'}
                            </span>
                            {active && <Check className="w-4 h-4 text-[#5de3ff] shrink-0" />}
                          </div>
                          <p
                            className={`text-[11px] sm:text-[13px] mt-1 leading-snug ${
                              active ? 'text-[#9394a1]' : 'text-[#5e5f6e]'
                            }`}
                          >
                            {s === '30ml'
                              ? 'Portátil · Ideal para llevar'
                              : 'Boutique · Máximo rendimiento'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1B. Mode Section (2-column fit on mobile & desktop, no horizontal scroll) */}
                <div
                  ref={modeSectionRef}
                  className={`rounded-[16px] p-4 sm:p-5 transition-all scroll-mt-24 bg-white shadow-clerk-card border ${
                    nextMissingField === 'mode'
                      ? 'border-[#6c47ff]/60 ring-2 ring-[#6c47ff]/10'
                      : 'border-[#d9d9de]/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                        2. Modalidad de compra
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#5e5f6e] mt-0.5">
                        Elige unidad individual o paquete con ahorro.
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium px-2.5 py-0.5 rounded-full shrink-0 whitespace-nowrap ${
                        effectiveMode
                          ? 'bg-[#eeeef0] text-[#131316]'
                          : nextMissingField === 'mode'
                          ? 'bg-[#6c47ff]/[0.1] text-[#6c47ff]'
                          : 'text-[#747686]'
                      }`}
                    >
                      {effectiveMode
                        ? 'Elegido ✓'
                        : nextMissingField === 'mode'
                        ? 'Siguiente paso'
                        : 'Pendiente'}
                    </span>
                  </div>

                  <div
                    className={`grid gap-2.5 ${packageAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleModeChange('individual')}
                      className={`p-3 sm:p-4 rounded-[12px] border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between min-h-[88px] ${
                        effectiveMode === 'individual'
                          ? 'bg-[#131316] border-[#131316] text-white'
                          : 'bg-[#f7f7f8]/70 border-[#d9d9de] text-[#131316] hover:bg-white hover:border-[#9394a1]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5 mb-1">
                        <span className="text-[13px] sm:text-[15px] font-semibold leading-tight">
                          Unidad individual
                        </span>
                        {effectiveMode === 'individual' && (
                          <Check className="w-4 h-4 text-[#5de3ff] shrink-0" />
                        )}
                      </div>
                      <p
                        className={`text-[11px] sm:text-[13px] leading-snug ${
                          effectiveMode === 'individual' ? 'text-[#9394a1]' : 'text-[#5e5f6e]'
                        }`}
                      >
                        1 aroma personalizado a tu gusto.
                      </p>
                    </button>

                    {packageAvailable && (
                      <button
                        type="button"
                        onClick={() => handleModeChange('package')}
                        className={`p-3 sm:p-4 rounded-[12px] border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between min-h-[88px] ${
                          effectiveMode === 'package'
                            ? 'bg-[#131316] border-[#131316] text-white'
                            : 'bg-[#6c47ff]/[0.04] border-[#6c47ff]/30 text-[#131316] hover:border-[#6c47ff]/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1.5 mb-1">
                          <span className="text-[13px] sm:text-[15px] font-semibold inline-flex items-center gap-1 min-w-0 leading-tight">
                            <Gift
                              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                                effectiveMode === 'package' ? 'text-[#5de3ff]' : 'text-[#6c47ff]'
                              }`}
                            />
                            <span className="truncate">
                              {size
                                ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                                : 'Paquete ahorro'}
                            </span>
                          </span>
                          {effectiveMode === 'package' && (
                            <Check className="w-4 h-4 text-[#5de3ff] shrink-0" />
                          )}
                        </div>
                        <p
                          className={`text-[11px] sm:text-[13px] leading-snug ${
                            effectiveMode === 'package' ? 'text-[#9394a1]' : 'text-[#5e5f6e]'
                          }`}
                        >
                          {size
                            ? `Llevas ${packageRule.required}, pagas ${packageRule.payFor}${
                                packageRule.freeShipping ? ' · Envío gratis' : ''
                              }`
                            : 'Llevas más pagando menos'}
                        </p>
                      </button>
                    )}
                  </div>
                </div>

                {/* 1C. Concentration Selection (Horizontal Carousel) */}
                <div
                  ref={concSectionRef}
                  className={`rounded-[16px] p-4 sm:p-5 transition-all scroll-mt-24 bg-white shadow-clerk-card border ${
                    nextMissingField === 'conc'
                      ? 'border-[#6c47ff]/60 ring-2 ring-[#6c47ff]/10'
                      : 'border-[#d9d9de]/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                        3. Nivel de concentración
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#5e5f6e] mt-0.5">
                        Desliza para elegir proyección y duración en piel.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                          conc
                            ? 'bg-[#eeeef0] text-[#131316]'
                            : nextMissingField === 'conc'
                            ? 'bg-[#6c47ff]/[0.1] text-[#6c47ff]'
                            : 'text-[#747686]'
                        }`}
                      >
                        {conc
                          ? 'Elegido ✓'
                          : nextMissingField === 'conc'
                          ? 'Siguiente paso'
                          : 'Pendiente'}
                      </span>
                      <div className="hidden sm:flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Deslizar concentraciones a la izquierda"
                          onClick={() => scrollCarousel(concCarouselRef, 'left')}
                          className="w-7 h-7 rounded-[6px] border border-[#d9d9de] bg-white hover:bg-[#f7f7f8] text-[#131316] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Deslizar concentraciones a la derecha"
                          onClick={() => scrollCarousel(concCarouselRef, 'right')}
                          className="w-7 h-7 rounded-[6px] border border-[#d9d9de] bg-white hover:bg-[#f7f7f8] text-[#131316] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div
                    ref={concCarouselRef}
                    className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-1 px-1"
                  >
                    {CONCENTRATIONS.map((c) => {
                      const active = conc === c.key;
                      return (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => handleConcChange(c.key)}
                          className={`w-[152px] sm:w-[172px] shrink-0 snap-start p-3.5 rounded-[12px] border text-left transition-all active:scale-[0.97] cursor-pointer flex flex-col justify-between min-h-[96px] ${
                            active
                              ? 'bg-[#131316] border-[#131316] text-white'
                              : 'bg-[#f7f7f8]/70 border-[#d9d9de] text-[#131316] hover:bg-white hover:border-[#9394a1]'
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
                                          ? c.intensity === 4
                                            ? 'bg-[#fcd34d]'
                                            : 'bg-[#5de3ff]'
                                          : 'bg-[#6c47ff]'
                                        : active
                                        ? 'bg-white/20'
                                        : 'bg-[#d9d9de]'
                                    }`}
                                  />
                                ))}
                              </div>
                              {active && <Check className="w-4 h-4 text-[#5de3ff] shrink-0" />}
                            </div>
                            <div className="text-sm font-semibold leading-tight">{c.label}</div>
                            <div
                              className={`text-xs mt-1 ${
                                active ? 'text-[#9394a1]' : 'text-[#5e5f6e]'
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

                {/* 1D. Bottle Style Selection (Horizontal Carousel) */}
                <div
                  ref={bottleSectionRef}
                  className={`rounded-[16px] p-4 sm:p-5 transition-all scroll-mt-24 bg-white shadow-clerk-card border ${
                    nextMissingField === 'bottle'
                      ? 'border-[#6c47ff]/60 ring-2 ring-[#6c47ff]/10'
                      : 'border-[#d9d9de]/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                        4. Diseño de frasco {size ? `(${size})` : ''}
                      </h2>
                      <p className="text-xs sm:text-[13px] text-[#5e5f6e] mt-0.5">
                        Desliza los diseños y selecciona tu envase para ver el precio final.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                          currentBottle
                            ? 'bg-[#eeeef0] text-[#131316]'
                            : nextMissingField === 'bottle'
                            ? 'bg-[#6c47ff]/[0.1] text-[#6c47ff]'
                            : 'text-[#747686]'
                        }`}
                      >
                        {currentBottle
                          ? 'Elegido ✓'
                          : nextMissingField === 'bottle'
                          ? 'Último paso'
                          : 'Pendiente'}
                      </span>
                      {size && sizeBottles.length > 2 && (
                        <div className="hidden sm:flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Deslizar frascos a la izquierda"
                            onClick={() => scrollCarousel(bottleCarouselRef, 'left')}
                            className="w-7 h-7 rounded-[6px] border border-[#d9d9de] bg-white hover:bg-[#f7f7f8] text-[#131316] flex items-center justify-center cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Deslizar frascos a la derecha"
                            onClick={() => scrollCarousel(bottleCarouselRef, 'right')}
                            className="w-7 h-7 rounded-[6px] border border-[#d9d9de] bg-white hover:bg-[#f7f7f8] text-[#131316] flex items-center justify-center cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {!size ? (
                    <div className="py-7 px-4 text-center border border-dashed border-[#d9d9de] rounded-[12px] bg-[#f7f7f8]">
                      <p className="text-sm text-[#131316] font-medium mb-1">
                        Primero selecciona el tamaño (30 ml o 100 ml)
                      </p>
                      <p className="text-xs sm:text-[13px] text-[#5e5f6e] mb-3.5">
                        Los diseños de frasco disponibles aparecerán en carrusel aquí.
                      </p>
                      <button
                        type="button"
                        onClick={() => scrollToStep1Section('size')}
                        className="min-h-[36px] px-4 py-1.5 rounded-[6px] bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium shadow-clerk-outline cursor-pointer"
                      >
                        Ir a elegir tamaño
                      </button>
                    </div>
                  ) : sizeBottles.length === 0 ? (
                    <p className="text-sm text-[#5e5f6e] py-6 text-center">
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
                                ? 'border-[#6c47ff] ring-2 ring-[#6c47ff]/20 shadow-clerk-card'
                                : 'border-[#d9d9de] hover:border-[#9394a1]'
                            }`}
                          >
                            {active && (
                              <span
                                aria-label="Seleccionado"
                                className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-[#6c47ff] text-white flex items-center justify-center shadow-clerk-violet"
                              >
                                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                              </span>
                            )}
                            <div className="aspect-square w-full overflow-hidden bg-[#f7f7f8]">
                              <SafeImage
                                src={bottle.image}
                                alt={bottle.name}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                            </div>
                            <div className="p-3">
                              <div className="text-[13px] font-semibold text-[#131316] line-clamp-1">
                                {bottle.name}
                              </div>
                              <div
                                className={`text-[11px] mt-0.5 ${
                                  active ? 'text-[#6c47ff] font-medium' : 'text-[#5e5f6e]'
                                }`}
                              >
                                {active ? 'Frasco elegido' : 'Tocar para elegir'}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Final Step 1 Price Reveal Card — Floating Dark Obsidian Surface (ONLY shown once all 4 fields selected) */}
                {isStep1Complete && currentBottle && currentConcMeta ? (
                  <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#5de3ff] mb-1.5">
                        Precio final configurado
                      </div>
                      <div className="text-4xl font-bold text-white tracking-[-0.03em] tabular-nums leading-none mb-2.5">
                        {formatMXN(liveTotal)}
                      </div>
                      <p className="text-[13px] text-[#9394a1] leading-relaxed">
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
                      className="min-h-[44px] px-5 py-2.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Elegir aroma</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <div className="text-[15px] font-semibold text-[#131316]">
                        Completa las opciones faltantes para ver el precio
                      </div>
                      <p className="text-[13px] text-[#5e5f6e] mt-0.5">
                        {getMissingStep1Message()}.
                      </p>
                    </div>
                    {nextMissingField && (
                      <button
                        type="button"
                        onClick={() => scrollToStep1Section(nextMissingField)}
                        className="min-h-[40px] px-4 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-[13px] font-medium rounded-[6px] shadow-clerk-outline transition-colors shrink-0 cursor-pointer whitespace-nowrap"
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
                {/* Individual Selected Aroma Quick Card — Obsidian Dark Floating Card */}
                {effectiveMode === 'individual' && selectedAroma && (
                  <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#5de3ff] truncate">
                          Aroma elegido · {selectedAroma.brand}
                        </div>
                        <div className="text-2xl font-bold text-white tracking-[-0.02em] leading-snug truncate mt-0.5">
                          {selectedAroma.nombre}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="min-h-[42px] px-5 py-2.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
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
                        <div className="text-xs text-[#9394a1] tabular-nums">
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
                          withFeromonas ? 'bg-[#6c47ff]' : 'bg-[#2f3037]'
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

                {/* Package Visual Slot Tracker — Obsidian Dark Floating Card */}
                {effectiveMode === 'package' && (
                  <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white">
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold text-white">
                          Paquete {packageRule.required}×{packageRule.payFor} ({size} · {currentConcMeta?.label})
                        </h3>
                        <p className="text-[13px] text-[#9394a1] mt-0.5">
                          {totalPackageUnits < packageRule.required
                            ? `Elige ${packageRule.required - totalPackageUnits} ${
                                packageRule.required - totalPackageUnits === 1 ? 'aroma más' : 'aromas más'
                              } tocando "+ Añadir" abajo.`
                            : 'Paquete completo. Ya puedes continuar al resumen.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-semibold text-[#5de3ff] bg-white/[0.06] px-2.5 py-1 rounded-full tabular-nums">
                          {totalPackageUnits} / {packageRule.required}
                        </span>
                        {packageAromas.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPackageListOpen((v) => !v)}
                            aria-label={packageListOpen ? 'Ocultar detalle' : 'Ver detalle'}
                            className="w-8 h-8 rounded-[6px] bg-[#2f3037] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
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
                        className="h-full bg-[#5de3ff] transition-all duration-300 rounded-full"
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
                              ? 'bg-[#2f3037] text-white shadow-clerk-dark-elevated'
                              : 'bg-white/[0.03] border border-dashed border-white/15 text-[#9394a1]'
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
                            className="flex items-center justify-between gap-2 bg-[#2f3037] rounded-[8px] px-3.5 py-2.5 shadow-clerk-dark-elevated"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] text-[#5de3ff] font-medium truncate">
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
                                    ? 'bg-[#6c47ff] text-white'
                                    : 'bg-white/[0.07] text-[#d9d9de] hover:bg-white/15'
                                }`}
                              >
                                +Fero {item.withFeromonas ? '✓' : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePackageQty(item.codigo, -1)}
                                aria-label="Restar unidad"
                                className="w-8 h-8 rounded-[6px] bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center text-sm font-mono tabular-nums text-white">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePackageQty(item.codigo, 1)}
                                disabled={totalPackageUnits >= packageRule.required}
                                aria-label="Sumar unidad"
                                className="w-8 h-8 rounded-[6px] bg-white/[0.07] hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-35 cursor-pointer"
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
                          className="min-h-[42px] px-5 py-2.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-2 cursor-pointer"
                        >
                          <span>Continuar al resumen</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Smart Aroma Discovery Panel */}
                <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-lg font-semibold text-[#131316] tracking-[-0.015em]">
                        {effectiveMode === 'package'
                          ? 'Explora y añade tus aromas'
                          : 'Encuentra tu aroma ideal'}
                      </h2>
                      <p className="text-[13px] text-[#5e5f6e] mt-0.5">
                        Busca por nombre o filtra por familia olfativa y casa de inspiración.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setOnlyAvailable((v) => !v)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-[6px] text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          onlyAvailable
                            ? 'bg-[#131316] border-[#131316] text-white'
                            : 'bg-white border-[#d9d9de] text-[#5e5f6e] hover:border-[#9394a1]'
                        }`}
                      >
                        {onlyAvailable ? 'Solo disponibles ✓' : 'Mostrar agotados'}
                      </button>
                      <button
                        type="button"
                        onClick={onOpenAvailabilityInfo}
                        aria-label="Información de disponibilidad"
                        className="w-9 h-9 rounded-[6px] border border-[#d9d9de] text-[#5e5f6e] hover:text-[#131316] hover:border-[#9394a1] flex items-center justify-center cursor-pointer"
                      >
                        <Info className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Highlighted Prominent Search Bar */}
                  <div className="p-2.5 sm:p-3 rounded-[14px] bg-[#6c47ff]/[0.05] border border-[#6c47ff]/25 mb-4">
                    <label
                      htmlFor="aion-aroma-search"
                      className="block text-xs font-semibold text-[#6c47ff] mb-1.5 px-0.5"
                    >
                      Buscador rápido de fragancias
                    </label>
                    <div className="relative">
                      <Search className="w-5 h-5 text-[#6c47ff] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="aion-aroma-search"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Escribe el perfume, casa (Dior, Creed, YSL...) o nota"
                        className="w-full min-h-[48px] pl-11 pr-10 py-2.5 bg-white border-2 border-[#6c47ff]/45 rounded-[10px] text-base sm:text-[15px] font-medium text-[#131316] placeholder:text-[#747686] placeholder:font-normal shadow-clerk-card focus:outline-none focus:border-[#6c47ff] focus:ring-4 focus:ring-[#6c47ff]/15 transition-all"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] flex items-center justify-center text-[#5e5f6e] hover:text-[#131316] hover:bg-[#f7f7f8] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Full Dropdown Filters: Olfactory Family & House / Inspiration */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                    <div>
                      <label
                        htmlFor="aion-family-select"
                        className="block text-xs font-medium text-[#5e5f6e] mb-1.5"
                      >
                        Familia olfativa ({Math.max(0, familyStats.length - 1)})
                      </label>
                      <div className="relative">
                        <select
                          id="aion-family-select"
                          value={selectedFamily}
                          onChange={(e) => setSelectedFamily(e.target.value)}
                          className="w-full min-h-[44px] appearance-none pl-3.5 pr-9 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[8px] text-base sm:text-sm font-medium text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-all cursor-pointer"
                        >
                          {familyStats.map((fam) => (
                            <option key={fam.name} value={fam.name}>
                              {fam.name === 'Todos'
                                ? `Todas las familias (${fam.count})`
                                : `${fam.name} (${fam.count})`}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#5e5f6e] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="aion-brand-select"
                        className="block text-xs font-medium text-[#5e5f6e] mb-1.5"
                      >
                        Casa / Inspiración ({Math.max(0, brandStats.length - 1)})
                      </label>
                      <div className="relative">
                        <select
                          id="aion-brand-select"
                          value={selectedBrand}
                          onChange={(e) => setSelectedBrand(e.target.value)}
                          className="w-full min-h-[44px] appearance-none pl-3.5 pr-9 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[8px] text-base sm:text-sm font-medium text-[#131316] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-all cursor-pointer"
                        >
                          {brandStats.map((b) => (
                            <option key={b.name} value={b.name}>
                              {b.name === 'Todas'
                                ? `Todas las casas (${b.count})`
                                : `${b.name} (${b.count})`}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#5e5f6e] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                  </div>

                  {/* Active Filter / Toggle Catalog Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[#eeeef0]">
                    <span className="text-xs text-[#5e5f6e]">
                      {shouldShowAromaList ? (
                        <>
                          Mostrando{' '}
                          <strong className="font-mono text-[#131316] tabular-nums">
                            {filteredAromas.length}
                          </strong>{' '}
                          {filteredAromas.length === 1 ? 'aroma' : 'aromas'}
                        </>
                      ) : (
                        <>
                          Catálogo disponible:{' '}
                          <strong className="font-mono text-[#131316] tabular-nums">
                            {filteredAromas.length}
                          </strong>{' '}
                          fragancias
                        </>
                      )}
                    </span>

                    <div className="flex items-center gap-2">
                      {hasActiveAromaFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedFamily('Todos');
                            setSelectedBrand('Todas');
                          }}
                          className="min-h-[34px] px-3 py-1 rounded-[6px] text-xs font-medium text-[#6c47ff] bg-[#6c47ff]/[0.08] hover:bg-[#6c47ff]/[0.14] transition-colors cursor-pointer"
                        >
                          Limpiar filtros
                        </button>
                      )}
                      {!hasActiveAromaFilters && (
                        <button
                          type="button"
                          onClick={() => setShowAllAromas((prev) => !prev)}
                          className={`min-h-[36px] px-3.5 py-1.5 rounded-[6px] text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                            showAllAromas
                              ? 'bg-white border border-[#d9d9de] text-[#131316] hover:bg-[#f7f7f8] shadow-clerk-outline'
                              : 'bg-[#131316] text-white hover:bg-[#212126]'
                          }`}
                        >
                          {showAllAromas ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Ocultar lista</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Ver todos ({filteredAromas.length})</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Aroma Results: Hidden until user searches, filters, or clicks "Ver todos" */}
                  {!shouldShowAromaList ? (
                    <div className="py-9 px-4 text-center border border-dashed border-[#d9d9de] rounded-[12px] bg-[#f7f7f8]/80 space-y-3">
                      <div className="w-10 h-10 rounded-[10px] bg-white border border-[#d9d9de] shadow-clerk-outline text-[#6c47ff] flex items-center justify-center mx-auto">
                        <Search className="w-4 h-4" />
                      </div>
                      <div className="max-w-sm mx-auto">
                        <p className="text-sm font-semibold text-[#131316]">
                          Busca tu fragancia o despliega el catálogo completo
                        </p>
                        <p className="text-xs text-[#5e5f6e] mt-1 leading-relaxed">
                          Usa el buscador superior, elige una familia olfativa o casa de inspiración, o toca el botón para explorar todos los aromas.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAllAromas(true)}
                        className="min-h-[42px] px-5 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-sm font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Ver todos los aromas ({filteredAromas.length})</span>
                      </button>
                    </div>
                  ) : filteredAromas.length === 0 ? (
                    <div className="py-10 px-4 text-center border border-dashed border-[#d9d9de] rounded-[12px] bg-[#f7f7f8]">
                      <p className="text-sm text-[#131316] font-semibold mb-1">
                        No encontramos aromas con esos filtros
                      </p>
                      <p className="text-[13px] text-[#5e5f6e] mb-4">
                        Prueba limpiando la búsqueda o cambiando la familia olfativa o casa.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedFamily('Todos');
                          setSelectedBrand('Todas');
                          setOnlyAvailable(false);
                          setShowAllAromas(true);
                        }}
                        className="min-h-[40px] px-5 py-2 text-[13px] font-medium bg-[#6c47ff] text-white rounded-[6px] shadow-clerk-violet hover:bg-[#5b38eb] transition-colors cursor-pointer"
                      >
                        Ver todo el catálogo
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:max-h-[580px] lg:overflow-y-auto lg:pr-1">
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
                            className={`rounded-[12px] border p-3 sm:p-4 flex flex-col justify-between transition-all ${
                              !aroma.available
                                ? 'bg-[#f7f7f8] border-[#eeeef0] opacity-60'
                                : isIndividualSelected || pkgEntry
                                ? 'bg-[#6c47ff]/[0.04] border-[#6c47ff]'
                                : 'bg-white border-[#d9d9de] hover:border-[#9394a1]'
                            } ${aroma.available && effectiveMode === 'individual' ? 'cursor-pointer active:scale-[0.99]' : ''}`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#5e5f6e] mb-1">
                                <span
                                  className={`w-2 h-2 rounded-full ${getFamilySwatchColor(aroma.familia)} shrink-0`}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{aroma.familia || 'Perfumería'}</span>
                              </div>
                              <h4 className="text-[13px] sm:text-[15px] font-semibold text-[#131316] leading-snug line-clamp-2">
                                {aroma.nombre}
                              </h4>
                              <div className="text-[11px] sm:text-xs font-medium text-[#6c47ff] truncate mt-0.5">
                                {aroma.brand}
                              </div>
                              {aroma.caracter_energetico && (
                                <p className="text-[11px] sm:text-[13px] text-[#5e5f6e] line-clamp-2 leading-snug mt-1">
                                  {aroma.caracter_energetico}
                                </p>
                              )}
                            </div>

                            <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-[#eeeef0] flex items-center justify-between gap-1.5">
                              {!aroma.available ? (
                                <span className="text-[11px] sm:text-xs text-[#747686] font-medium">
                                  Agotado
                                </span>
                              ) : effectiveMode === 'individual' ? (
                                isIndividualSelected ? (
                                  <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full">
                                    <span className="text-[11px] sm:text-xs font-semibold text-[#6c47ff] inline-flex items-center gap-1">
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                      <span>Elegido</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        goToStep(3);
                                      }}
                                      className="w-full sm:w-auto sm:ml-auto min-h-[34px] px-2.5 sm:px-3.5 py-1.5 rounded-[6px] bg-[#6c47ff] text-white text-xs font-medium hover:bg-[#5b38eb] shadow-clerk-violet inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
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
                                    className="w-full min-h-[36px] py-1.5 px-2.5 sm:px-4 rounded-[6px] text-xs sm:text-[13px] font-medium bg-[#f7f7f8] border border-[#d9d9de] text-[#131316] hover:bg-[#131316] hover:text-white hover:border-[#131316] transition-colors cursor-pointer"
                                  >
                                    <span className="sm:hidden">Elegir</span>
                                    <span className="hidden sm:inline">Elegir este aroma</span>
                                  </button>
                                )
                              ) : pkgEntry ? (
                                <div className="flex items-center justify-between w-full gap-1">
                                  <span className="text-[11px] sm:text-xs font-semibold text-[#6c47ff] tabular-nums">
                                    ×{pkgEntry.quantity}
                                  </span>
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handlePackageQty(aroma.codigo, -1)}
                                      aria-label={`Quitar uno de ${aroma.nombre}`}
                                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] border border-[#d9d9de] bg-white flex items-center justify-center text-[#131316] hover:border-[#9394a1] cursor-pointer"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={totalPackageUnits >= packageRule.required}
                                      onClick={() => handlePackageQty(aroma.codigo, 1)}
                                      aria-label={`Añadir uno más de ${aroma.nombre}`}
                                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] bg-[#6c47ff] text-white flex items-center justify-center hover:bg-[#5b38eb] disabled:opacity-35 cursor-pointer"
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
                                  className="w-full min-h-[36px] py-1.5 px-3 rounded-[6px] text-xs font-medium bg-[#6c47ff] text-white hover:bg-[#5b38eb] shadow-clerk-violet disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  + Añadir
                                </button>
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
                <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-5 sm:p-6">
                  <h2 className="text-lg font-semibold text-[#131316] tracking-[-0.015em] mb-4">
                    Revisión de tu selección
                  </h2>

                  <div className="divide-y divide-[#eeeef0] text-sm">
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="text-xs text-[#5e5f6e] block">Frasco y concentración</span>
                        <span className="font-semibold text-[#131316]">
                          {currentBottle?.name} ({size}) · {currentConcMeta?.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="text-xs font-medium text-[#6c47ff] hover:underline py-1.5 px-2 shrink-0 cursor-pointer"
                      >
                        Cambiar
                      </button>
                    </div>

                    {effectiveMode === 'individual' && selectedAroma ? (
                      <>
                        <div className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <span className="text-xs text-[#5e5f6e] block">Aroma elegido</span>
                            <span className="font-semibold text-[#131316] block truncate">
                              {selectedAroma.nombre}
                            </span>
                            {selectedAroma.brand && (
                              <span className="text-xs text-[#5e5f6e] block truncate">
                                {selectedAroma.brand}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(2)}
                            className="text-xs font-medium text-[#6c47ff] hover:underline py-1.5 px-2 shrink-0 cursor-pointer"
                          >
                            Cambiar
                          </button>
                        </div>

                        <div className="py-4 flex items-center justify-between gap-4">
                          <div>
                            <span className="text-sm font-medium text-[#131316] block">
                              Agregar Feromonas (+{Math.round(config.feromonasRate * 100)}%)
                            </span>
                            <span className="text-xs text-[#5e5f6e] tabular-nums">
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
                              withFeromonas ? 'bg-[#6c47ff]' : 'bg-[#d9d9de]'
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
                          <span className="text-[#5e5f6e]">Cantidad de unidades</span>
                          <div className="inline-flex items-center border border-[#d9d9de] rounded-[6px] overflow-hidden bg-white">
                            <button
                              type="button"
                              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                              aria-label="Reducir cantidad"
                              className="w-10 h-10 flex items-center justify-center text-[#131316] hover:bg-[#f7f7f8] cursor-pointer"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="w-10 text-center font-mono text-sm text-[#131316] tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => setQuantity((q) => q + 1)}
                              aria-label="Aumentar cantidad"
                              className="w-10 h-10 flex items-center justify-center text-[#131316] hover:bg-[#f7f7f8] cursor-pointer"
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
                            <span className="text-xs text-[#5e5f6e] block">Paquete seleccionado</span>
                            <span className="font-semibold text-[#131316]">
                              Llevas {packageRule.required} · Pagas {packageRule.payFor}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => goToStep(2)}
                            className="text-xs font-medium text-[#6c47ff] hover:underline py-1.5 px-2 shrink-0 cursor-pointer"
                          >
                            Editar aromas
                          </button>
                        </div>
                        <ul className="space-y-2">
                          {packageAromas.map((a) => (
                            <li
                              key={a.codigo}
                              className="flex items-center justify-between gap-2 text-xs text-[#131316] bg-[#f7f7f8] border border-[#eeeef0] px-3.5 py-2.5 rounded-[8px]"
                            >
                              <span className="min-w-0 truncate">
                                <span className="font-medium text-[#131316]">{a.nombre}</span>
                                {a.brand && (
                                  <span className="text-[#5e5f6e] ml-1.5">· {a.brand}</span>
                                )}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleTogglePackageFeromonas(a.codigo)}
                                  className={`min-h-[30px] px-2.5 rounded-[6px] text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                                    a.withFeromonas
                                      ? 'bg-[#6c47ff] text-white border-[#6c47ff]'
                                      : 'bg-white text-[#5e5f6e] border-[#d9d9de]'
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

                  <div className="mt-5 pt-4 border-t border-[#eeeef0] space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm font-medium text-[#5e5f6e]">
                        Total de este artículo
                      </span>
                      <span className="text-3xl font-bold text-[#131316] tracking-[-0.025em] tabular-nums">
                        {formatMXN(liveTotal)}
                      </span>
                    </div>

                    {/* Free-Shipping Progress Indicator */}
                    {config.freeShippingThreshold > 0 && (
                      <div className="bg-[#f7f7f8] border border-[#eeeef0] rounded-[10px] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#131316]">
                            <Truck
                              className={`w-3.5 h-3.5 ${
                                projectedFreeShipping ? 'text-[#15803d]' : 'text-[#6c47ff]'
                              }`}
                            />
                            {projectedFreeShipping ? (
                              <span className="text-[#15803d] font-semibold">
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
                          <span className="font-mono text-[11px] text-[#747686] tabular-nums shrink-0">
                            {Math.round(freeShippingProgressPct)}%
                          </span>
                        </div>
                        <div className="h-1.5 bg-[#d9d9de] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 rounded-full ${
                              projectedFreeShipping ? 'bg-[#15803d]' : 'bg-[#6c47ff]'
                            }`}
                            style={{ width: `${freeShippingProgressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Coupon Box */}
                <div className="bg-white rounded-[16px] border border-[#d9d9de]/80 shadow-clerk-card p-5 sm:p-6">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#131316] mb-3">
                    <Tag className="w-4 h-4 text-[#6c47ff]" />
                    <span>Código promocional (opcional)</span>
                  </div>

                  {appliedCoupon ? (
                    <div className="flex items-center justify-between gap-3 bg-[#212126] shadow-clerk-dark rounded-[8px] px-4 py-3 text-[13px] text-white">
                      <span>
                        Cupón <strong className="font-mono text-[#5de3ff]">{appliedCoupon.code}</strong> activo — {appliedCoupon.description}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveCoupon();
                          setCouponFeedback(null);
                        }}
                        className="text-xs font-medium text-[#9394a1] hover:text-white underline py-1 cursor-pointer shrink-0"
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
                          className="flex-1 min-h-[42px] px-3.5 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] text-base sm:text-sm font-mono uppercase text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white"
                        />
                        <button
                          type="button"
                          disabled={applyingCoupon}
                          onClick={() => void handleApplyCouponClick()}
                          className="min-h-[42px] px-5 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] disabled:opacity-60 text-[#131316] text-[13px] font-medium rounded-[6px] shadow-clerk-outline transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {applyingCoupon ? 'Validando...' : 'Aplicar'}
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

          {/* Right Sticky Live Summary Panel (Desktop) — Clerk Obsidian Dark Surface */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24">
            <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-6 text-white">
              <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
                <div className="w-16 h-16 rounded-[10px] overflow-hidden bg-[#2f3037] shadow-clerk-dark-elevated shrink-0 flex items-center justify-center">
                  {currentBottle ? (
                    <SafeImage
                      src={currentBottle.image}
                      alt={currentBottle.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Sparkles className="w-5 h-5 text-[#5de3ff]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#5de3ff]">
                    {effectiveMode === 'package'
                      ? size
                        ? `Paquete ${packageRule.required}×${packageRule.payFor}`
                        : 'Paquete con ahorro'
                      : effectiveMode === 'individual'
                      ? 'Perfume individual'
                      : 'Configura tu perfume'}
                  </div>
                  <div className="text-[16px] font-semibold text-white truncate mt-0.5">
                    {currentBottle?.name || 'Frasco por elegir'}
                  </div>
                  <div className="text-xs text-[#9394a1] truncate">
                    {size || 'Tamaño pendiente'} · {currentConcMeta?.label || 'Concentración pendiente'}
                  </div>
                </div>
              </div>

              {!isStep1Complete ? (
                <div className="py-4 space-y-2.5 text-[13px] border-b border-white/10">
                  {step1Checklist.map((row) => {
                    const isNext = nextMissingField === row.key;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => scrollToStep1Section(row.key)}
                        className="w-full flex items-center justify-between gap-2 text-left hover:opacity-90 cursor-pointer"
                      >
                        <span className="text-[#9394a1] inline-flex items-center gap-1.5">
                          {row.done ? (
                            <Check className="w-3.5 h-3.5 text-[#5de3ff]" />
                          ) : (
                            <CircleDashed
                              className={`w-3.5 h-3.5 ${
                                isNext ? 'text-[#5de3ff]' : 'text-[#747686]'
                              }`}
                            />
                          )}
                          <span>{row.label}</span>
                        </span>
                        <span
                          className={
                            row.value
                              ? 'text-white font-medium truncate max-w-[160px]'
                              : isNext
                              ? 'text-[#5de3ff] font-medium underline underline-offset-2'
                              : 'text-[#747686]'
                          }
                        >
                          {row.value || (isNext ? 'Elegir ahora' : 'Falta elegir')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-4 space-y-2.5 text-[13px] border-b border-white/10">
                  <div className="flex justify-between">
                    <span className="text-[#9394a1]">Precio base unitario</span>
                    <span className="font-mono text-white tabular-nums">
                      {formatMXN(baseUnitPrice)}
                    </span>
                  </div>
                  {effectiveMode === 'individual' ? (
                    <>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#9394a1]">Aroma</span>
                        <span className="text-white font-medium truncate max-w-[170px]">
                          {selectedAroma ? selectedAroma.nombre : 'Por elegir'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9394a1]">Feromonas</span>
                        <span className="text-white">
                          {withFeromonas ? `+${formatMXN(feromonasExtra)}` : 'No'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9394a1]">Cantidad</span>
                        <span className="font-mono text-white tabular-nums">×{quantity}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[#9394a1]">Aromas elegidos</span>
                        <span className="font-mono text-white tabular-nums">
                          {totalPackageUnits} / {packageRule.required}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#9394a1]">Ahorro del paquete</span>
                        <span className="font-mono text-[#5de3ff] font-medium tabular-nums">
                          -{formatMXN(packageSaving)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="py-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-medium text-[#9394a1]">
                    {isStep1Complete ? 'Precio final' : 'Progreso'}
                  </span>
                  {isStep1Complete ? (
                    <span className="text-3xl font-bold text-white tracking-[-0.025em] tabular-nums">
                      {formatMXN(liveTotal)}
                    </span>
                  ) : (
                    <span className="text-sm font-mono font-medium text-[#5de3ff] tabular-nums">
                      {step1SelectedCount} de 4 opciones
                    </span>
                  )}
                </div>

                {isStep1Complete && config.freeShippingThreshold > 0 && (
                  <div className="bg-white/[0.05] border border-white/10 rounded-[10px] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[#d9d9de]">
                        <Truck
                          className={`w-3.5 h-3.5 shrink-0 ${
                            projectedFreeShipping ? 'text-[#34d399]' : 'text-[#5de3ff]'
                          }`}
                        />
                        {projectedFreeShipping ? (
                          <span className="text-[#34d399] font-semibold">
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
                          projectedFreeShipping ? 'bg-[#34d399]' : 'bg-[#6c47ff]'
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
                    className="min-h-[44px] px-3.5 py-2.5 bg-[#2f3037] hover:bg-white/15 rounded-[6px] text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGoNext}
                  className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-[6px] text-sm font-medium transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                    (step === 1 && !isStep1Complete) || (step === 2 && !canProceedToStep3)
                      ? 'bg-[#2f3037] text-[#d9d9de] hover:bg-white/15'
                      : 'bg-[#6c47ff] text-white hover:bg-[#5b38eb] shadow-clerk-violet'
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
      </div>

      {/* Compact Mobile Sticky Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#d9d9de] px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2.5">
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2 | 3)}
              aria-label="Paso anterior"
              className="w-10 h-10 rounded-[6px] border border-[#d9d9de] bg-white flex items-center justify-center text-[#131316] shadow-clerk-outline active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs text-[#5e5f6e] truncate">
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
              <div className="text-sm font-semibold text-[#131316] leading-tight truncate">
                {nextMissingField === 'size' && 'Falta elegir tamaño'}
                {nextMissingField === 'mode' && 'Falta elegir modalidad'}
                {nextMissingField === 'conc' && 'Falta elegir concentración'}
                {nextMissingField === 'bottle' && 'Falta elegir frasco'}
              </div>
            ) : (
              <div className="text-xl font-bold text-[#131316] leading-tight tabular-nums">
                {formatMXN(liveTotal)}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleGoNext}
            className={`min-h-[42px] px-4 sm:px-5 py-2 rounded-[6px] text-[13px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
              (step === 1 && !isStep1Complete) || (step === 2 && !canProceedToStep3)
                ? 'bg-white border border-[#d9d9de] text-[#131316] shadow-clerk-outline'
                : 'bg-[#6c47ff] text-white shadow-clerk-violet hover:bg-[#5b38eb]'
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
