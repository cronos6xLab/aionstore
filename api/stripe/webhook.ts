import type { IncomingMessage, ServerResponse } from 'http';
import { handleStripeWebhook } from '../../src/server/stripeCore.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req: IncomingMessage, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const sigHeader = req.headers['stripe-signature'];
  const signature = Array.isArray(sigHeader) ? sigHeader[0] || '' : sigHeader || '';
  const rawBody = await readRawBody(req);
  const result = await handleStripeWebhook(rawBody, signature);
  res.status(result.status).json(result.body);
}
