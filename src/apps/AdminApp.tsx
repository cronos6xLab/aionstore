import { useEffect, useState } from 'react';
import { AdminDashboard } from '../components/admin/AdminDashboard';
import {
  DEFAULT_AROMAS,
  DEFAULT_BODY_CARE,
  DEFAULT_BOTTLES,
  DEFAULT_STORE_CONFIG,
} from '../data/defaults';
import { trackClientOperation, trackSurfaceVisit } from '../lib/clientTelemetry';
import {
  ensureAromasCompactSnapshot,
  subscribeAromas,
  subscribeBodyCare,
  subscribeBottles,
  subscribeStoreConfig,
} from '../lib/storeService';
import type {
  Aroma,
  BodyCareProduct,
  BottleModel,
  StoreConfig,
} from '../types';

interface AdminAppProps {
  onNavigateStore: () => void;
}

export default function AdminApp({ onNavigateStore }: AdminAppProps) {
  const [config, setConfig] = useState<StoreConfig>(DEFAULT_STORE_CONFIG);
  const [configExistsInDb, setConfigExistsInDb] = useState(false);
  const [aromas, setAromas] = useState<Aroma[]>(DEFAULT_AROMAS);
  const [bottles, setBottles] = useState<BottleModel[]>(DEFAULT_BOTTLES);
  const [bodyCare, setBodyCare] = useState<BodyCareProduct[]>(DEFAULT_BODY_CARE);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    trackSurfaceVisit('admin');
    trackClientOperation({ readsFromAdmin: 20, estFirestoreReads: 20 });
    const unsubs = [
      subscribeStoreConfig((c, exists) => {
        setConfig(c);
        setConfigExistsInDb(exists);
      }),
      subscribeAromas((list, fromDb) => {
        setAromas(list);
        if (fromDb && list.length > 0) {
          void ensureAromasCompactSnapshot(list);
        }
      }),
      subscribeBottles((list) => setBottles(list)),
      subscribeBodyCare((list) => setBodyCare(list)),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const notify = (message: string) => {
    setToast(message);
    window.clearTimeout((window as unknown as { __aionAdminToast?: number }).__aionAdminToast);
    (window as unknown as { __aionAdminToast?: number }).__aionAdminToast = window.setTimeout(
      () => setToast(null),
      2800
    );
  };

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-[#131316]">
      <AdminDashboard
        config={config}
        configExistsInDb={configExistsInDb}
        aromas={aromas}
        bottles={bottles}
        bodyCare={bodyCare}
        onBackToStore={onNavigateStore}
        onNotify={notify}
      />
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-[#212126] text-white text-xs font-medium px-4 py-2.5 rounded-[8px] shadow-clerk-dark-elevated border border-white/10 whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
