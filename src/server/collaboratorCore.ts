import crypto from 'crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { sanitizeDocId } from '../lib/pricing.ts';
import type { Collaborator, PromoCode } from '../types.ts';
import { checkRateLimit } from './rateLimit.ts';
import { verifyFirebaseAdminToken } from './telegramCore.ts';

export interface CollaboratorApiResult {
  status: number;
  body: Record<string, unknown>;
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
}

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function getChannelSecret(): string | null {
  const raw = (process.env.TELEGRAM_CONFIG_KEY || process.env.STRIPE_SECRET_KEY || '').trim();
  return raw || null;
}

export function deriveCollaboratorChannelId(promoCode: string): string | null {
  const secret = getChannelSecret();
  const cleanCode = sanitizeDocId(promoCode.trim().toUpperCase());
  if (!secret || !cleanCode || cleanCode.length < 2) return null;
  return crypto
    .createHmac('sha256', secret)
    .update(`aion-collab-channel-v1:${cleanCode}`)
    .digest('hex')
    .slice(0, 32)
    .toUpperCase();
}

async function fetchPublicFirestoreDoc(docPath: string): Promise<FirestoreDoc | null> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${docPath}?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    const json = (await resp.json()) as FirestoreDoc;
    return json && json.fields ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function numField(v?: FirestoreValue): number {
  if (!v) return 0;
  if (typeof v.doubleValue === 'number') return v.doubleValue;
  if (typeof v.integerValue === 'string') return Number(v.integerValue) || 0;
  return 0;
}

export async function handleCollaboratorLogin(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>,
  remoteAddr?: string
): Promise<CollaboratorApiResult> {
  const rate = checkRateLimit('collab_login', headers, remoteAddr, 15, 10 * 60 * 1000);
  if (!rate.allowed) {
    return {
      status: 429,
      body: {
        error: `Demasiados intentos de acceso. Intenta nuevamente en ${rate.retryAfterSec} segundos.`,
      },
    };
  }

  const rawCode = String(body?.accessCode ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');

  if (rawCode.length < 6 || rawCode.length > 32) {
    return {
      status: 400,
      body: { error: 'Código de acceso no válido. Verifica los caracteres con tu administrador.' },
    };
  }

  const collabDoc = await fetchPublicFirestoreDoc(`collaborators/${encodeURIComponent(rawCode)}`);
  if (!collabDoc?.fields) {
    return {
      status: 404,
      body: { error: 'Código de acceso no encontrado. Verifica con tu administrador.' },
    };
  }

  const f = collabDoc.fields;
  const collaborator: Collaborator = {
    id: rawCode,
    name: f.name?.stringValue || '',
    promoCode: (f.promoCode?.stringValue || '').toUpperCase(),
    commissionRate: numField(f.commissionRate),
    accessCode: f.accessCode?.stringValue || rawCode,
    active: Boolean(f.active?.booleanValue),
    notes: f.notes?.stringValue || '',
  };

  if (!collaborator.active) {
    return {
      status: 403,
      body: { error: 'Este código de colaborador está pausado. Contacta al administrador.' },
    };
  }

  const channelId = deriveCollaboratorChannelId(collaborator.promoCode);
  if (!channelId) {
    return {
      status: 503,
      body: {
        error:
          'El servidor aún no tiene clave de seguridad configurada (STRIPE_SECRET_KEY o TELEGRAM_CONFIG_KEY) para abrir canales de colaboradores.',
      },
    };
  }

  let linkedPromo: PromoCode | null = null;
  if (collaborator.promoCode) {
    const promoDocId = sanitizeDocId(collaborator.promoCode);
    const promoDoc = await fetchPublicFirestoreDoc(`promoCodes/${encodeURIComponent(promoDocId)}`);
    if (promoDoc?.fields) {
      const pf = promoDoc.fields;
      linkedPromo = {
        id: promoDocId,
        code: (pf.code?.stringValue || collaborator.promoCode).toUpperCase(),
        discount: numField(pf.discount),
        type: pf.type?.stringValue === 'fixed' ? 'fixed' : 'percent',
        description: pf.description?.stringValue || '',
        active: Boolean(pf.active?.booleanValue),
      };
    }
  }

  return {
    status: 200,
    body: {
      collaborator,
      linkedPromo,
      channelId,
    },
  };
}

export async function handleAdminGetCollaboratorChannels(
  body: Record<string, unknown> | undefined,
  headers: Record<string, string | string[] | undefined>
): Promise<CollaboratorApiResult> {
  const authCheck = await verifyFirebaseAdminToken(headers);
  if (!authCheck.ok) {
    return { status: authCheck.status, body: { error: authCheck.error } };
  }

  if (!getChannelSecret()) {
    return {
      status: 503,
      body: {
        error:
          'Configura STRIPE_SECRET_KEY o TELEGRAM_CONFIG_KEY en el servidor para habilitar los canales privados de colaboradores.',
      },
    };
  }

  const rawCodes = Array.isArray(body?.promoCodes) ? body.promoCodes : [];
  const channels: Record<string, string> = {};

  for (const raw of rawCodes.slice(0, 100)) {
    const code = String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (code.length >= 2 && code.length <= 30) {
      const ch = deriveCollaboratorChannelId(code);
      if (ch) channels[code] = ch;
    }
  }

  return {
    status: 200,
    body: { channels },
  };
}
