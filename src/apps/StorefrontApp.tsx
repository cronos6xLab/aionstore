import { useEffect, useMemo, useState } from 'react';
import { Headphones, Package, ShoppingBag, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { BodyCareSection } from '../components/storefront/BodyCareSection';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { CheckoutModal, type VerifiedStripeSession } from '../components/storefront/CheckoutModal';
import { CustomerOrdersModal } from '../components/storefront/CustomerOrdersModal';
import { PaymentResultModal } from '../components/storefront/PaymentResultModal';
import { PerfumeConfigurator } from '../components/storefront/PerfumeConfigurator';
import { PrivacyPolicyModal } from '../components/storefront/PrivacyPolicyModal';
import { ReviewsSection } from '../components/storefront/ReviewsSection';
import { StorefrontHome } from '../components/storefront/StorefrontHome';
import {
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults';
import { getCommunitySeedReviews } from '../data/reviews';
import {
  trackStorefrontTabView,
  trackSurfaceVisit,
} from '../lib/clientTelemetry';
import { buildWhatsAppSupportUrl, getTotalCartUnits } from '../lib/pricing';
import {
  getSavedCustomerAccessCode,
  isValidCustomerAccessCodeFormat,
  loadStorefrontMedia,
  lookupPromoCode,
  normalizeCustomerAccessCode,
  saveCustomerAccessCodeToDevice,
  saveVerifiedPaymentSessionToBrowser,
  subscribeAromas,
} from '../lib/storeService';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  CartItem,
  PromoCode,
  Review,
  StoreConfig,
} from '../types';

const CART_STORAGE_KEY = 'aion_perfumes_cart_v2';

type StorefrontTab = 'inicio' | 'perfumes' | 'cuerpo' | 'resenas';

export default function StorefrontApp() {
  const [tab, setTab] = useState<StorefrontTab>('inicio');
  const [showAnnouncement, setShowAnnouncement] = useState(true);

  const [config, setConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);
  const [catalogSeeded, setCatalogSeeded] = useState<boolean>(true);
  const [aromasAvailableCount, setAromasAvailableCount] = useState<number | null>(null);
  const [orderAromas, setOrderAromas] = useState<Aroma[]>([]);
  const [orderAromasLoaded, setOrderAromasLoaded] = useState(false);
  const [bottles, setBottles] = useState<BottleModel[]>(DEFAULT_BOTTLES);
  const [bodyCare, setBodyCare] = useState<BodyCareProduct[]>(DEFAULT_BODY_CARE);
  const [mediaReady, setMediaReady] = useState({
    config: false,
    bottles: false,
    bodyCare: false,
  });
  const [approvedReviews, setApprovedReviews] = useState<Review[]>([]);
  const communitySeedReviews = useMemo(() => getCommunitySeedReviews(), []);
  const allApprovedReviews = useMemo(() => {
    const byId = new Map<string, Review>();
    for (const r of communitySeedReviews) byId.set(r.id, r);
    for (const r of approvedReviews) byId.set(r.id, r);
    const toMs = (createdAt: Review['createdAt']) => {
      if (!createdAt) return 0;
      if (createdAt instanceof Date) return createdAt.getTime();
      if (typeof createdAt === 'object' && 'seconds' in createdAt) {
        return createdAt.seconds * 1000;
      }
      return 0;
    };
    return Array.from(byId.values()).sort(
      (a, b) => toMs(b.createdAt) - toMs(a.createdAt)
    );
  }, [approvedReviews, communitySeedReviews]);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [appliedCoupon, setAppliedCoupon] = useState<PromoCode | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentResultMode, setPaymentResultMode] = useState<'success' | 'cancelled' | null>(null);
  const [verifiedSession, setVerifiedSession] = useState<VerifiedStripeSession | null>(null);
  const [cancelledFolio, setCancelledFolio] = useState<string>('');
  const [infoModal, setInfoModal] = useState<'legal' | 'availability' | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [customerAccessCode, setCustomerAccessCode] = useState<string>(() =>
    getSavedCustomerAccessCode()
  );
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    trackSurfaceVisit('storefront');
  }, []);

  useEffect(() => {
    trackStorefrontTabView(tab);
  }, [tab]);

  useEffect(() => {
    const unsubMedia = loadStorefrontMedia((bundle) => {
      if (bundle.configExists) {
        setConfig(bundle.config);
        setCatalogSeeded(true);
      }
      if (bundle.bottlesFromDb) {
        setBottles(bundle.bottles);
      }
      if (bundle.bodyCareFromDb) {
        setBodyCare(bundle.bodyCare);
      }
      if (Array.isArray(bundle.reviews)) {
        setApprovedReviews(bundle.reviews);
      }
      if (typeof bundle.aromasAvailableCount === 'number' && bundle.aromasAvailableCount > 0) {
        setAromasAvailableCount(bundle.aromasAvailableCount);
      }
      setMediaReady((prev) => ({
        ...prev,
        config: prev.config || bundle.configExists,
        bottles: prev.bottles || bundle.bottlesFromDb,
        bodyCare: prev.bodyCare || bundle.bodyCareFromDb,
      }));
    });
    // Safety fallback only if the visitor is completely offline for 14s
    const fallbackTimer = window.setTimeout(() => {
      setMediaReady({ config: true, bottles: true, bodyCare: true });
    }, 14000);
    return () => {
      window.clearTimeout(fallbackTimer);
      unsubMedia();
    };
  }, []);

  // Lazy-load aroma list ONLY if the customer actually opens "Mis pedidos" for reorder matching
  useEffect(() => {
    if (!myOrdersOpen || orderAromasLoaded) return;
    const unsub = subscribeAromas((list, fromDb) => {
      if (fromDb || list.length > 0) {
        setOrderAromas(list);
      }
      if (fromDb) {
        setOrderAromasLoaded(true);
      }
    });
    return () => unsub();
  }, [myOrdersOpen, orderAromasLoaded]);

  // Support direct link ?codigo=CLI-XXXX-XXXX to load customer order history on another device
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('codigo');
    if (!codeParam) return;
    const normalized = normalizeCustomerAccessCode(codeParam);
    if (isValidCustomerAccessCodeFormat(normalized)) {
      saveCustomerAccessCodeToDevice(normalized);
      setCustomerAccessCode(normalized);
      setMyOrdersOpen(true);
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('codigo');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }, []);

  // Verify return from Stripe Checkout (?checkout=success&session_id=... or ?checkout=cancelled)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');
    const folioParam = params.get('folio') || '';

    if (!checkoutState) return;

    const cleanUrl = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete('checkout');
      url.searchParams.delete('session_id');
      url.searchParams.delete('folio');
      window.history.replaceState({}, '', url.pathname + url.hash);
    };

    if (checkoutState === 'cancelled') {
      setCancelledFolio(folioParam);
      setPaymentResultMode('cancelled');
      cleanUrl();
      return;
    }

    if (checkoutState === 'success' && sessionId) {
      let cancelled = false;
      (async () => {
        try {
          const resp = await fetch(
            `/api/stripe/verify-session?session_id=${encodeURIComponent(sessionId)}`
          );
          const data = await resp.json();
          if (cancelled) return;
          if (resp.ok && data?.sessionId) {
            setVerifiedSession(data as VerifiedStripeSession);
            setPaymentResultMode('success');
            if (data.folio && data.paymentStatus) {
              saveVerifiedPaymentSessionToBrowser(data.folio, data.paymentStatus);
            }
            if (data.paymentStatus === 'pagado' || data.paymentStatus === 'oxxo_pendiente') {
              setCartItems([]);
              setAppliedCoupon(null);
            }
          }
        } catch {
          try {
            const raw = sessionStorage.getItem('aion_pending_checkout');
            if (raw && !cancelled) {
              const saved = JSON.parse(raw) as {
                sessionId: string;
                folio: string;
                customerName: string;
                shippingAddress: string;
                total: number;
              };
              setVerifiedSession({
                sessionId: saved.sessionId,
                folio: saved.folio,
                paymentStatus: 'pendiente_pago',
                amountTotal: saved.total,
                currency: 'MXN',
                customerName: saved.customerName,
                shippingAddress: saved.shippingAddress,
              });
              setPaymentResultMode('success');
            }
          } catch {
            // Ignore
          }
        } finally {
          if (!cancelled) cleanUrl();
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Ignore storage quota issues
    }
  }, [cartItems]);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout((window as unknown as { __aionToast?: number }).__aionToast);
    (window as unknown as { __aionToast?: number }).__aionToast = window.setTimeout(
      () => setToast(null),
      2800
    );
  };

  const handleSelectTab = (nextTab: StorefrontTab) => {
    setTab(nextTab);
    setCartOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenBodyCare = () => {
    handleSelectTab('cuerpo');
  };

  const handleApplyCoupon = async (
    rawCode: string
  ): Promise<{ ok: boolean; message: string }> => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return { ok: false, message: 'Ingresa un código promocional.' };
    const found = await lookupPromoCode(code, catalogSeeded);
    if (!found || !found.active) {
      return { ok: false, message: `El código "${code}" no es válido o no está activo.` };
    }
    setAppliedCoupon(found);
    notify(`Código ${found.code} aplicado`);
    return { ok: true, message: `Código ${found.code} aplicado — ${found.description}` };
  };

  const handleAddToCart = (item: CartItem) => {
    setCartItems((prev) => {
      if (item.type === 'bodycare') {
        const existingIdx = prev.findIndex(
          (i) =>
            i.type === 'bodycare' &&
            i.productId === item.productId &&
            i.aromaCodigo === item.aromaCodigo
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          const curr = next[existingIdx];
          if (curr.type === 'bodycare') {
            const newQty = curr.quantity + item.quantity;
            next[existingIdx] = {
              ...curr,
              quantity: newQty,
              total: curr.unitPrice * newQty,
            };
          }
          return next;
        }
      }
      return [...prev, item];
    });
    notify('Añadido al carrito');
    setCartOpen(true);
  };

  const handleReorderItems = (newItems: CartItem[]) => {
    if (newItems.length === 0) return;
    setCartItems((prev) => [...prev, ...newItems]);
    setMyOrdersOpen(false);
    setCartOpen(true);
  };

  const handleRemoveCartItem = (id: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== id));
    notify('Producto eliminado del carrito');
  };

  const handleUpdateCartQuantity = (id: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.id !== id || item.type === 'promo') return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: nextQty,
            total: item.unitPrice * nextQty,
          };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const handleClearCart = () => {
    setCartItems([]);
    setAppliedCoupon(null);
    setCartOpen(false);
    notify('Carrito vaciado');
  };

  const handlePaymentVerified = (session: VerifiedStripeSession) => {
    if (session.folio && session.paymentStatus) {
      saveVerifiedPaymentSessionToBrowser(session.folio, session.paymentStatus);
    }
    setVerifiedSession(session);
    setPaymentResultMode('success');
    setCartItems([]);
    setAppliedCoupon(null);
    notify(`Pago confirmado · Folio ${session.folio}`);
  };

  const totalCartUnits = getTotalCartUnits(cartItems);
  const whatsappSupportUrl = buildWhatsAppSupportUrl(config.whatsappNumber);

  return (
    <div className="min-h-screen bg-white text-[#161412] flex flex-col">
      {/* Slim Obsidian Announcement Ribbon */}
      {showAnnouncement && config.announcements.length > 0 && (
        <div className="bg-[#161412] text-white h-8 flex items-center relative overflow-hidden">
          <div className="flex-1 overflow-hidden pr-9">
            <div className="animate-marquee text-xs font-medium tracking-[0.02em]">
              {[...config.announcements, ...config.announcements].map((text, idx) => (
                <span
                  key={idx}
                  className="whitespace-nowrap px-8 sm:px-10 inline-flex items-center gap-5 sm:gap-6"
                >
                  <span>{text}</span>
                  <span className="text-[#D4B47A]" aria-hidden="true">
                    ✦
                  </span>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAnnouncement(false)}
            aria-label="Cerrar aviso"
            className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#A9A094] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean 3-Zone Boutique Sticky Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E5E5]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-[68px] flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Logo */}
          <button
            type="button"
            onClick={() => handleSelectTab('inicio')}
            aria-label="Aion Parfum Inicio"
            className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] py-1"
          >
            <BrandLogo variant="light" className="h-8 sm:h-10" />
          </button>

          {/* Zone 2: Focused 5-Link Boutique Nav */}
          <nav className="hidden md:flex items-center gap-1.5 text-sm font-medium text-[#555555]">
            <button
              type="button"
              onClick={() => handleSelectTab('inicio')}
              className={`px-3.5 py-1.5 rounded-[8px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'inicio'
                  ? 'bg-[#F5F5F5] text-[#161412] font-semibold'
                  : 'hover:bg-[#F7F7F7] hover:text-[#161412]'
              }`}
            >
              Inicio
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('perfumes')}
              className={`px-3.5 py-1.5 rounded-[8px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'perfumes'
                  ? 'bg-[#F5F5F5] text-[#161412] font-semibold'
                  : 'hover:bg-[#F7F7F7] hover:text-[#161412]'
              }`}
            >
              Perfumes
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('cuerpo')}
              className={`px-3.5 py-1.5 rounded-[8px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'cuerpo'
                  ? 'bg-[#F5F5F5] text-[#161412] font-semibold'
                  : 'hover:bg-[#F7F7F7] hover:text-[#161412]'
              }`}
            >
              Cuidado Corporal
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('resenas')}
              className={`px-3.5 py-1.5 rounded-[8px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'resenas'
                  ? 'bg-[#F5F5F5] text-[#161412] font-semibold'
                  : 'hover:bg-[#F7F7F7] hover:text-[#161412]'
              }`}
            >
              Reseñas
            </button>
            <button
              type="button"
              onClick={() => setMyOrdersOpen(true)}
              className="px-3.5 py-1.5 rounded-[8px] whitespace-nowrap shrink-0 hover:bg-[#F7F7F7] hover:text-[#161412] transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Package className="w-3.5 h-3.5 text-[#8C6A3B]" />
              <span>Mis pedidos</span>
            </button>
          </nav>

          {/* Zone 3: Single Obsidian Cart CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Abrir carrito (${totalCartUnits} ${totalCartUnits === 1 ? 'unidad' : 'unidades'})`}
              className="min-h-[38px] px-3.5 py-2 bg-[#161412] hover:bg-[#2B2621] text-white text-sm font-medium rounded-[8px] shadow-boutique-card active:scale-[0.98] transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-[#D4B47A] shrink-0" />
              <span>Carrito</span>
              <span className="text-xs font-semibold tabular-nums bg-white/15 text-white px-1.5 py-0.5 rounded-[5px]">
                {totalCartUnits}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Compact Mobile Category Switcher */}
      <div className="md:hidden bg-white px-3 py-2 border-b border-[#E5E5E5]">
        <div className="grid grid-cols-5 gap-1 p-1 bg-[#F7F7F7] rounded-[10px] border border-[#E5E5E5]">
          <button
            type="button"
            onClick={() => handleSelectTab('inicio')}
            className={`min-h-[34px] px-1 py-1 rounded-[7px] text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'inicio'
                ? 'bg-[#161412] text-white'
                : 'text-[#555555] hover:bg-white'
            }`}
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('perfumes')}
            className={`min-h-[34px] px-1 py-1 rounded-[7px] text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'perfumes'
                ? 'bg-[#161412] text-white'
                : 'text-[#555555] hover:bg-white'
            }`}
          >
            Perfumes
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('cuerpo')}
            className={`min-h-[34px] px-1 py-1 rounded-[7px] text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'cuerpo'
                ? 'bg-[#161412] text-white'
                : 'text-[#555555] hover:bg-white'
            }`}
          >
            Corporal
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('resenas')}
            className={`min-h-[34px] px-1 py-1 rounded-[7px] text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'resenas'
                ? 'bg-[#161412] text-white'
                : 'text-[#555555] hover:bg-white'
            }`}
          >
            Reseñas
          </button>
          <button
            type="button"
            onClick={() => setMyOrdersOpen(true)}
            className="min-h-[34px] px-1 py-1 rounded-[7px] text-[11px] font-medium text-[#161412] hover:bg-white inline-flex items-center justify-center gap-0.5 whitespace-nowrap cursor-pointer"
          >
            <Package className="w-3 h-3 text-[#8C6A3B] shrink-0" />
            <span>Pedidos</span>
          </button>
        </div>
      </div>

      <main className="flex-1">
        {tab === 'inicio' && (
          <StorefrontHome
            config={config}
            configLoaded={mediaReady.config}
            aromasAvailableCount={aromasAvailableCount}
            approvedReviews={allApprovedReviews}
            onStartConfigure={() => handleSelectTab('perfumes')}
            onOpenBodyCare={() => handleSelectTab('cuerpo')}
            onOpenReviews={() => handleSelectTab('resenas')}
          />
        )}

        {tab === 'perfumes' && (
          <PerfumeConfigurator
            config={config}
            bottles={bottles}
            bottlesLoaded={mediaReady.bottles}
            cartItems={cartItems}
            appliedCoupon={appliedCoupon}
            onApplyCoupon={handleApplyCoupon}
            onRemoveCoupon={() => {
              setAppliedCoupon(null);
              notify('Código eliminado');
            }}
            onAddToCart={handleAddToCart}
            onOpenAvailabilityInfo={() => setInfoModal('availability')}
            onNotify={notify}
          />
        )}

        {tab === 'cuerpo' && (
          <BodyCareSection
            products={bodyCare}
            productsLoaded={mediaReady.bodyCare}
            onAddToCart={handleAddToCart}
            onNotify={notify}
          />
        )}

        {tab === 'resenas' && (
          <ReviewsSection
            reviews={allApprovedReviews}
            onNotify={notify}
          />
        )}
      </main>

      {/* Quiet Pure White Footer */}
      <footer
        className={`border-t border-[#E5E5E5] bg-white py-10 px-4 sm:px-6 lg:px-8 mt-auto ${
          tab === 'perfumes' ? 'mb-16 lg:mb-0' : ''
        }`}
      >
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-5 text-sm text-[#555555]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3.5 gap-y-2">
            <BrandLogo variant="light" className="h-8" />
            <span className="text-[#E5E5E5]" aria-hidden="true">|</span>
            <span className="text-xs text-[#737373] tracking-[0.02em]">
              Alta Concentración · Perfumería Boutique
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => setMyOrdersOpen(true)}
              className="inline-flex items-center gap-1.5 text-[#161412] font-medium hover:text-[#8C6A3B] transition-colors cursor-pointer"
            >
              <Package className="w-4 h-4 text-[#8C6A3B]" />
              <span>Mis pedidos</span>
            </button>
            <a
              href={whatsappSupportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#161412] font-medium hover:text-[#8C6A3B] transition-colors"
            >
              <Headphones className="w-4 h-4 text-[#8C6A3B]" />
              <span>Soporte WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="hover:text-[#161412] transition-colors cursor-pointer"
            >
              Aviso de Privacidad
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('legal')}
              className="hover:text-[#161412] transition-colors cursor-pointer"
            >
              Aviso Legal
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('availability')}
              className="hover:text-[#161412] transition-colors cursor-pointer"
            >
              Disponibilidad
            </button>
          </div>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        config={config}
        appliedCoupon={appliedCoupon}
        onApplyCoupon={handleApplyCoupon}
        onRemoveCoupon={() => {
          setAppliedCoupon(null);
          notify('Código eliminado');
        }}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onOpenBodyCare={handleOpenBodyCare}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        items={cartItems}
        config={config}
        appliedCoupon={appliedCoupon}
        customerAccessCode={customerAccessCode}
        onCustomerAccessCodeChange={setCustomerAccessCode}
        onPaymentVerified={handlePaymentVerified}
        onOpenPrivacy={() => setPrivacyOpen(true)}
        onNotify={notify}
      />

      <PaymentResultModal
        mode={paymentResultMode}
        session={verifiedSession}
        cancelledFolio={cancelledFolio}
        customerAccessCode={customerAccessCode}
        config={config}
        onClose={() => {
          setPaymentResultMode(null);
          setVerifiedSession(null);
          setCancelledFolio('');
        }}
        onRetryCheckout={() => {
          setPaymentResultMode(null);
          setCheckoutOpen(true);
        }}
        onOpenMyOrders={() => setMyOrdersOpen(true)}
        onNotify={notify}
      />

      <CustomerOrdersModal
        open={myOrdersOpen}
        onClose={() => setMyOrdersOpen(false)}
        accessCode={customerAccessCode}
        onAccessCodeChange={setCustomerAccessCode}
        config={config}
        aromas={orderAromas}
        bottles={bottles}
        bodyCare={bodyCare}
        onReorderItems={handleReorderItems}
        onNotify={notify}
      />

      <PrivacyPolicyModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        whatsappNumber={config.whatsappNumber}
      />

      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-[#161412]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white max-w-md w-full rounded-[16px] border border-[#E5E5E5] shadow-boutique-modal p-6"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-2xl font-semibold text-[#161412]">
                {infoModal === 'legal' ? 'Aviso Legal' : 'Disponibilidad de Aromas'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Cerrar"
                className="w-8 h-8 rounded-[8px] border border-[#E5E5E5] text-[#555555] hover:text-[#161412] hover:border-[#CCCCCC] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#555555] leading-relaxed">
              {infoModal === 'legal' ? config.legalNotice : config.availabilityNotice}
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[100] bg-[#1B1815] text-white border border-[#D4B47A]/25 text-sm font-medium px-4 py-2.5 rounded-[10px] shadow-boutique-dark-elevated whitespace-nowrap max-w-[92vw] truncate pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
