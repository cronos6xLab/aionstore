import type { IncomingMessage, ServerResponse } from 'http';
import { getCatalogCacheDiagnostics } from '../../src/server/catalogCore.ts';
import { handleAdminGetTelemetry } from '../../src/server/telemetryCore.ts';

interface VercelRequest extends IncomingMessage {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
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
  res.setHeader('Cache-Control', 'no-store');
  const rawDays = req.query?.days;
  const daysParam = Array.isArray(rawDays) ? rawDays[0] : rawDays;
  const result = await handleAdminGetTelemetry(
    req.headers,
    daysParam,
    getCatalogCacheDiagnostics()
  );
  res.status(result.status).json(result.body);
}
