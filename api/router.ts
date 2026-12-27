import type { IncomingMessage, ServerResponse } from 'http';
import {
  getCatalogCacheDiagnostics,
  handleGetCatalogAromas,
  handleGetCatalogMedia,
  handleInvalidateCatalogCache,
  type AromasSearchParams,
} from '../src/server/catalogCore.ts';
import {
  handleAdminGetCollaboratorChannels,
  handleCollaboratorLogin,
} from '../src/server/collaboratorCore.ts';
import { handleAdminSecretsCheck } from '../src/server/secretsCheckCore.ts';
import {
  handleCreateCheckoutSession,
  handleStripeStatus,
  handleVerifySession,
} from '../src/server/stripeCore.ts';
import {
  handleEncryptTelegramConfig,
  handleGetTelegramConfig,
  handleTestTelegramNotification,
} from '../src/server/telegramCore.ts';
import {
  handleAdminGetTelemetry,
  handleTrackTelemetry,
} from '../src/server/telemetryCore.ts';

type VercelReq = IncomingMessage & {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
};

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

const MAX_JSON_BODY_BYTES = 512 * 1024;

function parseUrl(req: VercelReq): URL {
  try {
    return new URL(req.url || '/api/router', 'http://localhost');
  } catch {
    return new URL('/api/router', 'http://localhost');
  }
}

function resolveRouteKey(req: VercelReq, url: URL): string {
  const scope = (url.searchParams.get('__scope') || '').replace(/^\/+|\/+$/g, '');
  const action = (url.searchParams.get('__action') || '').replace(/^\/+|\/+$/g, '');
  if (scope && action) {
    return `${scope}/${action}`;
  }
  const fromQuery = url.searchParams.get('__route');
  if (fromQuery) {
    return fromQuery.replace(/^\/+|\/+$/g, '');
  }
  const qRoute = req.query?.__route;
  if (typeof qRoute === 'string' && qRoute) {
    return qRoute.replace(/^\/+|\/+$/g, '');
  }
  if (Array.isArray(qRoute) && qRoute.length > 0) {
    return qRoute.join('/').replace(/^\/+|\/+$/g, '');
  }
  const cleanPath = url.pathname.replace(/^\/api\/?/, '').replace(/^\/+|\/+$/g, '');
  return cleanPath;
}

async function parseJsonBody(
  req: VercelReq
): Promise<{ ok: true; body: Record<string, unknown> | undefined } | { ok: false }> {
  if (req.body !== undefined) {
    if (req.body === null || req.body === '') {
      return { ok: true, body: undefined };
    }
    if (typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        return {
          ok: true,
          body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined,
        };
      } catch {
        return { ok: false };
      }
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        const text = req.body.toString('utf8').trim();
        if (!text) return { ok: true, body: undefined };
        const parsed = JSON.parse(text);
        return {
          ok: true,
          body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined,
        };
      } catch {
        return { ok: false };
      }
    }
    if (typeof req.body === 'object') {
      return { ok: true, body: req.body as Record<string, unknown> };
    }
    return { ok: true, body: undefined };
  }

  // Fallback stream read if runtime didn't pre-parse body
  if (req.readableEnded) {
    return { ok: true, body: undefined };
  }
  try {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      total += buf.length;
      if (total > MAX_JSON_BODY_BYTES) {
        return { ok: false };
      }
      chunks.push(buf);
    }
    const text = Buffer.concat(chunks, total).toString('utf8').trim();
    if (!text) return { ok: true, body: undefined };
    const parsed = JSON.parse(text);
    return {
      ok: true,
      body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined,
    };
  } catch {
    return { ok: false };
  }
}

