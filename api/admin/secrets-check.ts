import type { IncomingMessage, ServerResponse } from 'http';
import { handleAdminSecretsCheck } from '../../src/server/secretsCheckCore.js';

interface VercelRequest extends IncomingMessage {
  method?: string;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const result = await handleAdminSecretsCheck(req.headers);
  res.status(result.status).json(result.body);
}
