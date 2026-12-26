import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

const StorefrontApp = lazy(() => import('./apps/StorefrontApp'));
const AdminApp = lazy(() => import('./apps/AdminApp'));
const CollaboratorApp = lazy(() => import('./apps/CollaboratorApp'));

type AppRoute = 'store' | 'admin' | 'collaborator';

function detectAppRoute(): AppRoute {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    hash === '#/admin' ||
    hash.startsWith('#/admin/')
  ) {
    return 'admin';
  }
  if (
    path === '/aioncolab' ||
    path.startsWith('/aioncolab/') ||
    path === '/colaboradores' ||
    path.startsWith('/colaboradores/') ||
    path === '/colab' ||
    path.startsWith('/colab/') ||
    hash === '#/aioncolab' ||
    hash.startsWith('#/aioncolab/') ||
    hash === '#/colaboradores' ||
    hash.startsWith('#/colaboradores/') ||
    hash === '#/colab' ||
    hash.startsWith('#/colab/')
  ) {
    return 'collaborator';
  }
  return 'store';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(detectAppRoute);

  useEffect(() => {
    const syncRoute = () => setRoute(detectAppRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const handleNavigateStore = () => {
    window.history.pushState({}, '', '/');
    setRoute('store');
  };

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f7f8] flex items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-[#5e5f6e]">
            <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
            <span>Cargando...</span>
          </div>
        </div>
      }
    >
      {route === 'admin' ? (
        <AdminApp onNavigateStore={handleNavigateStore} />
      ) : route === 'collaborator' ? (
        <CollaboratorApp onNavigateStore={handleNavigateStore} />
      ) : (
        <StorefrontApp />
      )}
    </Suspense>
  );
}
