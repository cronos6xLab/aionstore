import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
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
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_PROMO_CODES } from '../../data/defaults';
import { trackClientOperation } from '../../lib/clientTelemetry';
import { auth, googleProvider } from '../../lib/firebase';
import {
  checkIsAdminUser,
  seedDefaultCatalogToFirestore,
  subscribeAllReviews,
  subscribeCollaborators,
  subscribeOrders,
  subscribePromoCodes,
} from '../../lib/storeService';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  Collaborator,
  Order,
  PromoCode,
  Review,
  StoreConfig,
} from '../../types';
import { BrandLogo } from '../BrandLogo';
import { AromasModule } from './AromasModule';
import { BodyCarePromosModule } from './BodyCarePromosModule';
import { CollaboratorsModule } from './CollaboratorsModule';
import { OrderHistoryModule } from './OrderHistoryModule';
import { OrdersModule } from './OrdersModule';
import { PricingBottlesModule } from './PricingBottlesModule';
import { ReviewsModule } from './ReviewsModule';
import { StoreSettingsModule } from './StoreSettingsModule';
import { TelemetryModule } from './TelemetryModule';

interface AdminDashboardProps {
  config: StoreConfig;
  configExistsInDb: boolean;
  aromas: Aroma[];
  bottles: BottleModel[];
  bodyCare: BodyCareProduct[];
  onBackToStore: () => void;
  onNotify: (msg: string) => void;
}

