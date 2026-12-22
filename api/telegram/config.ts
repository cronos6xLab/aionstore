import type { IncomingMessage, ServerResponse } from 'http';
import {
  handleEncryptTelegramConfig,
  handleGetTelegramConfig,
} from '../../src/server/telegramCore.ts';

type VercelReq = IncomingMessage & {
  body?: Record<string, unknown> | string;
};

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method === 'GET') {
    const result = await handleGetTelegramConfig(req.headers);
    res.status(result.status).json(result.body);
    return;
  }

  if (req.method === 'POST') {
    let parsedBody: Record<string, unknown> | undefined;
    if (typeof req.body === 'string') {
      try {
        parsedBody = JSON.parse(req.body) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
        return;
      }
    } else {
      parsedBody = req.body;
    }
    const result = await handleEncryptTelegramConfig(parsedBody, req.headers);
    res.status(result.status).json(result.body);
    return;
  }

  res.status(405).json({ error: 'Method Not Allowed' });
}
