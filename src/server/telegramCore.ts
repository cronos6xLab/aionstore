import crypto from 'crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { formatMXN } from '../lib/pricing.ts';
import type { CartItem, CustomerCheckoutInput, PaymentStatus } from '../types.ts';
import { getServiceAccountAccessToken } from './firestoreAdminSync.ts';

const BOOTSTRAPPED_ADMIN_EMAIL = 'cronos6xlab@gmail.com';
const BOT_TOKEN_REGEX = /^[0-9]{6,15}:[A-Za-z0-9_-]{20,80}$/;
const CHAT_ID_REGEX = /^-?[0-9]{5,20}$/;

export interface TelegramApiResult {
  status: number;
  body: Record<string, unknown>;
}

interface StoredTelegramEnvelope {
  enabled: boolean;
  notifyOnCheckout: boolean;
  notifyOnPaid: boolean;
  tokenHint: string;
  chatIdHint: string;
  iv: string;
  tag: string;
  data: string;
}

interface DecryptedTelegramCredentials {
  botToken: string;
  chatId: string;
}

interface ResolvedTelegramConfig {
  source: 'firestore' | 'env' | 'none';
  enabled: boolean;
  notifyOnCheckout: boolean;
  notifyOnPaid: boolean;
  botToken: string;
  chatId: string;
  tokenHint: string;
  chatIdHint: string;
  decryptionFailed?: boolean;
}

// Bounded in-memory set to prevent duplicate payment notifications on page reload
const notifiedPaymentEvents = new Set<string>();
const MAX_DEDUP_ENTRIES = 500;

function markPaymentEventNotified(key: string): boolean {
  if (notifiedPaymentEvents.has(key)) return false;
  if (notifiedPaymentEvents.size >= MAX_DEDUP_ENTRIES) {
    const first = notifiedPaymentEvents.values().next().value;
    if (first) notifiedPaymentEvents.delete(first);
  }
  notifiedPaymentEvents.add(key);
  return true;
}

function deriveEnvelopeKey(rawSecret: string): Buffer {
  return crypto
    .createHash('sha256')
    .update(`aion-telegram-envelope-v1:${rawSecret}`)
    .digest();
}

function getEnvelopeSecretKey(): Buffer | null {
  const raw = (process.env.TELEGRAM_CONFIG_KEY || process.env.STRIPE_SECRET_KEY || '').trim();
  if (!raw) return null;
  return deriveEnvelopeKey(raw);
}

function getDecryptionCandidateKeys(): Buffer[] {
  const keys: Buffer[] = [];
  const dedicated = (process.env.TELEGRAM_CONFIG_KEY || '').trim();
  const stripe = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (dedicated) keys.push(deriveEnvelopeKey(dedicated));
  if (stripe && stripe !== dedicated) keys.push(deriveEnvelopeKey(stripe));
  return keys;
}

function encryptCredentials(creds: DecryptedTelegramCredentials): {
  iv: string;
  tag: string;
  data: string;
} | null {
  const key = getEnvelopeSecretKey();
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify({
    botToken: creds.botToken,
    chatId: creds.chatId,
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptCredentials(envelope: {
  iv: string;
  tag: string;
  data: string;
}): DecryptedTelegramCredentials | null {
  const candidateKeys = getDecryptionCandidateKeys();
  if (candidateKeys.length === 0) return null;

  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const data = Buffer.from(envelope.data, 'base64');

  for (const key of candidateKeys) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
      const parsed = JSON.parse(decrypted) as Partial<DecryptedTelegramCredentials>;
      if (
        typeof parsed.botToken === 'string' &&
        typeof parsed.chatId === 'string' &&
        BOT_TOKEN_REGEX.test(parsed.botToken) &&
        CHAT_ID_REGEX.test(parsed.chatId)
      ) {
        return { botToken: parsed.botToken, chatId: parsed.chatId };
      }
    } catch {
      // Try next candidate key
    }
  }
  return null;
}

function maskToken(token: string): string {
  const colonIdx = token.indexOf(':');
  const prefix = colonIdx > 0 ? token.slice(0, Math.min(4, colonIdx)) : token.slice(0, 4);
  const suffix = token.slice(-4);
  return `${prefix}••••${suffix}`.slice(0, 32);
}

function maskChatId(chatId: string): string {
  if (chatId.length <= 4) return '••••';
  return `•••${chatId.slice(-4)}`.slice(0, 32);
}

function escapeTelegramHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return direct[0] || '';
  return direct || '';
}

