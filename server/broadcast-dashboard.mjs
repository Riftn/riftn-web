const BOT_ASSETS = new Map([
  ['/bots', ['/bots/dashboard.htm', 'text/html']],
  ['/bots/', ['/bots/dashboard.htm', 'text/html']],
  ['/bots/style.css', ['/bots/style.css', 'text/css']],
  ['/bots/app.js', ['/bots/app.js', 'text/javascript']],
  ['/bots/consolidator.js', ['/bots/consolidator.js', 'text/javascript']],
  ['/bots/consolidator-core.js', ['/bots/consolidator-core.js', 'text/javascript']],
  ['/bots/consolidator-store.js', ['/bots/consolidator-store.js', 'text/javascript']],
  ['/bots/vendor/teleproto.mjs', ['/bots/vendor/teleproto.mjs', 'text/javascript']],
]);

// Served on both hosts on purpose. The dashboard reads the platform session out
// of localStorage, and that session belongs to whichever origin the person is
// signed in on — which for most people is the canonical one, riftn.com. Serving
// it only under dehub.io left the page permanently in demo mode for everyone
// who had never signed in on the mirror host.
const BOT_HOSTS = new Set(['dehub.io', 'riftn.com', 'staging.dehub.io']);

export async function serveBroadcastDashboard(request, env, url) {
  if (!BOT_HOSTS.has(url.hostname) || !BOT_ASSETS.has(url.pathname)) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const [path, contentType] = BOT_ASSETS.get(url.pathname);
  const target = new URL(path, request.url);
  const asset = await env.ASSETS.fetch(new Request(target, { method: request.method }));
  if (!asset.ok) return new Response('Dashboard unavailable', { status: 503 });
  const headers = new Headers({
    'Content-Type': contentType + '; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    // Broadcasts use the platform API. The member consolidator talks directly
    // to Telegram over its browser WebSocket transport; credentials and member
    // records remain local to this browser.
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src https://api.dehub.io wss://*.telegram.org; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  });
  return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
}
