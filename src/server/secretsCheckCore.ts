import crypto from 'crypto';
import Stripe from 'stripe';
import { testFirestoreServiceAccountConnection } from './firestoreAdminSync.ts';
import {
  resolveActiveTelegramConfig,
  verifyFirebaseAdminToken,
} from './telegramCore.ts';

export interface SecretCheckItem {
  key:
    | 'STRIPE_SECRET_KEY'
    | 'STRIPE_WEBHOOK_SECRET'
    | 'TELEGRAM_CONFIG_KEY'
    | 'FIREBASE_SERVICE_ACCOUNT_JSON';
  label: string;
  configured: boolean;
  ok: boolean;
  optional?: boolean;
  badge: string;
  message: string;
}

export interface SecretsCheckResult {
  status: number;
  body: Record<string, unknown>;
}

async function checkStripeSecretKey(): Promise<SecretCheckItem> {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!key) {
    return {
      key: 'STRIPE_SECRET_KEY',
      label: 'Stripe API (Pagos en línea)',
      configured: false,
      ok: false,
      badge: 'Faltante',
      message: 'No está configurado STRIPE_SECRET_KEY en las variables de entorno.',
    };
  }
  const mode = key.startsWith('sk_live_')
    ? 'Producción (Live)'
    : key.startsWith('sk_test_')
    ? 'Pruebas (Test)'
    : 'Formato desconocido';

  try {
    const stripe = new Stripe(key);
    const bal = await stripe.balance.retrieve();
    return {
      key: 'STRIPE_SECRET_KEY',
      label: 'Stripe API (Pagos en línea)',
      configured: true,
      ok: true,
      badge: bal.livemode ? 'Live · Activo' : 'Test · Activo',
      message: `Conexión verificada correctamente con Stripe en modo ${mode}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error de autenticación con Stripe.';
    return {
      key: 'STRIPE_SECRET_KEY',
      label: 'Stripe API (Pagos en línea)',
      configured: true,
      ok: false,
      badge: 'Inválida',
      message: `Stripe rechazó la llave: ${msg.slice(0, 140)}`,
    };
  }
}

function checkStripeWebhookSecret(): SecretCheckItem {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      key: 'STRIPE_WEBHOOK_SECRET',
      label: 'Stripe Webhook (Confirmación automática)',
      configured: false,
      ok: false,
      optional: true,
      badge: 'No configurado',
      message:
        'Aún no está configurado. Recuerda crear el endpoint /api/stripe/webhook en Stripe y pegar el secreto whsec_...',
    };
  }
  if (!secret.startsWith('whsec_') || secret.length < 20) {
    return {
      key: 'STRIPE_WEBHOOK_SECRET',
      label: 'Stripe Webhook (Confirmación automática)',
      configured: true,
      ok: false,
      badge: 'Formato inválido',
      message: 'El secreto debe comenzar con whsec_ (cópialo desde Webhooks en el panel de Stripe).',
    };
  }
  try {
    const stripe = new Stripe((process.env.STRIPE_SECRET_KEY || 'sk_test_dummy').trim());
    const payload = JSON.stringify({ id: 'evt_health_check', type: 'checkout.session.completed' });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const event = stripe.webhooks.constructEvent(payload, header, secret);
    if (event.id === 'evt_health_check') {
      return {
        key: 'STRIPE_WEBHOOK_SECRET',
        label: 'Stripe Webhook (Confirmación automática)',
        configured: true,
        ok: true,
        badge: 'Válido',
        message:
          'Formato whsec_ y verificación criptográfica de firma funcionando correctamente.',
      };
    }
  } catch {
    // Fall through to error return
  }
  return {
    key: 'STRIPE_WEBHOOK_SECRET',
    label: 'Stripe Webhook (Confirmación automática)',
    configured: true,
    ok: false,
    badge: 'Error de firma',
    message: 'No se pudo validar la firma criptográfica con STRIPE_WEBHOOK_SECRET.',
  };
}

async function checkTelegramConfigKey(): Promise<SecretCheckItem> {
  const dedicated = (process.env.TELEGRAM_CONFIG_KEY || '').trim();
  const fallbackStripe = (process.env.STRIPE_SECRET_KEY || '').trim();

  if (!dedicated) {
    return {
      key: 'TELEGRAM_CONFIG_KEY',
      label: 'Clave dedicada (Telegram y Colaboradores)',
      configured: false,
      ok: false,
      optional: true,
      badge: fallbackStripe ? 'Usando respaldo' : 'Faltante',
      message: fallbackStripe
        ? 'Actualmente usa STRIPE_SECRET_KEY como respaldo. Agrega una clave aleatoria dedicada (24+ caracteres) en TELEGRAM_CONFIG_KEY.'
        : 'No hay clave de cifrado configurada en el servidor.',
    };
  }

  if (dedicated.length < 24 || /^[0-9]+$/.test(dedicated)) {
    return {
      key: 'TELEGRAM_CONFIG_KEY',
      label: 'Clave dedicada (Telegram y Colaboradores)',
      configured: true,
      ok: false,
      badge: 'Clave débil',
      message:
        'Tu clave actual es corta o solo numérica y podría adivinarse por fuerza bruta. Cámbiala en Vercel por una clave aleatoria de al menos 32 caracteres (letras, números y símbolos) y vuelve a guardar tu bot de Telegram.',
    };
  }

  try {
    const key = crypto.createHash('sha256').update(dedicated).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update('ok', 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    if (dec !== 'ok') throw new Error('crypto mismatch');
  } catch {
    return {
      key: 'TELEGRAM_CONFIG_KEY',
      label: 'Clave dedicada (Telegram y Colaboradores)',
      configured: true,
      ok: false,
      badge: 'Error interno',
      message: 'Falló la autoprueba de cifrado AES-256-GCM.',
    };
  }

  const tgState = await resolveActiveTelegramConfig();
  if (tgState.decryptionFailed) {
    return {
      key: 'TELEGRAM_CONFIG_KEY',
      label: 'Clave dedicada (Telegram y Colaboradores)',
      configured: true,
      ok: false,
      badge: 'Re-guardar bot',
      message:
        'La clave dedicada funciona, pero el bot guardado anteriormente no pudo descifrarse. Vuelve a guardar tu Token de Telegram arriba.',
    };
  }

  return {
    key: 'TELEGRAM_CONFIG_KEY',
    label: 'Clave dedicada (Telegram y Colaboradores)',
    configured: true,
    ok: true,
    badge: 'Activa',
    message:
      tgState.source !== 'none'
        ? 'Clave dedicada activa y cifrado verificado. Tu bot de Telegram es legible y funcional.'
        : 'Clave dedicada activa y cifrado AES-256-GCM verificado para Telegram y canales de colaboradores.',
  };
}

export async function handleAdminSecretsCheck(
  headers: Record<string, string | string[] | undefined>
): Promise<SecretsCheckResult> {
  const authCheck = await verifyFirebaseAdminToken(headers);
  if (!authCheck.ok) {
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  const [stripeCheck, telegramKeyCheck, firebaseCheck] = await Promise.all([
    checkStripeSecretKey(),
    checkTelegramConfigKey(),
    testFirestoreServiceAccountConnection(),
  ]);

  const webhookCheck = checkStripeWebhookSecret();

  const firebaseItem: SecretCheckItem = {
    key: 'FIREBASE_SERVICE_ACCOUNT_JSON',
    label: 'Firestore en Servidor (Sync de Webhook)',
    configured: firebaseCheck.configured,
    ok: firebaseCheck.ok,
    optional: true,
    badge: !firebaseCheck.configured
      ? 'No configurado'
      : firebaseCheck.ok
      ? 'Conectado'
      : 'Error',
    message: firebaseCheck.message,
  };

  const checks: SecretCheckItem[] = [
    stripeCheck,
    webhookCheck,
    telegramKeyCheck,
    firebaseItem,
  ];

  return {
    status: 200,
    body: {
      checkedAt: new Date().toISOString(),
      allOk: checks.every((c) => c.ok),
      checks,
    },
  };
}
