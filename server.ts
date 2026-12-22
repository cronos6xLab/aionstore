import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  getStripeMode,
  handleCreateCheckoutSession,
  handleStripeStatus,
  handleVerifySession,
} from './src/server/stripeCore.ts';
import {
  handleEncryptTelegramConfig,
  handleGetTelegramConfig,
  handleTestTelegramNotification,
} from './src/server/telegramCore.ts';

const ROOT_DIR = import.meta.dirname;
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const app = express();
app.set('trust proxy', 1);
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
    req.headers
  );
  res.status(result.status).json(result.body);
});

// Verify a Stripe Checkout Session directly with Stripe
app.get('/api/stripe/verify-session', async (req: Request, res: Response) => {
  const sessionId = String(req.query.session_id || '');
  const result = await handleVerifySession(sessionId);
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
