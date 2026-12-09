// Lets the backend's @riftn cross-poster use the Zernio account this project
// already has (ZERNIO_API_KEY), so nobody has to paste the key a second time.
//
// Only the official @riftn account may call it (the backend signs a short
// token for it), and only the few Zernio paths the cross-poster needs are
// passed through. The key itself never leaves this function.
import { handleCorsPreflight, jsonResponse, requireDeHubAuth } from '../_shared/auth.ts';

const ZERNIO = 'https://zernio.com/api/v1';
const OFFICIAL_WALLET = '0x06da979225262715ed57449d0573329a1e685140';

const ALLOWED: { method: string; path: RegExp }[] = [
  { method: 'GET', path: /^\/profiles(\?[\w=&%.-]*)?$/ },
  { method: 'POST', path: /^\/profiles$/ },
  { method: 'GET', path: /^\/accounts\?profileId=[\w%.-]+$/ },
  { method: 'GET', path: /^\/connect\/(twitter|instagram|tiktok)\?[\w=&%.:/-]*$/ },
  { method: 'GET', path: /^\/accounts\/[\w-]+\/tiktok\/creator-info$/ },
  { method: 'POST', path: /^\/posts$/ },
  { method: 'GET', path: /^\/posts\/[\w-]+$/ },
  { method: 'POST', path: /^\/posts\/[\w-]+\/retry$/ },
];

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== 'POST') return jsonResponse({ error: 'POST only' }, 405);

  const auth = await requireDeHubAuth(req);
  if (!auth.ok) return auth.response;
  if (auth.wallet !== OFFICIAL_WALLET) return jsonResponse({ error: 'Only the official account can use this.' }, 403);

  const key = Deno.env.get('ZERNIO_API_KEY');
  if (!key) return jsonResponse({ error: 'Zernio is not configured.' }, 503);

  let input: any;
  try {
    input = await req.json();
  } catch {
    return jsonResponse({ error: 'Bad request' }, 400);
  }
  const method = String(input?.method || 'GET').toUpperCase();
  const path = String(input?.path || '');
  if (!ALLOWED.some((a) => a.method === method && a.path.test(path))) {
    return jsonResponse({ error: 'Path not allowed' }, 400);
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const idem = typeof input?.idempotencyKey === 'string' ? input.idempotencyKey.slice(0, 200) : '';
  if (idem) headers['Idempotency-Key'] = idem;

  try {
    const res = await fetch(`${ZERNIO}${path}`, {
      method,
      headers,
      body: method === 'POST' && input?.body !== undefined ? JSON.stringify(input.body) : undefined,
      signal: AbortSignal.timeout(110_000),
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      /* empty body */
    }
    return jsonResponse({ status: res.status, data });
  } catch (err) {
    return jsonResponse({ error: `Zernio could not be reached: ${(err as Error)?.message || 'failed'}` }, 502);
  }
});