export async function verifyFirebaseAdminToken(
  headers: Record<string, string | string[] | undefined>
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = getHeaderValue(headers, 'authorization').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return { ok: false, status: 401, error: 'Se requiere sesión de administrador válida.' };
  }
  const idToken = authHeader.slice(7).trim();
  if (idToken.length < 50 || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Token de sesión inválido.' };
  }

  const apiKey = firebaseConfig.apiKey;
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Configuración de Firebase incompleta en el servidor.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    const uid = user?.localId || '';
    const email = (user?.email || '').toLowerCase();
    const emailVerified = Boolean(user?.emailVerified);

    if (!uid || !email || !emailVerified) {
      return { ok: false, status: 403, error: 'Cuenta de administrador no verificada.' };
    }

    if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
      return { ok: true, uid, email };
    }

    // Check /admins/{uid} using the caller's own Firebase ID token
    const projectId = firebaseConfig.projectId;
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(uid)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: controller.signal,
      }
    );
    if (adminResp.ok) {
      return { ok: true, uid, email };
    }

    return { ok: false, status: 403, error: 'No tienes permisos de administrador.' };
  } catch {
    return { ok: false, status: 502, error: 'No se pudo verificar la sesión con Firebase.' };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchStoredTelegramEnvelope(): Promise<StoredTelegramEnvelope | null> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/telegramConfig/default`;

  const serviceAuth = await getServiceAccountAccessToken();
  const url = serviceAuth.token
    ? baseDocUrl
    : `${baseDocUrl}?key=${encodeURIComponent(apiKey)}`;
  const reqHeaders: Record<string, string> = serviceAuth.token
    ? { Authorization: `Bearer ${serviceAuth.token}` }
    : {};

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const resp = await fetch(url, { headers: reqHeaders, signal: controller.signal });
    if (!resp.ok) return null;
    const raw = (await resp.json()) as {
      fields?: Record<
        string,
        { stringValue?: string; booleanValue?: boolean }
      >;
    };
    const f = raw.fields;
    if (!f) return null;
    const iv = f.iv?.stringValue || '';
    const tag = f.tag?.stringValue || '';
    const data = f.data?.stringValue || '';
    if (!iv || !tag || !data) return null;
    return {
      enabled: Boolean(f.enabled?.booleanValue),
      notifyOnCheckout: Boolean(f.notifyOnCheckout?.booleanValue),
      notifyOnPaid: Boolean(f.notifyOnPaid?.booleanValue),
      tokenHint: f.tokenHint?.stringValue || '',
      chatIdHint: f.chatIdHint?.stringValue || '',
      iv,
      tag,
      data,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function resolveActiveTelegramConfig(): Promise<ResolvedTelegramConfig> {
  const envelope = await fetchStoredTelegramEnvelope();
  if (envelope) {
    const decrypted = decryptCredentials({
      iv: envelope.iv,
      tag: envelope.tag,
      data: envelope.data,
    });
    if (decrypted) {
      return {
        source: 'firestore',
        enabled: envelope.enabled,
        notifyOnCheckout: envelope.notifyOnCheckout,
        notifyOnPaid: envelope.notifyOnPaid,
        botToken: decrypted.botToken,
        chatId: decrypted.chatId,
        tokenHint: envelope.tokenHint,
        chatIdHint: envelope.chatIdHint,
      };
    }
    return {
      source: 'firestore',
      enabled: envelope.enabled,
      notifyOnCheckout: envelope.notifyOnCheckout,
      notifyOnPaid: envelope.notifyOnPaid,
      botToken: '',
      chatId: '',
      tokenHint: envelope.tokenHint,
      chatIdHint: envelope.chatIdHint,
      decryptionFailed: true,
    };
  }

  // Optional fallback via server-side environment variables
  const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const envChat = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (BOT_TOKEN_REGEX.test(envToken) && CHAT_ID_REGEX.test(envChat)) {
    return {
      source: 'env',
      enabled: true,
      notifyOnCheckout: true,
      notifyOnPaid: true,
      botToken: envToken,
      chatId: envChat,
      tokenHint: maskToken(envToken),
      chatIdHint: maskChatId(envChat),
    };
  }

  return {
    source: 'none',
    enabled: false,
    notifyOnCheckout: true,
    notifyOnPaid: true,
    botToken: '',
    chatId: '',
    tokenHint: '',
    chatIdHint: '',
  };
}

async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!BOT_TOKEN_REGEX.test(botToken) || !CHAT_ID_REGEX.test(chatId)) {
    return { ok: false, error: 'Token del bot o ID de chat con formato inválido.' };
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlText.slice(0, 4000),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });

    const data = (await resp.json().catch(() => null)) as
      | { ok?: boolean; description?: string; error_code?: number }
      | null;

    if (resp.ok && data?.ok) {
      return { ok: true };
    }

    const desc = (data?.description || '').toLowerCase();
    if (resp.status === 401 || desc.includes('unauthorized') || desc.includes('not found')) {
      return {
        ok: false,
        error: 'Telegram rechazó el Token del bot. Verifica que lo hayas copiado completo desde @BotFather.',
      };
    }
    if (
      resp.status === 403 ||
      desc.includes('chat not found') ||
      desc.includes("can't initiate conversation") ||
      desc.includes('blocked by the user')
    ) {
      return {
        ok: false,
        error:
          'El bot no pudo enviar mensaje a ese ID. Abre tu bot en Telegram, presiona Iniciar (/start) y verifica tu ID de contacto.',
      };
    }

    return {
      ok: false,
      error: data?.description
        ? `Telegram respondió: ${data.description}`
        : `No se pudo enviar el mensaje a Telegram (HTTP ${resp.status}).`,
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo conectar con los servidores de Telegram. Inténtalo nuevamente.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// ADMIN API HANDLERS (Protected by Firebase Admin ID Token)
// ============================================================================
export async function handleGetTelegramConfig(
  headers: Record<string, string | string[] | undefined>
): Promise<TelegramApiResult> {
  const authCheck = await verifyFirebaseAdminToken(headers);
  if (!authCheck.ok) {
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  const keyAvailable = Boolean(getEnvelopeSecretKey());
  const usingDedicatedKey = Boolean((process.env.TELEGRAM_CONFIG_KEY || '').trim());
  const resolved = await resolveActiveTelegramConfig();

  return {
    status: 200,
    body: {
      configured: resolved.source !== 'none' && Boolean(resolved.botToken && resolved.chatId),
      source: resolved.source,
      enabled: resolved.enabled,
      notifyOnCheckout: resolved.notifyOnCheckout,
      notifyOnPaid: resolved.notifyOnPaid,
      chatId: resolved.chatId,
      tokenHint: resolved.tokenHint,
      chatIdHint: resolved.chatIdHint,
      keyAvailable,
      usingDedicatedKey,
      decryptionFailed: Boolean(resolved.decryptionFailed),
    },
  };
}

export async function handleEncryptTelegramConfig(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>
): Promise<TelegramApiResult> {
  const authCheck = await verifyFirebaseAdminToken(headers);
  if (!authCheck.ok) {
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  if (!getEnvelopeSecretKey()) {
    return {
      status: 503,
      body: {
        error:
          'Falta una clave de servidor (STRIPE_SECRET_KEY o TELEGRAM_CONFIG_KEY) en Variables de Entorno para proteger el token de Telegram.',
      },
    };
  }

  const rawToken = String(body?.botToken ?? '').trim();
  const rawChatId = String(body?.chatId ?? '').trim();
  const enabled = Boolean(body?.enabled);
  const notifyOnCheckout = body?.notifyOnCheckout !== false;
  const notifyOnPaid = body?.notifyOnPaid !== false;

  if (!CHAT_ID_REGEX.test(rawChatId)) {
    return {
      status: 400,
      body: {
        error: 'El ID de contacto / chat debe ser numérico (ej. 123456789 o -1001234567890).',
      },
    };
  }

  let effectiveToken = rawToken;
  if (!effectiveToken) {
    const existing = await resolveActiveTelegramConfig();
    if (existing.botToken && BOT_TOKEN_REGEX.test(existing.botToken)) {
      effectiveToken = existing.botToken;
    } else {
      return {
        status: 400,
        body: {
          error: 'Ingresa el Token de tu bot de Telegram (formato 123456789:ABCdef...).',
        },
      };
    }
  } else if (!BOT_TOKEN_REGEX.test(effectiveToken)) {
    return {
      status: 400,
      body: {
        error: 'El Token del bot no tiene un formato válido de @BotFather (ej. 123456789:AAH...).',
      },
    };
  }

  const encrypted = encryptCredentials({
    botToken: effectiveToken,
    chatId: rawChatId,
  });

  if (!encrypted) {
    return {
      status: 500,
      body: { error: 'No se pudo cifrar la configuración de Telegram en el servidor.' },
    };
  }

  return {
    status: 200,
    body: {
      envelope: {
        enabled,
        notifyOnCheckout,
        notifyOnPaid,
        tokenHint: maskToken(effectiveToken),
        chatIdHint: maskChatId(rawChatId),
        iv: encrypted.iv,
        tag: encrypted.tag,
        data: encrypted.data,
      },
    },
  };
}

export async function handleTestTelegramNotification(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>
): Promise<TelegramApiResult> {
  const authCheck = await verifyFirebaseAdminToken(headers);
  if (!authCheck.ok) {
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  const inputToken = String(body?.botToken ?? '').trim();
  const inputChatId = String(body?.chatId ?? '').trim();

  let botToken = inputToken;
  let chatId = inputChatId;

  if (!botToken || !chatId) {
    const saved = await resolveActiveTelegramConfig();
    if (!botToken) botToken = saved.botToken;
    if (!chatId) chatId = saved.chatId;
  }

  if (!BOT_TOKEN_REGEX.test(botToken)) {
    return {
      status: 400,
      body: { error: 'Ingresa un Token de bot válido para enviar la prueba.' },
    };
  }
  if (!CHAT_ID_REGEX.test(chatId)) {
    return {
      status: 400,
      body: { error: 'Ingresa un ID de contacto / chat numérico válido para enviar la prueba.' },
    };
  }

  const nowMx = new Date().toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const testMessage = [
    '🔔 <b>CONEXIÓN EXITOSA — AION PARFUM</b>',
    '',
    'Tu bot de Telegram quedó vinculado correctamente.',
    'Recibirás alertas automáticas aquí cada vez que entre un pedido, sin necesidad de tener la tienda abierta.',
    '',
    `🕒 <i>${escapeTelegramHtml(nowMx)}</i>`,
  ].join('\n');

  const sendResult = await sendTelegramMessage(botToken, chatId, testMessage);
  if (!sendResult.ok) {
    return { status: 400, body: { error: sendResult.error } };
  }

  return {
    status: 200,
    body: { ok: true, message: 'Mensaje de prueba enviado a tu Telegram.' },
  };
}

// ============================================================================
// AUTOMATIC SERVER-SIDE ORDER NOTIFICATIONS
// ============================================================================
function formatItemsForTelegram(items: CartItem[]): string {
  const lines: string[] = [];
  for (const item of items.slice(0, 20)) {
    if (item.type === 'individual') {
      lines.push(
        `• <b>${item.quantity}× [${escapeTelegramHtml(item.aromaCodigo)}] ${escapeTelegramHtml(
          item.aromaNombre
        )}</b> (${escapeTelegramHtml(item.size)} · ${escapeTelegramHtml(
          item.concentrationLabel
        )} · ${escapeTelegramHtml(item.modelName)}${
          item.withFeromonas ? ' · +Feromonas' : ''
        }) — ${escapeTelegramHtml(formatMXN(item.total))}`
      );
    } else if (item.type === 'promo') {
      const aromaList = item.aromas
        .map(
          (a) =>
            `${a.quantity}× ${a.nombre}${a.withFeromonas ? ' (+Fero)' : ''}`
        )
        .join(', ');
      lines.push(
        `• <b>Paquete ${item.required}×${item.payFor} (${escapeTelegramHtml(
          item.volume
        )} · ${escapeTelegramHtml(item.concentrationLabel)} · ${escapeTelegramHtml(
          item.modelName
        )})</b> — ${escapeTelegramHtml(formatMXN(item.total))}\n  <i>Aromas: ${escapeTelegramHtml(
          aromaList
        )}</i>`
      );
    } else if (item.type === 'bodycare') {
      lines.push(
        `• <b>${item.quantity}× ${escapeTelegramHtml(
          item.productName
        )}</b> (Aroma: ${escapeTelegramHtml(item.aromaNombre)}) — ${escapeTelegramHtml(
          formatMXN(item.total)
        )}`
      );
    }
  }
  return lines.join('\n');
}

export async function sendTelegramOrderCreatedNotification(params: {
  folio: string;
  customer: CustomerCheckoutInput;
  items: CartItem[];
  subtotal: number;
  discount: number;
  couponCode: string;
  shippingCost: number;
  freeShipping: boolean;
  total: number;
}): Promise<void> {
  try {
    const cfg = await resolveActiveTelegramConfig();
    if (!cfg.enabled || !cfg.notifyOnCheckout || !cfg.botToken || !cfg.chatId) {
      return;
    }

    const nowMx = new Date().toLocaleString('es-MX', {
      timeZone: 'America/Mexico_City',
      dateStyle: 'short',
      timeStyle: 'short',
    });

    const lines = [
      '🛍️ <b>NUEVO PEDIDO — AION PARFUM</b>',
      `📄 Folio: <code>${escapeTelegramHtml(params.folio)}</code>`,
      `🕒 ${escapeTelegramHtml(nowMx)}`,
      '',
      '👤 <b>Cliente</b>',
      `• Nombre: ${escapeTelegramHtml(params.customer.customerName)}`,
      `• Tel/WhatsApp: <code>${escapeTelegramHtml(params.customer.customerPhone)}</code>`,
      `• Correo: ${escapeTelegramHtml(params.customer.customerEmail)}`,
      `• Envío: ${escapeTelegramHtml(params.customer.customerAddress)}`,
    ];

    if (params.customer.customerNotes) {
      lines.push(`• Notas: ${escapeTelegramHtml(params.customer.customerNotes)}`);
    }

    lines.push('', '🧴 <b>Productos</b>', formatItemsForTelegram(params.items), '');
    lines.push('💳 <b>Resumen</b>');
    lines.push(`• Subtotal: ${escapeTelegramHtml(formatMXN(params.subtotal))}`);
    if (params.discount > 0 && params.couponCode) {
      lines.push(
        `• Cupón <code>${escapeTelegramHtml(params.couponCode)}</code>: -${escapeTelegramHtml(
          formatMXN(params.discount)
        )}`
      );
    }
    lines.push(
      `• Envío: ${
        params.freeShipping ? 'GRATIS' : escapeTelegramHtml(formatMXN(params.shippingCost))
      }`
    );
    lines.push(`• <b>TOTAL: ${escapeTelegramHtml(formatMXN(params.total))} MXN</b>`);
    lines.push('• Estado: <i>Checkout iniciado (Stripe)</i>');

    await sendTelegramMessage(cfg.botToken, cfg.chatId, lines.join('\n'));
  } catch (err) {
    console.warn('Telegram order notification skipped:', err instanceof Error ? err.message : 'err');
  }
}

export async function sendTelegramPaymentStatusNotification(params: {
  sessionId: string;
  folio: string;
  paymentStatus: PaymentStatus;
  amountTotal: number;
  currency: string;
  customerName: string;
  customerPhone?: string;
  couponCode?: string;
  shippingAddress: string;
}): Promise<void> {
  try {
    if (params.paymentStatus !== 'pagado' && params.paymentStatus !== 'oxxo_pendiente') {
      return;
    }

    const dedupKey = `${params.sessionId}:${params.paymentStatus}`;
    if (!markPaymentEventNotified(dedupKey)) {
      return;
    }

    const cfg = await resolveActiveTelegramConfig();
    if (!cfg.enabled || !cfg.notifyOnPaid || !cfg.botToken || !cfg.chatId) {
      return;
    }

    const isPaid = params.paymentStatus === 'pagado';
    const header = isPaid
      ? '✅ <b>PAGO CONFIRMADO — AION PARFUM</b>'
      : '🧾 <b>FICHA OXXO GENERADA — AION PARFUM</b>';

    const lines = [
      header,
      `📄 Folio: <code>${escapeTelegramHtml(params.folio || 'Sin folio')}</code>`,
      `💰 Monto: <b>${escapeTelegramHtml(formatMXN(params.amountTotal))} ${escapeTelegramHtml(
        params.currency || 'MXN'
      )}</b>`,
    ];

    if (params.customerName) {
      lines.push(`👤 Cliente: ${escapeTelegramHtml(params.customerName)}`);
    }
    if (params.customerPhone) {
      lines.push(`📱 Tel/WhatsApp: <code>${escapeTelegramHtml(params.customerPhone)}</code>`);
    }
    if (params.couponCode) {
      lines.push(`🏷️ Cupón usado: <code>${escapeTelegramHtml(params.couponCode)}</code>`);
    }
    if (params.shippingAddress) {
      lines.push(`📍 Envío: ${escapeTelegramHtml(params.shippingAddress)}`);
    }
    lines.push(
      '',
      isPaid
        ? '✨ El pago ya fue cobrado en Stripe. Listo para preparar y enviar.'
        : '⏳ El cliente generó ficha OXXO; pendiente de acreditarse en Stripe.'
    );

    await sendTelegramMessage(cfg.botToken, cfg.chatId, lines.join('\n'));
  } catch (err) {
    console.warn(
      'Telegram payment notification skipped:',
      err instanceof Error ? err.message : 'err'
    );
  }
}
