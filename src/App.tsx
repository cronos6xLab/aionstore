import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

const StorefrontApp = lazy(() => import('./apps/StorefrontApp'));
const AdminApp = lazy(() => import('./apps/AdminApp'));

function isAdminLocation(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    hash === '#/admin' ||
    hash.startsWith('#/admin/')
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminLocation);

  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(isAdminLocation());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const handleNavigateStore = () => {
    window.history.pushState({}, '', '/');
    setIsAdminRoute(false);
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf8fd] flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-[#666666]">
            <Loader2 className="w-4 h-4 animate-spin text-[#121212]" />
            <span>Cargando...</span>
          </div>
        </div>
      }
    >
      {isAdminRoute ? (
        <AdminApp onNavigateStore={handleNavigateStore} />
      ) : (
        <StorefrontApp />
      )}
    </Suspense>
  );
}
