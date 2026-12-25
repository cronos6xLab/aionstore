import crypto from 'crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import type { OrderStatus, PaymentStatus } from '../types.ts';

interface ServiceAccountCreds {
  project_id?: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function parseServiceAccountFromEnv(): {
  creds: ServiceAccountCreds | null;
  present: boolean;
  error?: string;
} {
  let raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return { creds: null, present: false };
  if (
    (raw.startsWith("'") && raw.endsWith("'")) ||
    (raw.startsWith('"') && raw.endsWith('"') && !raw.startsWith('{"'))
  ) {
    raw = raw.slice(1, -1).trim();
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccountCreds>;
    if (
      typeof parsed.client_email === 'string' &&
      parsed.client_email.includes('@') &&
      typeof parsed.private_key === 'string' &&
      parsed.private_key.includes('PRIVATE KEY')
    ) {
      return {
        present: true,
        creds: {
          project_id: typeof parsed.project_id === 'string' ? parsed.project_id : undefined,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, '\n'),
          token_uri:
            typeof parsed.token_uri === 'string' && parsed.token_uri.startsWith('https://')
              ? parsed.token_uri
              : 'https://oauth2.googleapis.com/token',
        },
      };
    }
    return {
      present: true,
      creds: null,
      error: 'El JSON no contiene client_email o private_key válidos.',
    };
  } catch {
    return {
      present: true,
      creds: null,
      error: 'El valor de FIREBASE_SERVICE_ACCOUNT_JSON no es un JSON válido.',
    };
  }
}

export async function getServiceAccountAccessToken(): Promise<{
  token: string | null;
  error?: string;
}> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAtMs - 60_000) {
    return { token: cachedAccessToken.token };
  }

  const parsed = parseServiceAccountFromEnv();
  if (!parsed.creds) {
    return { token: null, error: parsed.error };
  }
  const creds = parsed.creds;

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  let assertion: string;
  try {
    const signingInput = `${header}.${claimSet}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = base64UrlEncode(signer.sign(creds.private_key));
    assertion = `${signingInput}.${signature}`;
  } catch {
    return {
      token: null,
      error: 'No se pudo firmar con la llave privada (verifica que los saltos de línea \\n estén intactos).',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
      signal: controller.signal,
    });
    const data = (await resp.json().catch(() => null)) as
      | { access_token?: string; expires_in?: number; error_description?: string; error?: string }
      | null;
    if (!resp.ok || !data?.access_token) {
      return {
        token: null,
        error:
          data?.error_description ||
          data?.error ||
          `Google OAuth rechazó la cuenta de servicio (HTTP ${resp.status}).`,
      };
    }
    cachedAccessToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return { token: data.access_token };
  } catch {
    return { token: null, error: 'Error de red al autenticar con Google OAuth.' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function testFirestoreServiceAccountConnection(): Promise<{
  configured: boolean;
  ok: boolean;
  message: string;
}> {
  const parsed = parseServiceAccountFromEnv();
  if (!parsed.present) {
    return {
      configured: false,
      ok: false,
      message:
        'No configurado (opcional). Sin este secreto, el webhook valida el pago y avisa por Telegram, y los pagos se sincronizan al abrir Pedidos.',
    };
  }
  if (!parsed.creds) {
    return {
      configured: true,
      ok: false,
      message: parsed.error || 'Formato de JSON inválido.',
    };
  }

  const expectedProject = firebaseConfig.projectId;
  if (parsed.creds.project_id && expectedProject && parsed.creds.project_id !== expectedProject) {
    return {
      configured: true,
      ok: false,
      message: `La cuenta de servicio pertenece a otro proyecto (${parsed.creds.project_id}), pero la app usa ${expectedProject}.`,
    };
  }

  const tokenResult = await getServiceAccountAccessToken();
  if (!tokenResult.token) {
    return {
      configured: true,
      ok: false,
      message: tokenResult.error || 'No se pudo obtener token de acceso de Google.',
    };
  }

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    expectedProject
  )}/databases/${encodeURIComponent(dbId)}/documents/storeConfig/main`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${tokenResult.token}` },
      signal: controller.signal,
    });
    if (resp.ok || resp.status === 404) {
      return {
        configured: true,
        ok: true,
        message: 'Conectado y autenticado correctamente con tu base de datos Firestore.',
      };
    }
    return {
      configured: true,
      ok: false,
      message: `Firestore rechazó el acceso (HTTP ${resp.status}). Verifica que la cuenta tenga el rol "Cloud Datastore User" o "Firebase Admin".`,
    };
  } catch {
    return {
      configured: true,
      ok: false,
      message: 'No se pudo conectar con Firestore para validar permisos.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function patchFirestoreDoc(
  accessToken: string,
  docPath: string,
  fields: Record<string, { stringValue?: string; timestampValue?: string }>
): Promise<boolean> {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  if (!projectId) return false;

  const maskParams = Object.keys(fields)
    .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
    .join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${docPath}?${maskParams}&currentDocument.exists=true`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
    });
    return resp.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncStripePaymentToFirestore(params: {
  orderId?: string;
  customerAccessCode?: string;
  collabChannelId?: string;
  paymentStatus: PaymentStatus;
  promoteOrderStatus?: OrderStatus;
}): Promise<{ synced: boolean }> {
  const orderId = (params.orderId || '').trim();
  if (!orderId || !/^[a-zA-Z0-9_-]{4,128}$/.test(orderId)) {
    return { synced: false };
  }

  const tokenResult = await getServiceAccountAccessToken();
  const accessToken = tokenResult.token;
  if (!accessToken) {
    return { synced: false };
  }

  const nowIso = new Date().toISOString();
  const orderFields: Record<string, { stringValue?: string; timestampValue?: string }> = {
    paymentStatus: { stringValue: params.paymentStatus },
    updatedAt: { timestampValue: nowIso },
  };
  if (params.promoteOrderStatus) {
    orderFields.status = { stringValue: params.promoteOrderStatus };
  }

  const tasks: Promise<boolean>[] = [
    patchFirestoreDoc(accessToken, `orders/${encodeURIComponent(orderId)}`, orderFields),
  ];

  const accessCode = (params.customerAccessCode || '').trim().toUpperCase();
  if (/^[A-Z0-9_-]{10,32}$/.test(accessCode)) {
    const portalFields: Record<string, { stringValue?: string; timestampValue?: string }> = {
      paymentStatus: { stringValue: params.paymentStatus },
      updatedAt: { timestampValue: nowIso },
    };
    if (params.promoteOrderStatus) {
      portalFields.orderStatus = { stringValue: params.promoteOrderStatus };
    }
    tasks.push(
      patchFirestoreDoc(
        accessToken,
        `customerPortals/${encodeURIComponent(accessCode)}/orders/${encodeURIComponent(orderId)}`,
        portalFields
      )
    );
  }

  const channelId = (params.collabChannelId || '').trim().toUpperCase();
  if (/^[A-Z0-9_-]{24,64}$/.test(channelId)) {
    const collabFields: Record<string, { stringValue?: string; timestampValue?: string }> = {
      paymentStatus: { stringValue: params.paymentStatus },
      updatedAt: { timestampValue: nowIso },
    };
    if (params.promoteOrderStatus) {
      collabFields.orderStatus = { stringValue: params.promoteOrderStatus };
    }
    tasks.push(
      patchFirestoreDoc(
        accessToken,
        `collaboratorChannels/${encodeURIComponent(channelId)}/sales/${encodeURIComponent(orderId)}`,
        collabFields
      )
    );
  }

  const results = await Promise.all(tasks);
  return { synced: results[0] === true };
}
