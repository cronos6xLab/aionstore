import type { IncomingMessage, ServerResponse } from 'http';
import { handleGetCatalogAromas, type AromasSearchParams } from '../../src/server/catalogCore.ts';

type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

function parseQueryParams(urlStr: string | undefined): AromasSearchParams {
  try {
    const parsed = new URL(urlStr || '/api/catalog/aromas', 'http://localhost');
    const get = (k: string) => parsed.searchParams.get(k) ?? undefined;
    return {
      mode: get('mode'),
      q: get('q'),
      familia: get('familia'),
      brand: get('brand'),
      onlyAvailable: get('onlyAvailable'),
      featured: get('featured'),
      includeFacets: get('includeFacets'),
      page: get('page'),
      limit: get('limit'),
    };
  } catch {
    return {};
  }
}

export default async function handler(req: IncomingMessage, res: VercelRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }
  const params = parseQueryParams(req.url);
  const result = await handleGetCatalogAromas(req.headers, req.socket?.remoteAddress, params);
  if (result.cacheControl) {
    res.setHeader('Cache-Control', result.cacheControl);
  }
  res.status(result.status).json(result.body);
}
