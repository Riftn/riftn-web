import { Resvg } from '@resvg/resvg-wasm';
import { resvgReady } from './resvg.js';
import { loadArabicFonts, readImage } from './post-share-image.js';
import { ENTITY_CARD_VERSION, entityCardAssets, entityCardPicture, entityCardProps, entityQuery, packCardArt, renderEntityCardSvg } from './entity-share-card.js';

const SHARE_IMAGE = 'https://riftn.com/og/riftn-share.png';
const FONTS = ['/brand-kit/font/manrope-500.ttf', '/brand-kit/font/manrope-700.ttf', '/brand-kit/font/mono.ttf'];
const TYPES = { jpg: 'image/jpeg', png: 'image/png' };
let fonts;
const files = new Map();

function loadFile(env, path) {
  if (!files.has(path)) files.set(path, (async () => {
    const response = await env.ASSETS.fetch(new Request(`https://riftn.com${path}`));
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) throw new Error(`Share card asset unavailable: ${path}`);
    return new Uint8Array(await response.arrayBuffer());
  })().catch((error) => { files.delete(path); throw error; }));
  return files.get(path);
}

async function dataUri(env, path) {
  try {
    const bytes = await loadFile(env, path);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${TYPES[path.split('.').pop()]};base64,${btoa(binary)}`;
  } catch { return ''; }
}

function loadFonts(env) {
  if (!fonts) fonts = Promise.all(FONTS.map((path) => loadFile(env, path))).catch((error) => { fonts = undefined; throw error; });
  return fonts;
}

/** The upload as a small JPEG (which also turns WebP into something the renderer reads), otherwise the file itself. */
async function loadPicture(picture) {
  if (!picture) return '';
  const size = { limit: 4_000_000, timeout: 4000 };
  const image = { width: picture.wide ? 920 : 800, height: picture.wide ? 518 : 800, fit: 'cover', format: 'jpeg', quality: 84 };
  return await readImage(picture.url, { ...size, cf: { image } }) || readImage(picture.url, size);
}

/** A pack's pictures as PNGs, so a sticker keeps its clear background; what fails is left out. */
async function loadPack(env, art) {
  if (!art) return [];
  if (art.still) return [await dataUri(env, art.still)].filter(Boolean);
  const image = { width: 640, height: 480, fit: 'scale-down', format: 'png', anim: false };
  return (await Promise.all(art.uploads.map((url) => readImage(url, { limit: 2_000_000, timeout: 4000, cf: { image } })))).filter(Boolean);
}

/** /_og/<kind>/v1/<id>.png: rendered from the live row, cached under a fingerprint of what it shows. */
export async function handleEntityShareImage(request, env, ctx, kind, id, lookup) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  const fallback = () => Response.redirect(SHARE_IMAGE, 302);
  try {
    const query = entityQuery(kind, id);
    const row = query ? await lookup(query) : null;
    const props = entityCardProps(kind, row);
    if (!props) return fallback();
    const assets = entityCardAssets(kind, row);
    const own = entityCardPicture(kind, row);
    const packArt = kind === 'pack' ? packCardArt(row) : null;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ revision: 5, kind, props, assets, own, packArt })));
    const fingerprint = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const key = new Request(`https://riftn.com/_og/${kind}/${ENTITY_CARD_VERSION}/${encodeURIComponent(id)}.png?data=${fingerprint}`);
    const cache = typeof caches !== 'undefined' ? caches.default : undefined;
    const publicCache = 'public, max-age=60, s-maxage=300';
    const cached = await cache?.match(key);
    if (cached) {
      const hit = new Response(request.method === 'HEAD' ? null : cached.body, cached);
      hit.headers.set('Cache-Control', publicCache);
      return hit;
    }
    const [, fontBuffers, logo, backdrop, art, picture, pack, arabic] = await Promise.all([
      resvgReady(), loadFonts(env), dataUri(env, '/brand-kit/brand/riftn-logo-white.png'),
      dataUri(env, assets.backdrop), dataUri(env, assets.art), loadPicture(own), loadPack(env, packArt),
      loadArabicFonts(env, props.title, props.sub),
    ]);
    const renderer = new Resvg(renderEntityCardSvg(props, { logo, backdrop, art, picture, wide: own?.wide, pack }), { font: { fontBuffers: [...fontBuffers, ...arabic], defaultFontFamily: 'Manrope' } });
    let png;
    try { const rendered = renderer.render(); png = rendered.asPng(); rendered.free(); }
    finally { renderer.free(); }
    // A picture that would not load is tried again on the next read, never kept.
    const complete = (!own || !!picture) && (!packArt || pack.length === (packArt.still ? 1 : packArt.uploads.length));
    const response = new Response(png, { headers: {
      ...headers, 'Content-Type': 'image/png', 'Cache-Control': complete ? publicCache : 'no-store',
      'ETag': `"${ENTITY_CARD_VERSION}-${fingerprint}"`, 'X-DeHub-Share-Card': `${kind}-${ENTITY_CARD_VERSION}`,
    } });
    if (cache && complete) {
      const stored = new Response(response.clone().body, response);
      stored.headers.set('Cache-Control', 'public, max-age=604800, immutable');
      ctx.waitUntil(cache.put(key, stored).catch(() => {}));
    }
    return request.method === 'HEAD' ? new Response(null, response) : response;
  } catch (error) {
    console.error('[Entity share image]', error);
    return fallback();
  }
}
