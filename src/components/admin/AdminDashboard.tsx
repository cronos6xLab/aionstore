import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Database,
  Droplets,
  Gift,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  Sliders,
  Star,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../../lib/firebase';
import {
  checkIsAdminUser,
  seedDefaultCatalogToFirestore,
  subscribeAllReviews,
  subscribeOrders,
} from '../../lib/storeService';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  Order,
  PromoCode,
  Review,
  StoreConfig,
} from '../../types';
import { AromasModule } from './AromasModule';
import { BodyCarePromosModule } from './BodyCarePromosModule';
import { OrderHistoryModule } from './OrderHistoryModule';
import { OrdersModule } from './OrdersModule';
import { PricingBottlesModule } from './PricingBottlesModule';
import { ReviewsModule } from './ReviewsModule';
import { StoreSettingsModule } from './StoreSettingsModule';

interface AdminDashboardProps {
  config: StoreConfig;
  configExistsInDb: boolean;
  aromas: Aroma[];
  bottles: BottleModel[];
  bodyCare: BodyCareProduct[];
  promoCodes: PromoCode[];
  onBackToStore: () => void;
  onNotify: (msg: string) => void;
}

type AdminSection = 'orders' | 'history' | 'reviews' | 'aromas' | 'pricing' | 'promos' | 'settings';

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  breadcrumb: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'orders', label: 'Pedidos y métricas', breadcrumb: 'Panel / Pedidos', icon: LayoutDashboard },
  { id: 'history', label: 'Historial de pedidos', breadcrumb: 'Panel / Historial de Pedidos', icon: History },
  { id: 'reviews', label: 'Reseñas', breadcrumb: 'Panel / Moderación de Reseñas', icon: Star },
  { id: 'aromas', label: 'Catálogo de aromas', breadcrumb: 'Panel / Aromas', icon: Droplets },
  { id: 'pricing', label: 'Frascos y precios', breadcrumb: 'Panel / Frascos y Precios', icon: Sliders },
  { id: 'promos', label: 'Corporal y promociones', breadcrumb: 'Panel / Corporal y Promos', icon: Gift },
  { id: 'settings', label: 'Ajustes de tienda', breadcrumb: 'Panel / Ajustes', icon: Settings },
];