function getAromasParams(url: URL): AromasSearchParams {
  const get = (k: string) => url.searchParams.get(k) ?? undefined;
  return {
    mode: get('mode'),
    q: get('q'),
    familia: get('familia'),
    brand: get('brand'),
    onlyAvailable: get('onlyAvailable'),
    featured: get('featured'),
    includeFacets: get('includeFacets'),
    page: get('page'),
    limit: get('limit'),
  };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const url = parseUrl(req);
  const route = resolveRouteKey(req, url);
  const method = (req.method || 'GET').toUpperCase();
  const remoteAddr = req.socket?.remoteAddress;

  // --- Catalog routes (CDN cacheable on GET) ---
  if (route === 'catalog/aromas') {
    if (method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const result = await handleGetCatalogAromas(req.headers, remoteAddr, getAromasParams(url));
    if (result.cacheControl) {
      res.setHeader('Cache-Control', result.cacheControl);
    }
    res.status(result.status).json(result.body);
    return;
  }

  if (route === 'catalog/media') {
    if (method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const result = await handleGetCatalogMedia(req.headers, remoteAddr);
    if (result.cacheControl) {
      res.setHeader('Cache-Control', result.cacheControl);
    }
    res.status(result.status).json(result.body);
    return;
  }

  // All remaining routes are non-cacheable dynamic endpoints
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (route === 'catalog/invalidate') {
    if (method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
      return;
    }
    const result = await handleInvalidateCatalogCache(parsed.body, req.headers);
    res.status(result.status).json(result.body);
    return;
  }

  // --- Telemetry routes ---
  if (route === 'telemetry/track') {
    if (method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const parsed = await parseJsonBody(req);
    const result = await handleTrackTelemetry(
      parsed.ok ? parsed.body : undefined,
      req.headers,
      remoteAddr
    );
    res.status(result.status).json(result.body);
    return;
  }

  if (route === 'admin/telemetry') {
    if (method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const daysParam = url.searchParams.get('days') ?? undefined;
    const result = await handleAdminGetTelemetry(
      req.headers,
      daysParam,
      getCatalogCacheDiagnostics()
    );
    res.status(result.status).json(result.body);
    return;
  }

  // --- Admin diagnostics ---
  if (route === 'admin/secrets-check') {
    if (method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const result = await handleAdminSecretsCheck(req.headers);
    res.status(result.status).json(result.body);
    return;
  }

  // --- Collaborator routes ---
  if (route === 'collaborator/login') {
    if (method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
      return;
    }
    const result = await handleCollaboratorLogin(parsed.body, req.headers, remoteAddr);
    res.status(result.status).json(result.body);
    return;
  }

  if (route === 'collaborator/channels') {
    if (method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
      return;
    }
    const result = await handleAdminGetCollaboratorChannels(parsed.body, req.headers);
    res.status(result.status).json(result.body);
    return;
  }

  // --- Stripe routes (webhook remains standalone in /api/stripe/webhook.ts) ---
  if (route === 'stripe/status') {
    if (method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const result = handleStripeStatus();
    res.status(result.status).json(result.body);
    return;
  }

  if (route === 'stripe/create-checkout-session') {
    if (method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
      return;
    }
    const result = await handleCreateCheckoutSession(parsed.body, req.headers, remoteAddr);
    res.status(result.status).json(result.body);
    return;
  }

  if (route === 'stripe/verify-session') {
    if (method !== 'GET') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const sessionId = url.searchParams.get('session_id') || '';
    const result = await handleVerifySession(sessionId, req.headers, remoteAddr);
    res.status(result.status).json(result.body);
    return;
  }

  // --- Telegram routes ---
  if (route === 'telegram/config') {
    if (method === 'GET') {
      const result = await handleGetTelegramConfig(req.headers);
      res.status(result.status).json(result.body);
      return;
    }
    if (method === 'POST') {
      const parsed = await parseJsonBody(req);
      if (!parsed.ok) {
        res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
        return;
      }
      const result = await handleEncryptTelegramConfig(parsed.body, req.headers);
      res.status(result.status).json(result.body);
      return;
    }
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  if (route === 'telegram/test') {
    if (method !== 'POST') {
      res.status(405).json({ error: 'Method Not Allowed' });
      return;
    }
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
      return;
    }
    const result = await handleTestTelegramNotification(parsed.body, req.headers);
    res.status(result.status).json(result.body);
    return;
  }

  res.status(404).json({ error: 'API endpoint not found' });
}
