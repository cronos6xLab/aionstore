import type { IncomingMessage, ServerResponse } from 'http';
import { handleInvalidateCatalogCache } from '../../src/server/catalogCore.ts';

type VercelReq = IncomingMessage & { body?: unknown };
type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const parsedBody =
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : undefined;
  const result = await handleInvalidateCatalogCache(parsedBody, req.headers);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.status(result.status).json(result.body);
}
