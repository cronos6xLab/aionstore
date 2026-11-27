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
      {/* Slim Dismissible Announcement Bar */}
      {showAnnouncement && config.announcements.length > 0 && (
        <div className="bg-[#111111] text-white h-9 flex items-center relative overflow-hidden border-b border-[#b8975a]/30">
          <div className="flex-1 overflow-hidden pr-9">
            <div className="animate-marquee text-[11px] tracking-[0.18em] uppercase">
              {[...config.announcements, ...config.announcements].map((text, idx) => (
                <span key={idx} className="whitespace-nowrap px-10 inline-flex items-center gap-6">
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
            className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean 3-Zone Customer Top Bar (No Admin Links) */}
      <header className="sticky top-0 z-30 bg-[#fcfaf7]/95 backdrop-blur-md border-b border-[#e8e2d8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setTab('perfumes')}
            className="font-serif text-xl sm:text-2xl tracking-[0.22em] uppercase text-[#111111] whitespace-nowrap shrink-0 cursor-pointer"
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
              className="px-4 py-2 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Carrito</span>
              <span className="font-mono tabular-nums text-[#d4b483]">({cartItems.length})</span>
            </button>
          </div>
        </div>

        {/* Mobile Category Strip (Customer-Only) */}
        <div className="md:hidden border-t border-[#efeae2] px-4 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('perfumes')}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap ${
                tab === 'perfumes' ? 'bg-[#111111] text-white' : 'text-[#66615a]'
              }`}
            >
              Perfumes
            </button>
            <button
              type="button"
              onClick={() => setTab('cuerpo')}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap ${
                tab === 'cuerpo' ? 'bg-[#111111] text-white' : 'text-[#66615a]'
              }`}
            >
              Cuidado Corporal
            </button>
          </div>
          <button
            type="button"
            onClick={() => setInfoModal('legal')}
            className="px-2 py-1.5 text-[#66615a] whitespace-nowrap"
          >
            Aviso Legal
          </button>
        </div>
      </header>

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
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[100] bg-[#111111] text-white text-xs px-5 py-3 rounded-full shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
