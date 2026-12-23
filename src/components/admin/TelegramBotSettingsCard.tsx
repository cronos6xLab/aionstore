import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  deleteTelegramConfig,
  saveEncryptedTelegramConfig,
  type EncryptedTelegramEnvelope,
} from '../../lib/storeService';

interface TelegramBotSettingsCardProps {
  onNotify: (msg: string) => void;
}

interface TelegramConfigResponse {
  configured: boolean;
  source: 'firestore' | 'env' | 'none';
  enabled: boolean;
  notifyOnCheckout: boolean;
  notifyOnPaid: boolean;
  chatId: string;
  tokenHint: string;
  chatIdHint: string;
  keyAvailable: boolean;
  usingDedicatedKey?: boolean;
  decryptionFailed?: boolean;
  error?: string;
}

export function TelegramBotSettingsCard({ onNotify }: TelegramBotSettingsCardProps) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [source, setSource] = useState<'firestore' | 'env' | 'none'>('none');
  const [keyAvailable, setKeyAvailable] = useState(true);
  const [usingDedicatedKey, setUsingDedicatedKey] = useState(true);
  const [decryptionFailed, setDecryptionFailed] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [notifyOnCheckout, setNotifyOnCheckout] = useState(true);
  const [notifyOnPaid, setNotifyOnPaid] = useState(true);
  const [botTokenInput, setBotTokenInput] = useState('');
  const [chatIdInput, setChatIdInput] = useState('');
  const [tokenHint, setTokenHint] = useState('');
  const [showToken, setShowToken] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const getAdminBearerHeader = async (): Promise<Record<string, string>> => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Tu sesión de administrador no está activa.');
    }
    const idToken = await user.getIdToken();
    return {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    };
  };

  const loadConfig = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const headers = await getAdminBearerHeader();
      const resp = await fetch('/api/telegram/config', {
        method: 'GET',
        headers,
      });
      const data = (await resp.json().catch(() => null)) as TelegramConfigResponse | null;
      if (!resp.ok || !data) {
        setFeedback({
          type: 'error',
          text: data?.error || 'No se pudo cargar la configuración de Telegram.',
        });
        return;
      }
      setConfigured(Boolean(data.configured));
      setSource(data.source || 'none');
      setEnabled(data.configured ? Boolean(data.enabled) : true);
      setNotifyOnCheckout(data.notifyOnCheckout !== false);
      setNotifyOnPaid(data.notifyOnPaid !== false);
      setChatIdInput(data.chatId || '');
      setTokenHint(data.tokenHint || '');
      setKeyAvailable(data.keyAvailable !== false);
      setUsingDedicatedKey(data.usingDedicatedKey !== false);
      setDecryptionFailed(Boolean(data.decryptionFailed));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al consultar el estado de Telegram.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const handleSave = async () => {
    setFeedback(null);
    const cleanChatId = chatIdInput.trim();
    const cleanToken = botTokenInput.trim();

    if (!cleanChatId) {
      setFeedback({ type: 'error', text: 'Ingresa tu ID de contacto o grupo de Telegram.' });
      return;
    }
    if (!configured && !cleanToken) {
      setFeedback({
        type: 'error',
        text: 'Ingresa el Token de tu bot obtenido con @BotFather.',
      });
      return;
    }

    setSaving(true);
    try {
      const headers = await getAdminBearerHeader();
      const resp = await fetch('/api/telegram/config', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          botToken: cleanToken,
          chatId: cleanChatId,
          enabled,
          notifyOnCheckout,
          notifyOnPaid,
        }),
      });
      const data = (await resp.json().catch(() => null)) as
        | { envelope?: EncryptedTelegramEnvelope; error?: string }
        | null;

      if (!resp.ok || !data?.envelope) {
        setFeedback({
          type: 'error',
          text: data?.error || 'No se pudo cifrar y guardar la configuración de Telegram.',
        });
        return;
      }

      await saveEncryptedTelegramConfig(data.envelope);
      setConfigured(true);
      setSource('firestore');
      setDecryptionFailed(false);
      setTokenHint(data.envelope.tokenHint);
      setBotTokenInput('');
      setShowToken(false);
      setFeedback({
        type: 'success',
        text: 'Bot de Telegram guardado y protegido. Recibirás alertas automáticas en cada pedido.',
      });
      onNotify('Notificaciones de Telegram guardadas');
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo guardar en Firestore.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setFeedback(null);
    setTesting(true);
    try {
      const headers = await getAdminBearerHeader();
      const resp = await fetch('/api/telegram/test', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          botToken: botTokenInput.trim(),
          chatId: chatIdInput.trim(),
        }),
      });
      const data = (await resp.json().catch(() => null)) as
        | { ok?: boolean; message?: string; error?: string }
        | null;

      if (!resp.ok || !data?.ok) {
        setFeedback({
          type: 'error',
          text: data?.error || 'No se pudo enviar el mensaje de prueba.',
        });
        return;
      }

      setFeedback({
        type: 'success',
        text: data.message || 'Mensaje de prueba enviado a tu Telegram.',
      });
      onNotify('Mensaje de prueba enviado a Telegram');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error de conexión al probar Telegram.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setFeedback(null);
    try {
      await deleteTelegramConfig();
      setConfigured(false);
      setSource('none');
      setTokenHint('');
      setBotTokenInput('');
      setChatIdInput('');
      setConfirmDelete(false);
      setFeedback({
        type: 'success',
        text: 'Configuración de Telegram eliminada.',
      });
      onNotify('Bot de Telegram desconectado');
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        text: 'No se pudo eliminar la configuración de Telegram.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const statusBadge = !configured
    ? { label: 'Sin configurar', className: 'bg-[#eeeef0] text-[#5e5f6e]' }
    : enabled
    ? { label: 'Activo', className: 'bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]' }
    : { label: 'Pausado', className: 'bg-[#fef3c7] text-[#92400e] border border-[#fde68a]' };

  return (
    <section className="bg-white border border-[#d9d9de]/80 rounded-[16px] shadow-clerk-card p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[#131316] text-[#5de3ff] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[#131316] tracking-[-0.015em]">
                Alertas automáticas por Telegram
              </h3>
              <span
                className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
            </div>
            <p className="text-xs text-[#5e5f6e] mt-1 leading-relaxed">
              Recibe cada nuevo pedido y confirmación de pago directamente en tu Telegram, sin necesidad de tener la tienda ni el panel abiertos.
            </p>
          </div>
        </div>

        {!loading && (
          <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0 self-start">
            <span className="text-xs font-medium text-[#5e5f6e]">
              {enabled ? 'Activado' : 'Pausado'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled((v) => !v)}
              className={`w-10 h-6 rounded-full transition-colors relative cursor-pointer ${
                enabled ? 'bg-[#6c47ff]' : 'bg-[#d9d9de]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                  enabled ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        )}
      </div>

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#5e5f6e]">
          <Loader2 className="w-4 h-4 animate-spin text-[#6c47ff]" />
          <span>Cargando estado del bot...</span>
        </div>
      ) : (
        <div className="space-y-4">
          {!keyAvailable && (
            <div className="flex items-start gap-2.5 text-xs text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded-[10px] px-3.5 py-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Falta configurar una clave secreta de servidor (<code className="font-mono">STRIPE_SECRET_KEY</code> o <code className="font-mono">TELEGRAM_CONFIG_KEY</code>) en tus Variables de Entorno para cifrar el token del bot.
              </span>
            </div>
          )}

          {keyAvailable && !usingDedicatedKey && (
            <div className="flex items-start gap-2.5 text-xs text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded-[10px] px-3.5 py-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Recomendación de seguridad:</strong> actualmente el token de Telegram se cifra usando tu clave de Stripe. Define una variable dedicada <code className="font-mono">TELEGRAM_CONFIG_KEY</code> antes de cambiar Stripe de modo pruebas (<code className="font-mono">sk_test_</code>) a producción (<code className="font-mono">sk_live_</code>) para no tener que volver a guardar el bot ni perder los canales de colaboradores.
              </span>
            </div>
          )}

          {decryptionFailed && (
            <div className="flex items-start gap-2.5 text-xs text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded-[10px] px-3.5 py-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                La clave del servidor cambió desde la última vez que guardaste tu bot. Vuelve a escribir tu Token y Chat ID y guarda de nuevo.
              </span>
            </div>
          )}

          {feedback && (
            <div
              className={`flex items-start gap-2.5 text-xs rounded-[10px] px-3.5 py-3 border ${
                feedback.type === 'success'
                  ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
                  : 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="telegram-bot-token"
                  className="block text-xs font-medium text-[#131316]"
                >
                  Token del Bot (@BotFather) {!configured && '*'}
                </label>
                {configured && tokenHint && (
                  <span className="text-[11px] font-mono text-[#047857]">
                    Guardado: {tokenHint}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="telegram-bot-token"
                  type={showToken ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={botTokenInput}
                  onChange={(e) => setBotTokenInput(e.target.value)}
                  placeholder={
                    configured
                      ? 'Dejar vacío para conservar el token actual'
                      : '123456789:AAHxxxxxxxxxxxxxxxxxxxx'
                  }
                  className="w-full pl-3 pr-10 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#747686] hover:text-[#131316] cursor-pointer"
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="telegram-chat-id"
                className="block text-xs font-medium text-[#131316] mb-1"
              >
                ID de Contacto o Grupo (Chat ID) *
              </label>
              <input
                id="telegram-chat-id"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={chatIdInput}
                onChange={(e) =>
                  setChatIdInput(e.target.value.replace(/[^0-9-]/g, '').slice(0, 20))
                }
                placeholder="Ej. 123456789 o -1001234567890"
                className="w-full px-3 py-2 bg-[#f7f7f8] border border-[#d9d9de] rounded-[6px] font-mono text-base sm:text-sm text-[#131316] placeholder:text-[#9394a1] focus:outline-none focus:border-[#6c47ff] focus:ring-2 focus:ring-[#6c47ff]/20 focus:bg-white transition-colors"
              />
            </div>
          </div>

          {/* Notification Triggers */}
          <div className="bg-[#f7f7f8] border border-[#eeeef0] rounded-[10px] p-3.5 space-y-2.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#747686]">
              ¿Cuándo enviar alerta?
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={notifyOnCheckout}
                onChange={(e) => setNotifyOnCheckout(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-[#6c47ff]"
              />
              <span className="text-xs text-[#131316]">
                <strong>Al registrar un pedido (Checkout)</strong> — te llega al instante con nombre, teléfono, dirección, productos, cupón y total.
              </span>
            </label>
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={notifyOnPaid}
                onChange={(e) => setNotifyOnPaid(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-[#6c47ff]"
              />
              <span className="text-xs text-[#131316]">
                <strong>Al confirmarse el pago o ficha OXXO</strong> — aviso adicional cuando Stripe acredita el cobro o genera la ficha.
              </span>
            </label>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[#747686]">
            <ShieldCheck className="w-4 h-4 text-[#6c47ff] shrink-0 mt-0.5" />
            <span>
              Tu token se cifra en el servidor antes de guardarse y nunca se expone en la tienda pública. Antes de enviar tu primera prueba, asegúrate de abrir tu bot en Telegram y presionar <strong>Iniciar (/start)</strong>.
            </span>
          </div>

          {/* Actions Row */}
          <div className="pt-2 border-t border-[#eeeef0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving || !keyAvailable}
                onClick={handleSave}
                className="min-h-[38px] px-4 py-2 bg-[#6c47ff] hover:bg-[#5b38eb] text-white text-xs font-medium rounded-[6px] shadow-clerk-violet inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{saving ? 'Guardando...' : 'Guardar Telegram'}</span>
              </button>

              <button
                type="button"
                disabled={testing || (!configured && (!botTokenInput.trim() || !chatIdInput.trim()))}
                onClick={handleSendTest}
                className="min-h-[38px] px-3.5 py-2 bg-white border border-[#d9d9de] hover:bg-[#f7f7f8] text-[#131316] text-xs font-medium rounded-[6px] shadow-clerk-outline inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6c47ff]" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#6c47ff]" />
                )}
                <span>{testing ? 'Enviando...' : 'Enviar prueba'}</span>
              </button>
            </div>

            {configured && source === 'firestore' && (
              <div className="flex items-center gap-1.5">
                {confirmDelete ? (
                  <>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDelete}
                      className="px-3 py-1.5 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-medium rounded-[6px] cursor-pointer disabled:opacity-50"
                    >
                      {deleting ? 'Eliminando...' : 'Confirmar eliminar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-1.5 text-xs text-[#5e5f6e] hover:text-[#131316] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="px-2.5 py-1.5 text-xs text-[#747686] hover:text-[#dc2626] hover:bg-[#fef2f2] rounded-[6px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Desconectar bot</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
