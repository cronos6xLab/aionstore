import type { IncomingMessage, ServerResponse } from 'http';
import { handleGetCatalogAromas } from '../../src/server/catalogCore.ts';

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

export default async function handler(req: IncomingMessage, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const result = await handleGetCatalogAromas(req.headers, req.socket?.remoteAddress);
  if (result.cacheControl) {
    res.setHeader('Cache-Control', result.cacheControl);
  }
  res.status(result.status).json(result.body);
}
