import { useEffect, useState } from 'react';
import { Headphones, ShoppingBag, X } from 'lucide-react';
import { BodyCareSection } from '../components/storefront/BodyCareSection';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { CheckoutModal, type VerifiedStripeSession } from '../components/storefront/CheckoutModal';
import { PaymentResultModal } from '../components/storefront/PaymentResultModal';
import { PerfumeConfigurator } from '../components/storefront/PerfumeConfigurator';
import { ReviewsSection } from '../components/storefront/ReviewsSection';
import {
  DEFAULT_AROMAS,
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_PROMO_CODES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults';
import { buildWhatsAppSupportUrl } from '../lib/pricing';
import {
  subscribeApprovedReviews,
  subscribeAromas,
  subscribeBodyCare,
  subscribeBottles,
  subscribePromoCodes,
  subscribeStoreConfig,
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

type StorefrontTab = 'perfumes' | 'cuerpo';

export default function StorefrontApp() {
  const [tab, setTab] = useState<StorefrontTab>('perfumes');
  const [showAnnouncement, setShowAnnouncement] = useState(true);

  const [config, setConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);
  const [aromas, setAromas] = useState<Aroma[]>(DEFAULT_AROMAS);
  const [bottles, setBottles] = useState<BottleModel[]>(DEFAULT_BOTTLES);
  const [bodyCare, setBodyCare] = useState<BodyCareProduct[]>(DEFAULT_BODY_CARE);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(DEFAULT_PROMO_CODES);
  const [approvedReviews, setApprovedReviews] = useState<Review[]>([]);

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
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [
      subscribeStoreConfig((c) => setConfig(c)),
      subscribeAromas((list) => setAromas(list)),
      subscribeBottles((list) => setBottles(list)),
      subscribeBodyCare((list) => setBodyCare(list)),
      subscribePromoCodes((list) => setPromoCodes(list)),
      subscribeApprovedReviews((list) => setApprovedReviews(list)),
    ];
    return () => unsubs.forEach((u) => u());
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

  const handleApplyCoupon = (rawCode: string): { ok: boolean; message: string } => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return { ok: false, message: 'Ingresa un código promocional.' };
    const found = promoCodes.find(
      (c) => c.code.toUpperCase() === code && c.active
    );
    if (!found) {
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
    setVerifiedSession(session);
    setPaymentResultMode('success');
    setCartItems([]);
    setAppliedCoupon(null);
    notify(`Pago confirmado · Folio ${session.folio}`);
  };

  const whatsappSupportUrl = buildWhatsAppSupportUrl(config.whatsappNumber);

  return (
    <div className="min-h-screen bg-[#faf8fd] text-[#000000] flex flex-col">
      {/* Slim Dismissible Announcement Bar */}
      {showAnnouncement && config.announcements.length > 0 && (
        <div className="bg-[#121212] text-white h-8 sm:h-9 flex items-center relative overflow-hidden">
          <div className="flex-1 overflow-hidden pr-9">
            <div className="animate-marquee text-xs font-medium tracking-normal">
              {[...config.announcements, ...config.announcements].map((text, idx) => (
                <span key={idx} className="whitespace-nowrap px-8 sm:px-10 inline-flex items-center gap-5 sm:gap-6">
                  <span>{text}</span>
                  <span className="text-[#999999]" aria-hidden="true">
                    ·
                  </span>
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAnnouncement(false)}
            aria-label="Cerrar aviso"
            className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#999999] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean 3-Zone Top Bar — Flush with Paper (#faf8fd) canvas, no bottom border */}
      <header className="sticky top-0 z-30 bg-[#faf8fd]/95 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[68px] flex items-center justify-between gap-6 sm:gap-8">
          {/* Zone 1: Iris Sweep brand mark + Obsidian wordmark (1 line) */}
          <button
            type="button"
            onClick={() => setTab('perfumes')}
            className="inline-flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-[#000000] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <span
              className="w-6 h-6 rounded-[6px] bg-iris-sweep inline-flex items-center justify-center text-white text-xs font-bold shrink-0"
              aria-hidden="true"
            >
              A
            </span>
            <span>Aion Perfumes</span>
          </button>

          {/* Zone 2: Ghost Nav Links (#3d3d3d, Figtree 500 14px, 8px hover wash) */}
          <nav className="hidden md:flex items-center gap-1.5 text-sm font-medium text-[#3d3d3d]">
            <button
              type="button"
              onClick={() => setTab('perfumes')}
              className={`px-3 py-2 rounded-[8px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'perfumes'
                  ? 'bg-[#eaebee]/80 text-[#000000]'
                  : 'hover:bg-[#eaebee]/60 hover:text-[#000000]'
              }`}
            >
              Perfumes
            </button>
            <button
              type="button"
              onClick={() => setTab('cuerpo')}
              className={`px-3 py-2 rounded-[8px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === 'cuerpo'
                  ? 'bg-[#eaebee]/80 text-[#000000]'
                  : 'hover:bg-[#eaebee]/60 hover:text-[#000000]'
              }`}
            >
              Cuidado Corporal
            </button>
            <a
              href="#resenas"
              className="px-3 py-2 rounded-[8px] whitespace-nowrap shrink-0 hover:bg-[#eaebee]/60 hover:text-[#000000] transition-colors cursor-pointer"
            >
              Reseñas
            </a>
            <button
              type="button"
              onClick={() => setInfoModal('availability')}
              className="px-3 py-2 rounded-[8px] whitespace-nowrap shrink-0 hover:bg-[#eaebee]/60 hover:text-[#000000] transition-colors cursor-pointer"
            >
              Disponibilidad
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('legal')}
              className="px-3 py-2 rounded-[8px] whitespace-nowrap shrink-0 hover:bg-[#eaebee]/60 hover:text-[#000000] transition-colors cursor-pointer"
            >
              Aviso Legal
            </button>
          </nav>

          {/* Zone 3: Single Primary Action (Carbon #121212, 8px radius) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Abrir carrito (${cartItems.length} artículos)`}
              className="min-h-[40px] px-4 py-2 bg-[#121212] text-white text-sm font-medium rounded-[8px] shadow-pixso-btn hover:bg-[#292929] active:scale-[0.98] transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Carrito</span>
              <span className="font-mono text-xs tabular-nums text-[#cfe7ed]">
                {cartItems.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Category Switcher */}
      <div className="md:hidden bg-[#faf8fd] px-4 pt-1 pb-3">
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-white rounded-[8px] border border-[#eaebee]">
          <button
            type="button"
            onClick={() => setTab('perfumes')}
            className={`min-h-[40px] px-2.5 py-2 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'perfumes'
                ? 'bg-[#121212] text-white'
                : 'text-[#3d3d3d] hover:bg-[#f9f9fa]'
            }`}
          >
            Perfumes
          </button>
          <button
            type="button"
            onClick={() => setTab('cuerpo')}
            className={`min-h-[40px] px-2.5 py-2 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'cuerpo'
                ? 'bg-[#121212] text-white'
                : 'text-[#3d3d3d] hover:bg-[#f9f9fa]'
            }`}
          >
            Corporal
          </button>
          <a
            href="#resenas"
            className="min-h-[40px] px-2.5 py-2 rounded-[6px] text-xs font-medium text-[#3d3d3d] hover:bg-[#f9f9fa] flex items-center justify-center whitespace-nowrap"
          >
            Reseñas
          </a>
        </div>
      </div>

      <main className="flex-1">
        {tab === 'perfumes' && (
          <PerfumeConfigurator
            config={config}
            aromas={aromas}
            bottles={bottles}
            promoCodes={promoCodes}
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
            aromas={aromas}
            onAddToCart={handleAddToCart}
            onNotify={notify}
          />
        )}

        <ReviewsSection
          reviews={approvedReviews}
          aromas={aromas}
          onNotify={notify}
        />
      </main>

      {/* Quiet Light Gallery Footer */}
      <footer className="border-t border-[#eaebee] bg-[#faf8fd] py-10 px-4 sm:px-6 lg:px-8 mt-auto mb-16 lg:mb-0">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[#666666]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-2 font-semibold text-[#000000]">
              <span
                className="w-5 h-5 rounded-[5px] bg-iris-sweep inline-flex items-center justify-center text-white text-[11px] font-bold"
                aria-hidden="true"
              >
                A
              </span>
              <span>Aion Perfumes</span>
            </span>
            <span className="text-[#999999]" aria-hidden="true">·</span>
            <span>Alta Concentración · Perfumería Boutique</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-sm">
            <a
              href={whatsappSupportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#000000] font-medium hover:underline"
            >
              <Headphones className="w-4 h-4 text-[#333333]" />
              <span>Soporte y Notificaciones WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => setInfoModal('legal')}
              className="hover:text-[#000000] transition-colors cursor-pointer"
            >
              Aviso Legal
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('availability')}
              className="hover:text-[#000000] transition-colors cursor-pointer"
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
        onPaymentVerified={handlePaymentVerified}
        onNotify={notify}
      />

      <PaymentResultModal
        mode={paymentResultMode}
        session={verifiedSession}
        cancelledFolio={cancelledFolio}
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
      />

      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white max-w-md w-full rounded-[12px] border border-[#eaebee] shadow-pixso-card p-6"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xl font-semibold text-[#000000] tracking-tight">
                {infoModal === 'legal' ? 'Aviso Legal' : 'Disponibilidad de Aromas'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-[8px] border border-[#eaebee] text-[#333333] hover:border-[#999999] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#4d4d4d] leading-relaxed">
              {infoModal === 'legal' ? config.legalNotice : config.availabilityNotice}
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[100] bg-[#121212] text-white text-sm font-medium px-4 py-2.5 rounded-[12px] shadow-pixso-btn whitespace-nowrap max-w-[92vw] truncate pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
