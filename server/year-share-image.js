import { Resvg } from '@resvg/resvg-wasm';
import { resvgReady } from './resvg.js';
import { brandCard, bytesToUri, loadAssets, loadCdnImage, renderPng, shareBadgeAsset } from './post-share-image.js';
import { YEAR_CARD_VERSION, pickYearPictures, renderYearCardSvg, yearCardData, yearPictureReads, yearThumbsSvg, yearWordsSvg } from './year-share-card.js';

const PAGE = 'public, max-age=300, s-maxage=1800';
const FRESH = 30 * 60_000;
const picture = (url, width, height) => loadCdnImage(url, { limit: 3_000_000, timeout: 5000, resize: { width, height, fit: 'cover', format: 'jpeg', quality: 84 } });

/** The account's own posts, read signed out: whatever a stranger cannot see never reaches the card. */
async function openPosts(address) {
  if (!/^0x[\da-f]{40}$/i.test(address || '')) return [];
  const response = await fetch(`https://api.dehub.io/api/feed?limit=40&page=1&minter=${address.toLowerCase()}&sortBy=createdAt&sortOrder=desc&status=minted`, {
    signal: AbortSignal.timeout(5000), redirect: 'manual', headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Posts answered ${response.status}`);
  const { result } = await response.json();
  return Array.isArray(result) ? result : result?.items || [];
}

function pixelsOf(svg) {
  const renderer = new Resvg(svg);
  let rendered;
  try { rendered = renderer.render(); return rendered.pixels; }
  finally { rendered?.free(); renderer.free(); }
}

/** The picture on the first page of the wrap up, for people whose own would leave the digits dark. */
async function riftnArt(env) {
  try {
    const response = await env.ASSETS.fetch(new Request('https://riftn.com/year/silk.jpg'));
    return response.ok && response.headers.get('Content-Type')?.startsWith('image/') ? bytesToUri(new Uint8Array(await response.arrayBuffer()), 'image/jpeg') : '';
  } catch { return ''; }
}

function wordsEnd(svg, fontBuffers) {
  const renderer = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Manrope' } });
  let box;
  try { box = renderer.getBBox(); return box ? box.x + box.width : 0; }
  finally { box?.free?.(); renderer.free(); }
}

/** /_og/year/<version>/<handle>/<year>.png: the link picture for someone's year. */
export async function handleYearShareImage(request, env, ctx, handle, year, fetchAccount, price) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' } });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  const cache = typeof caches !== 'undefined' ? caches.default : undefined;
  const latest = new Request(`https://riftn.com/_og/year/${YEAR_CARD_VERSION}/${encodeURIComponent(handle.toLowerCase())}/${year}.png?latest=1`);
  const answer = (stored) => {
    const hit = new Response(request.method === 'HEAD' ? null : stored.body, stored);
    hit.headers.set('Cache-Control', PAGE);
    return hit;
  };
  // A link preview gives up after a few seconds, so a card drawn in the last half hour goes out before anything is looked up.
  const last = await cache?.match(latest).catch(() => null);
  if (last && Date.now() - Number(last.headers.get('X-DeHub-Drawn')) < FRESH) return answer(last);
  try {
    const account = await fetchAccount(handle) || await fetchAccount(handle);
    // A lookup that fails must not swap someone's card for the brand's. The stored one lasts six hours at most.
    if (!account && last) return answer(last);
    // A slow post list must not cost the person their card: their own picture fills the digits.
    let complete = true;
    const [posts, tokenPrice] = await Promise.all([
      account ? openPosts(account.address).catch(() => { complete = false; return []; }) : [],
      price?.().catch(() => null),
    ]);
    const data = yearCardData(account, posts, year, tokenPrice?.prices?.DHB);
    if (!data || data.handle.toLowerCase() !== handle.toLowerCase()) return brandCard(request, env, headers, 'unavailable');
    const [, [font, mark, bold], avatar, badge, loaded] = await Promise.all([
      resvgReady(), loadAssets(env), picture(data.avatar, 1000, 1000),
      data.badge ? shareBadgeAsset(env, data.badge) : null,
      Promise.all(data.pictures.map((url) => picture(url, 440, 560))),
    ]);
    const candidates = loaded.filter(Boolean);
    const pictures = candidates.length ? pickYearPictures(candidates, pixelsOf(yearThumbsSvg(candidates))) : [];
    const art = pictures.length || (avatar && yearPictureReads(avatar, pixelsOf(yearThumbsSvg([avatar])))) ? '' : await riftnArt(env);
    const fonts = [font, bold];
    const png = renderPng(renderYearCardSvg(data, {
      logo: bytesToUri(mark, 'image/png'), avatar, art, badge, pictures, wordsEnd: badge ? wordsEnd(yearWordsSvg(data), fonts) : 0,
    }), fonts);
    const cacheable = complete && (!data.avatar || !!avatar) && (pictures.length > 0 || candidates.length === data.pictures.length);
    const response = new Response(png, { headers: {
      ...headers, 'Content-Type': 'image/png', 'Cache-Control': cacheable ? PAGE : 'public, max-age=60',
      'X-DeHub-Drawn': String(Date.now()), 'X-DeHub-Share-Card': `year-${YEAR_CARD_VERSION}`,
      'X-DeHub-Year-Pictures': pictures.length ? 'posts' : art ? 'art' : avatar ? 'avatar' : 'none',
    } });
    if (cache && cacheable) {
      const stored = new Response(response.clone().body, response);
      stored.headers.set('Cache-Control', 'public, max-age=21600');
      ctx.waitUntil(cache.put(latest, stored).catch(() => {}));
    }
    return request.method === 'HEAD' ? new Response(null, response) : response;
  } catch (error) {
    console.error('[Year share image]', error);
    if (last) return answer(last);
    try { return await brandCard(request, env, headers, 'error'); }
    catch { return new Response('Share image temporarily unavailable', { status: 503, headers: { ...headers, 'Retry-After': '30' } }); }
  }
}
