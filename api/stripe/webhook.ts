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

const MAX_WEBHOOK_BODY_BYTES = 512 * 1024;

class PayloadTooLargeError extends Error {
  constructor() {
    super('Payload too large');
    this.name = 'PayloadTooLargeError';
  }
}

async function readRawBody(req: IncomingMessage, maxBytes = MAX_WEBHOOK_BODY_BYTES): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks, totalBytes);
}

export default async function handler(req: IncomingMessage, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const sigHeader = req.headers['stripe-signature'];
  const signature = Array.isArray(sigHeader) ? sigHeader[0] || '' : sigHeader || '';
  let rawBody: Buffer;
  try {
    rawBody = await readRawBody(req);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      res.status(413).json({ error: 'Payload Too Large' });
      return;
    }
    res.status(400).json({ error: 'Invalid request stream' });
    return;
  }
  const result = await handleStripeWebhook(rawBody, signature);
  res.status(result.status).json(result.body);
}
