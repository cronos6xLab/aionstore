import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  getCatalogCacheDiagnostics,
  handleGetCatalogAromas,
  handleGetCatalogMedia,
  handleInvalidateCatalogCache,
} from './src/server/catalogCore.ts';
import {
  handleAdminGetTelemetry,
  handleTrackTelemetry,
} from './src/server/telemetryCore.ts';
import {
  handleAdminGetCollaboratorChannels,
  handleCollaboratorLogin,
} from './src/server/collaboratorCore.ts';
import {
  getStripeMode,
  handleCreateCheckoutSession,
  handleStripeStatus,
  handleStripeWebhook,
  handleVerifySession,
} from './src/server/stripeCore.ts';
import { handleAdminSecretsCheck } from './src/server/secretsCheckCore.ts';
import {
  handleEncryptTelegramConfig,
  handleGetTelegramConfig,
  handleTestTelegramNotification,
} from './src/server/telegramCore.ts';

const ROOT_DIR = import.meta.dirname;
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (IS_PRODUCTION) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }
  const isPublicCachedCatalog =
    req.method === 'GET' &&
    (req.path === '/api/catalog/aromas' || req.path === '/api/catalog/media');
  if (req.path.startsWith('/api/') && !isPublicCachedCatalog) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
  next();
});

// Stripe Webhook MUST receive raw Buffer BEFORE express.json() parses the stream
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json', limit: '512kb' }),
  async (req: Request, res: Response) => {
    const sigHeader = req.headers['stripe-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] || '' : sigHeader || '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const result = await handleStripeWebhook(rawBody, signature);
    res.status(result.status).json(result.body);
  }
);

app.use(express.json({ limit: '512kb' }));

// Health / Stripe availability status (never returns any secret value)
app.get('/api/stripe/status', (_req: Request, res: Response) => {
  const result = handleStripeStatus();
  res.status(result.status).json(result.body);
});

// Create authoritative Stripe Checkout Session
app.post('/api/stripe/create-checkout-session', async (req: Request, res: Response) => {
  const result = await handleCreateCheckoutSession(
    req.body as Record<string, unknown> | undefined,
    req.headers,
    req.socket.remoteAddress
  );
  res.status(result.status).json(result.body);
});

// Verify a Stripe Checkout Session directly with Stripe
app.get('/api/stripe/verify-session', async (req: Request, res: Response) => {
  const sessionId = String(req.query.session_id || '');
  const result = await handleVerifySession(sessionId, req.headers, req.socket.remoteAddress);
  res.status(result.status).json(result.body);
});

// Collaborator portal server-verified login & scoped HMAC channel derivation
app.post('/api/collaborator/login', async (req: Request, res: Response) => {
  const result = await handleCollaboratorLogin(
    req.body as Record<string, unknown> | undefined,
    req.headers,
    req.socket.remoteAddress
  );
  res.status(result.status).json(result.body);
});

app.post('/api/collaborator/channels', async (req: Request, res: Response) => {
  const result = await handleAdminGetCollaboratorChannels(
    req.body as Record<string, unknown> | undefined,
    req.headers
  );
  res.status(result.status).json(result.body);
});

// Admin Telegram bot notification settings (Firebase Admin Bearer token required)
app.get('/api/telegram/config', async (req: Request, res: Response) => {
  const result = await handleGetTelegramConfig(req.headers);
  res.status(result.status).json(result.body);
});

app.post('/api/telegram/config', async (req: Request, res: Response) => {
  const result = await handleEncryptTelegramConfig(
    req.body as Record<string, unknown> | undefined,
    req.headers
  );
  res.status(result.status).json(result.body);
});

app.post('/api/telegram/test', async (req: Request, res: Response) => {
  const result = await handleTestTelegramNotification(
    req.body as Record<string, unknown> | undefined,
    req.headers
  );
  res.status(result.status).json(result.body);
});

// Admin server secrets & integrations verification (Firebase Admin Bearer token required)
app.get('/api/admin/secrets-check', async (req: Request, res: Response) => {
  const result = await handleAdminSecretsCheck(req.headers);
  res.status(result.status).json(result.body);
});

// Admin traffic & Firebase usage telemetry (Firebase Admin Bearer token required)
app.get('/api/admin/telemetry', async (req: Request, res: Response) => {
  const rawDays = req.query.days;
  const daysParam =
    typeof rawDays === 'string'
      ? rawDays
      : Array.isArray(rawDays) && typeof rawDays[0] === 'string'
      ? rawDays[0]
      : undefined;
  const result = await handleAdminGetTelemetry(
    req.headers,
    daysParam,
    getCatalogCacheDiagnostics()
  );
  res.status(result.status).json(result.body);
});

// Public batched telemetry beacon (strictly rate-limited, zero PII)
app.post(
  '/api/telemetry/track',
  express.text({ type: 'text/plain', limit: '8kb' }),
  async (req: Request, res: Response) => {
    let parsedBody: Record<string, unknown> | undefined;
    if (typeof req.body === 'string') {
      try {
        const obj = JSON.parse(req.body);
        if (obj && typeof obj === 'object') parsedBody = obj as Record<string, unknown>;
      } catch {
        parsedBody = undefined;
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedBody = req.body as Record<string, unknown>;
    }
    const result = await handleTrackTelemetry(parsedBody, req.headers, req.socket.remoteAddress);
    res.status(result.status).json(result.body);
  }
);

// Public CDN-cached storefront catalog endpoints (protects Firestore read quota)
app.get('/api/catalog/aromas', async (req: Request, res: Response) => {
  const first = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : undefined);
  const result = await handleGetCatalogAromas(req.headers, req.socket.remoteAddress, {
    mode: first(req.query.mode),
    q: first(req.query.q),
    familia: first(req.query.familia),
    brand: first(req.query.brand),
    onlyAvailable: first(req.query.onlyAvailable),
    featured: first(req.query.featured),
    includeFacets: first(req.query.includeFacets),
    page: first(req.query.page),
    limit: first(req.query.limit),
  });
  if (result.cacheControl) {
    res.setHeader('Cache-Control', result.cacheControl);
  }
  res.status(result.status).json(result.body);
});

app.get('/api/catalog/media', async (req: Request, res: Response) => {
  const result = await handleGetCatalogMedia(req.headers, req.socket.remoteAddress);
  if (result.cacheControl) {
    res.setHeader('Cache-Control', result.cacheControl);
  }
  res.status(result.status).json(result.body);
});

app.post('/api/catalog/invalidate', async (req: Request, res: Response) => {
  const result = await handleInvalidateCatalogCache(
    req.body as Record<string, unknown> | undefined,
    req.headers
  );
  res.status(result.status).json(result.body);
});

// Mount Vite middleware in dev or serve static production bundle
async function startServer() {
  const httpServer = http.createServer(app);

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Aion Perfumes server running on port ${PORT} (Stripe: ${getStripeMode()})`);
  });
}

if (!process.env.VERCEL) {
  void startServer();
}

export default app;
