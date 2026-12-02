import { useEffect, useState } from 'react';
import { ShoppingBag, X } from 'lucide-react';
import { BodyCareSection } from '../components/storefront/BodyCareSection';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { CheckoutModal } from '../components/storefront/CheckoutModal';
import { PerfumeConfigurator } from '../components/storefront/PerfumeConfigurator';
import {
  DEFAULT_AROMAS,
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_PROMO_CODES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults';
import {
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
  const [infoModal, setInfoModal] = useState<'legal' | 'availability' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const unsubs = [
      subscribeStoreConfig((c) => setConfig(c)),
      subscribeAromas((list) => setAromas(list)),
      subscribeBottles((list) => setBottles(list)),
      subscribeBodyCare((list) => setBodyCare(list)),
      subscribePromoCodes((list) => setPromoCodes(list)),
    ];
    return () => unsubs.forEach((u) => u());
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

  const handleOrderCompleted = () => {
    setCartItems([]);
    setAppliedCoupon(null);
  };

  return (
    <div className="min-h-screen bg-[#fcfaf7] text-[#111111] flex flex-col">
      {/* Slim Dismissible Announcement Bar (Non-sticky to preserve mobile viewport) */}
      {showAnnouncement && config.announcements.length > 0 && (
        <div className="bg-[#111111] text-white h-8 sm:h-9 flex items-center relative overflow-hidden border-b border-[#b8975a]/30">
          <div className="flex-1 overflow-hidden pr-9">
            <div className="animate-marquee text-[10px] sm:text-[11px] tracking-[0.16em] uppercase">
              {[...config.announcements, ...config.announcements].map((text, idx) => (
                <span key={idx} className="whitespace-nowrap px-8 sm:px-10 inline-flex items-center gap-5 sm:gap-6">
                  <span>{text}</span>
                  <span className="text-[#b8975a]" aria-hidden="true">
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
            className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean 3-Zone Customer Top Bar (56px compact on mobile, 64px desktop) */}
      <header className="sticky top-0 z-30 bg-[#fcfaf7]/95 backdrop-blur-md border-b border-[#e8e2d8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setTab('perfumes')}
            className="font-serif text-lg sm:text-2xl tracking-[0.2em] uppercase text-[#111111] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center"
          >
            Aion Perfumes
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#66615a]">
            <button
              type="button"
              onClick={() => setTab('perfumes')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                tab === 'perfumes'
                  ? 'text-[#111111] border-b border-[#111111]'
                  : 'hover:text-[#111111]'
              }`}
            >
              Perfumes
            </button>
            <button
              type="button"
              onClick={() => setTab('cuerpo')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                tab === 'cuerpo'
                  ? 'text-[#111111] border-b border-[#111111]'
                  : 'hover:text-[#111111]'
              }`}
            >
              Cuidado Corporal
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('availability')}
              className="whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer"
            >
              Disponibilidad
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('legal')}
              className="whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer"
            >
              Aviso Legal
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Abrir carrito (${cartItems.length} artículos)`}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] active:scale-[0.98] transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span>Carrito</span>
              <span className="font-mono tabular-nums text-[#d4b483]">({cartItems.length})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky Mobile Category Switcher (keeps sticky header minimal & touch-friendly) */}
      <div className="md:hidden bg-[#fcfaf7] border-b border-[#efeae2] px-4 py-2.5">
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f5f2ec] rounded-xl border border-[#e8e2d8]">
          <button
            type="button"
            onClick={() => setTab('perfumes')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'perfumes'
                ? 'bg-[#111111] text-white shadow-xs'
                : 'text-[#66615a] hover:text-[#111111]'
            }`}
          >
            Perfumes
          </button>
          <button
            type="button"
            onClick={() => setTab('cuerpo')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'cuerpo'
                ? 'bg-[#111111] text-white shadow-xs'
                : 'text-[#66615a] hover:text-[#111111]'
            }`}
          >
            Cuidado Corporal
          </button>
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
      </main>

      {/* Customer-Only Footer */}
      <footer className="border-t border-[#e8e2d8] bg-white py-8 px-4 sm:px-6 lg:px-8 mt-auto mb-16 lg:mb-0">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#66615a]">
          <div>
            <span className="font-serif text-base text-[#111111] tracking-widest uppercase mr-3">
              Aion Perfumes
            </span>
            <span>Alta Concentración · Perfumería Boutique</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setInfoModal('legal')}
              className="hover:text-[#111111] cursor-pointer"
            >
              Aviso Legal
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('availability')}
              className="hover:text-[#111111] cursor-pointer"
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
        onOrderCompleted={handleOrderCompleted}
        onNotify={notify}
      />

      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white max-w-md w-full rounded-2xl border border-[#e8e2d8] p-6"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-2xl text-[#111111]">
                {infoModal === 'legal' ? 'Aviso Legal' : 'Disponibilidad de Aromas'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="w-8 h-8 rounded-full bg-[#f5f2ec] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#66615a] leading-relaxed">
              {infoModal === 'legal' ? config.legalNotice : config.availabilityNotice}
            </p>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[100] bg-[#111111] text-white text-xs px-4 py-2.5 rounded-full shadow-xl whitespace-nowrap max-w-[92vw] truncate pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
