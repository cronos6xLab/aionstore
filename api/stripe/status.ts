import type { IncomingMessage, ServerResponse } from 'http';
import { handleStripeStatus } from '../../src/server/stripeCore.ts';

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

export default function handler(req: IncomingMessage, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const result = handleStripeStatus();
  res.status(result.status).json(result.body);
}