type AdminSection =
  | 'orders'
  | 'history'
  | 'telemetry'
  | 'collaborators'
  | 'reviews'
  | 'aromas'
  | 'pricing'
  | 'promos'
  | 'settings';

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  breadcrumb: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'orders', label: 'Pedidos y métricas', breadcrumb: 'Panel / Pedidos', icon: LayoutDashboard },
  { id: 'history', label: 'Historial de pedidos', breadcrumb: 'Panel / Historial de Pedidos', icon: History },
  { id: 'telemetry', label: 'Tráfico y Firebase', breadcrumb: 'Panel / Tráfico y Consumo Firebase', icon: Activity },
  { id: 'collaborators', label: 'Colaboradores', breadcrumb: 'Panel / Colaboradores (/aioncolab)', icon: Users },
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
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [collaboratorsLoading, setCollaboratorsLoading] = useState(true);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(DEFAULT_PROMO_CODES);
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
    setCollaboratorsLoading(true);
    let ordersTracked = false;
    let reviewsTracked = false;
    let collabsTracked = false;
    let promosTracked = false;

    const unsubOrders = subscribeOrders(
      (list) => {
        setOrders(list);
        setOrdersLoading(false);
        if (!ordersTracked) {
          ordersTracked = true;
          const n = Math.max(1, list.length);
          trackClientOperation({ readsFromAdmin: n, estFirestoreReads: n });
        }
      },
      () => {
        setOrdersLoading(false);
      }
    );
    const unsubReviews = subscribeAllReviews(
      (list) => {
        setReviews(list);
        setReviewsLoading(false);
        if (!reviewsTracked) {
          reviewsTracked = true;
          const n = Math.max(1, list.length);
          trackClientOperation({ readsFromAdmin: n, estFirestoreReads: n });
        }
      },
      () => {
        setReviewsLoading(false);
      }
    );
    const unsubCollaborators = subscribeCollaborators(
      (list) => {
        setCollaborators(list);
        setCollaboratorsLoading(false);
        if (!collabsTracked) {
          collabsTracked = true;
          const n = Math.max(1, list.length);
          trackClientOperation({ readsFromAdmin: n, estFirestoreReads: n });
        }
      },
      () => {
        setCollaboratorsLoading(false);
      }
    );
    const unsubPromoCodes = subscribePromoCodes((list) => {
      setPromoCodes(list);
      if (!promosTracked) {
        promosTracked = true;
        const n = Math.max(1, list.length);
        trackClientOperation({ readsFromAdmin: n, estFirestoreReads: n });
      }
    });
    return () => {
      unsubOrders();
      unsubReviews();
      unsubCollaborators();
      unsubPromoCodes();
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
    setCollaborators([]);
    setPromoCodes(DEFAULT_PROMO_CODES);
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
      <div className="min-h-screen bg-[#f7f7f8] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-[#5e5f6e]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
          <span>Verificando acceso...</span>
        </div>
      </div>
    );
  }

  // Sign-In Screen — Signature Clerk Auth Card on Hero Halo Canvas
  if (!user) {
    return (
      <div className="min-h-screen bg-[#f7f7f8] bg-clerk-hero-halo flex items-center justify-center p-6">
        <div className="max-w-[400px] w-full bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-deep p-8">
          <div className="mb-6">
            <BrandLogo variant="light" className="h-10 mb-4" />
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#eeeef0] text-[11px] font-mono font-medium text-[#6c47ff]">
              ADMIN CONSOLE
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#131316] tracking-[-0.025em] mb-2">
            Panel Administrativo
          </h1>
          <p className="text-[13px] text-[#5e5f6e] leading-relaxed mb-6">
            Inicia sesión con tu cuenta de Google autorizada para gestionar pedidos en tiempo real, precios, catálogo de aromas e imágenes de producto.
          </p>

          {authError && (
            <p className="text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[8px] px-3 py-2 mb-4">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[42px] py-2.5 px-4 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-[13px] font-medium rounded-[6px] shadow-clerk-violet transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : null}
            <span>Iniciar sesión con Google</span>
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full mt-3 py-2.5 text-[13px] font-medium text-[#5e5f6e] hover:text-[#131316] inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
      <div className="min-h-screen bg-[#f7f7f8] bg-clerk-hero-halo flex items-center justify-center p-6">
        <div className="max-w-[400px] w-full bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-deep p-8 text-center">
          <div className="flex justify-center mb-4">
            <BrandLogo variant="light" className="h-9" />
          </div>
          <div className="w-11 h-11 rounded-[12px] bg-[#fef2f2] border border-[#fecaca] flex items-center justify-center mx-auto mb-3">
            <ShieldAlert className="w-5 h-5 text-[#b91c1c]" strokeWidth={1.75} />
          </div>
          <h2 className="text-xl font-bold text-[#131316] tracking-[-0.02em] mb-2">
            Acceso restringido
          </h2>
          <p className="text-[13px] text-[#5e5f6e] leading-relaxed mb-6">
            La cuenta <strong className="text-[#131316]">{user.email}</strong> no tiene permisos de administrador en Aion Parfum.
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[40px] py-2.5 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-[13px] font-medium rounded-[6px] shadow-clerk-violet cursor-pointer"
            >
              Cambiar de cuenta
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2.5 text-[13px] font-medium text-[#5e5f6e] hover:text-[#131316] cursor-pointer"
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
    <div className="min-h-screen bg-[#f7f7f8] flex">
      {/* Desktop Obsidian Dark Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#131316] text-white border-r border-white/10 flex-col shrink-0">
        <div className="px-5 py-5 border-b border-white/10">
          <button
            type="button"
            onClick={onBackToStore}
            className="text-left cursor-pointer block"
            aria-label="Aion Parfum — Ir a la tienda"
          >
            <BrandLogo variant="dark" className="h-8" />
          </button>
          <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#9394a1] mt-2">
            Admin Console
          </div>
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
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[8px] text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#212126] text-white shadow-clerk-dark'
                    : 'text-[#9394a1] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#5de3ff]' : 'text-[#747686]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                      active
                        ? 'bg-[#6c47ff] text-white'
                        : 'bg-[#5de3ff]/15 text-[#5de3ff]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <div className="px-2 pb-1">
            <div className="text-xs font-medium text-white truncate">
              {user.displayName || 'Administrador'}
            </div>
            <div className="text-[11px] text-[#9394a1] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full py-2 px-3 bg-[#212126] hover:bg-[#2f3037] rounded-[6px] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ver tienda</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2 px-3 text-xs text-[#9394a1] hover:text-[#fca5a5] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Mobile Obsidian Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#131316]/60 backdrop-blur-[2px] flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 bg-[#131316] text-white h-full flex flex-col border-r border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <BrandLogo variant="dark" className="h-7" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-[6px] text-[#9394a1] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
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
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[8px] text-[13px] font-medium ${
                      active
                        ? 'bg-[#212126] text-white shadow-clerk-dark'
                        : 'text-[#9394a1] hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#5de3ff]' : 'text-[#747686]'}`} />
                      <span>{item.label}</span>
                    </span>
                    {badgeCount > 0 && (
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-full bg-[#5de3ff]/15 text-[#5de3ff] tabular-nums">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={onBackToStore}
                className="w-full py-2 bg-[#212126] rounded-[6px] text-xs font-medium text-white"
              >
                Volver a la tienda
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2 text-xs text-[#9394a1]"
              >
                Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white/95 backdrop-blur-md border-b border-[#d9d9de] px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 -ml-2 rounded-[6px] text-[#131316] hover:bg-[#f7f7f8]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-mono text-xs text-[#5e5f6e] truncate">
              {activeNav.breadcrumb}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="px-3.5 py-2 bg-white border border-[#d9d9de] rounded-[6px] text-xs font-medium text-[#131316] shadow-clerk-outline hover:bg-[#f7f7f8] whitespace-nowrap cursor-pointer transition-colors"
            >
              Ir a la tienda
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Cloud Seed Banner when first setting up — Obsidian Dark Card */}
          {!configExistsInDb && (
            <div className="bg-[#212126] bg-clerk-dark-radial rounded-[16px] shadow-clerk-dark p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#5de3ff] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    Inicializar catálogo en la nube
                  </div>
                  <p className="text-xs text-[#9394a1] mt-0.5">
                    Tu base de datos Firestore aún está vacía. Carga ahora el catálogo base de Aion Parfum (aromas, frascos, precios, cuidado corporal y cupones) para empezar a editarlo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedCloudCatalog}
                className="px-4 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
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

          {section === 'telemetry' && (
            <TelemetryModule aromas={aromas} onNotify={onNotify} />
          )}

          {section === 'collaborators' && (
            <CollaboratorsModule
              collaborators={collaborators}
              promoCodes={promoCodes}
              orders={orders}
              loading={collaboratorsLoading}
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
