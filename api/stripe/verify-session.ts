import type { IncomingMessage, ServerResponse } from 'http';
import { handleVerifySession } from '../../src/server/stripeCore.ts';

type VercelReq = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
};

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const rawSession = req.query?.session_id;
  const sessionId = Array.isArray(rawSession) ? rawSession[0] || '' : rawSession || '';
  const result = await handleVerifySession(sessionId, req.headers, req.socket?.remoteAddress);
  res.status(result.status).json(result.body);
}