export function AdminDashboard({
  config,
  configExistsInDb,
  aromas,
  bottles,
  bodyCare,
  promoCodes,
  onBackToStore,
  onNotify,
}: AdminDashboardProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [section, setSection] = useState<AdminSection>('orders');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const ok = await checkIsAdminUser(u.uid, u.email, u.emailVerified);
        setIsAdmin(ok);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    setOrdersLoading(true);
    setReviewsLoading(true);
    const unsubOrders = subscribeOrders(
      (list) => {
        setOrders(list);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
      }
    );
    const unsubReviews = subscribeAllReviews(
      (list) => {
        setReviews(list);
        setReviewsLoading(false);
      },
      () => {
        setReviewsLoading(false);
      }
    );
    return () => {
      unsubOrders();
      unsubReviews();
    };
  }, [authReady, isAdmin]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      setAuthError('No se pudo completar el inicio de sesión con Google. Inténtalo de nuevo.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setOrders([]);
    setReviews([]);
    onNotify('Sesión cerrada');
  };

  const handleSeedCloudCatalog = async () => {
    setSeeding(true);
    try {
      await seedDefaultCatalogToFirestore();
      onNotify('Catálogo y configuración inicializados en la nube');
    } catch (err) {
      console.error(err);
      onNotify('Error al inicializar el catálogo en Firestore');
    } finally {
      setSeeding(false);
    }
  };

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f7f5f2] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-[#66615a]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Verificando acceso...</span>
        </div>
      </div>
    );
  }

  // Sign-In Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-[#f7f5f2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#e8e2d8] rounded-2xl p-8">
          <div className="text-xs uppercase tracking-[0.25em] text-[#97783f] font-medium mb-2">
            Aion Perfumes
          </div>
          <h1 className="font-serif text-3xl text-[#111111] mb-2">
            Panel Administrativo
          </h1>
          <p className="text-sm text-[#66615a] leading-relaxed mb-6">
            Inicia sesión con tu cuenta de Google autorizada para gestionar pedidos en tiempo real, precios, catálogo de aromas e imágenes de producto.
          </p>

          {authError && (
            <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3 py-2 mb-4">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleSignIn}
            className="w-full py-3 px-4 bg-[#111111] hover:bg-[#2a2a2a] text-white text-xs font-medium uppercase tracking-widest rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : null}
            <span>Iniciar sesión con Google</span>
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full mt-3 py-2.5 text-xs text-[#66615a] hover:text-[#111111] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a la tienda</span>
          </button>
        </div>
      </div>
    );
  }

  // Authenticated but NOT authorized admin
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#f7f5f2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#e8e2d8] rounded-2xl p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-[#b45309] mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="font-serif text-2xl text-[#111111] mb-2">Acceso restringido</h2>
          <p className="text-xs text-[#66615a] leading-relaxed mb-5">
            La cuenta <strong className="text-[#111111]">{user.email}</strong> no tiene permisos de administrador en Aion Perfumes.
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-widest rounded-lg hover:bg-[#2a2a2a] cursor-pointer"
            >
              Cambiar de cuenta
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2.5 text-xs text-[#66615a] hover:text-[#111111] cursor-pointer"
            >
              Volver a la tienda
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];
  const newOrdersCount = orders.filter(
    (o) => o.status === 'pendiente' || o.status === 'nuevo'
  ).length;
  const pendingReviewsCount = reviews.filter((r) => r.status === 'pending').length;

  return (
    <div className="min-h-screen bg-[#f7f5f2] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-[#e8e2d8] flex-col shrink-0">
        <div className="px-6 py-5 border-b border-[#e8e2d8]">
          <button
            type="button"
            onClick={onBackToStore}
            className="font-serif text-xl tracking-[0.18em] uppercase text-[#111111] text-left cursor-pointer"
          >
            Aion Perfumes
          </button>
          <div className="text-[11px] text-[#66615a] mt-0.5">Gestión integral</div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            const badgeCount =
              item.id === 'orders'
                ? newOrdersCount
                : item.id === 'reviews'
                ? pendingReviewsCount
                : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111111] text-white'
                    : 'text-[#57524b] hover:bg-[#f5f2ec] hover:text-[#111111]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#d4b483]' : 'text-[#b45309]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#e8e2d8] space-y-2">
          <div className="px-2">
            <div className="text-xs font-medium text-[#111111] truncate">
              {user.displayName || 'Administrador'}
            </div>
            <div className="text-[11px] text-[#66615a] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full py-2 px-3 border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#111111] hover:bg-[#f5f2ec] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ver tienda</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2 px-3 text-xs text-[#66615a] hover:text-[#b91c1c] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/45 flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 bg-white h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#e8e2d8] flex items-center justify-between">
              <span className="font-serif text-lg uppercase tracking-widest">Aion Admin</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium ${
                      active ? 'bg-[#111111] text-white' : 'text-[#57524b]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#e8e2d8] space-y-2">
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full py-2 border border-[#e8e2d8] rounded-lg text-xs font-medium"
              >
                Volver a la tienda
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2 text-xs text-[#66615a]"
              >
                Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#e8e2d8] px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-[#f5f2ec]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-[#66615a] truncate">{activeNav.breadcrumb}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="px-3.5 py-2 border border-[#e8e2d8] rounded-lg text-xs font-medium text-[#111111] hover:bg-[#f5f2ec] whitespace-nowrap cursor-pointer"
            >
              Ir a la tienda
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Cloud Seed Banner when first setting up */}
          {!configExistsInDb && (
            <div className="bg-[#fffdf6] border border-[#e5d8bc] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#97783f] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-[#111111]">
                    Inicializar catálogo en la nube
                  </div>
                  <p className="text-xs text-[#66615a]">
                    Tu base de datos Firestore aún está vacía. Carga ahora el catálogo base de Aion Perfumes (aromas, frascos, precios, cuidado corporal y cupones) para empezar a editarlo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedCloudCatalog}
                className="px-4 py-2 bg-[#111111] text-white text-xs font-medium rounded-lg hover:bg-[#2a2a2a] disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0"
              >
                {seeding ? 'Cargando...' : 'Cargar catálogo inicial'}
              </button>
            </div>
          )}

          {section === 'orders' && (
            <OrdersModule
              orders={orders}
              loading={ordersLoading}
              onNotify={onNotify}
            />
          )}

          {section === 'history' && (
            <OrderHistoryModule
              orders={orders}
              loading={ordersLoading}
              onNotify={onNotify}
            />
          )}

          {section === 'reviews' && (
            <ReviewsModule
              reviews={reviews}
              orders={orders}
              loading={reviewsLoading}
              onNotify={onNotify}
            />
          )}

          {section === 'aromas' && (
            <AromasModule aromas={aromas} onNotify={onNotify} />
          )}

          {section === 'pricing' && (
            <PricingBottlesModule
              config={config}
              bottles={bottles}
              onNotify={onNotify}
            />
          )}

          {section === 'promos' && (
            <BodyCarePromosModule
              config={config}
              bodyCare={bodyCare}
              promoCodes={promoCodes}
              onNotify={onNotify}
            />
          )}

          {section === 'settings' && (
            <StoreSettingsModule config={config} onNotify={onNotify} />
          )}
        </main>
      </div>
    </div>
  );
}
