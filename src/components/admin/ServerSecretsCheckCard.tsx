import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { auth } from '../../lib/firebase';

interface SecretCheckItem {
  key: string;
  label: string;
  configured: boolean;
  ok: boolean;
  optional?: boolean;
  badge: string;
  message: string;
}

interface SecretsCheckResponse {
  checkedAt?: string;
  allOk?: boolean;
  checks?: SecretCheckItem[];
  error?: string;
}

export function ServerSecretsCheckCard() {
  const [checking, setChecking] = useState(false);
  const [checks, setChecks] = useState<SecretCheckItem[] | null>(null);
  const [error, setError] = useState('');

  const handleRunCheck = async () => {
    setChecking(true);
    setError('');
    try {
      const user = auth.currentUser;
      if (!user) {
        setError('Tu sesión de administrador no está activa.');
        return;
      }
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/admin/secrets-check', {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await resp.json().catch(() => null)) as SecretsCheckResponse | null;
      if (!resp.ok || !data?.checks) {
        setError(data?.error || 'No se pudo verificar la configuración del servidor.');
        return;
      }
      setChecks(data.checks);
    } catch {
      setError('No se pudo conectar con el servidor para verificar los secretos.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[#131316] text-[#5de3ff] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#131316] tracking-[-0.015em]">
              Verificación de secretos e integraciones
            </h3>
            <p className="text-xs text-[#5e5f6e] mt-0.5 leading-relaxed">
              Comprueba en tiempo real que Stripe, Webhook, clave de Telegram y Firestore en servidor estén activos y bien configurados.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={handleRunCheck}
          className="min-h-[38px] px-4 py-2 bg-[#131316] hover:bg-[#212126] text-white text-xs font-medium rounded-[6px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
        >
          {checking ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>{checking ? 'Verificando...' : 'Verificar secretos'}</span>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-[10px] px-3.5 py-3">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {checks && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {checks.map((item) => {
            const isWarn = !item.ok && item.optional && !item.configured;
            return (
              <div
                key={item.key}
                className={`rounded-[12px] border p-3.5 space-y-1.5 ${
                  item.ok
                    ? 'bg-[#ecfdf5]/60 border-[#a7f3d0]'
                    : isWarn
                    ? 'bg-[#fffbeb]/70 border-[#fde68a]'
                    : 'bg-[#fef2f2]/70 border-[#fecaca]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {item.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                    ) : isWarn ? (
                      <AlertCircle className="w-4 h-4 text-[#d97706] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#dc2626] shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[#131316] truncate">
                      {item.label}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-[5px] whitespace-nowrap shrink-0 ${
                      item.ok
                        ? 'bg-[#d1fae5] text-[#047857]'
                        : isWarn
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : 'bg-[#fee2e2] text-[#b91c1c]'
                    }`}
                  >
                    {item.badge}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-[#5e5f6e]">{item.key}</div>
                <p className="text-xs text-[#131316]/85 leading-relaxed">{item.message}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
