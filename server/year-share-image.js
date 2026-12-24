import { Resvg } from '@resvg/resvg-wasm';
import { resvgReady } from './resvg.js';
import { brandCard, bytesToUri, loadAssets, loadCdnImage, renderPng, shareBadgeAsset } from './post-share-image.js';
import { YEAR_CARD_VERSION, pickYearPictures, renderYearCardSvg, yearCardData, yearFillSvg, yearPictureReads, yearThumbsSvg, yearWordsSvg } from './year-share-card.js';

// Short, because switching the picture off has to take it down.
const PAGE = 'public, max-age=60';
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

/** One of the two layers of the wrap up's first page: the scene, or the characters its digits are made of. */
async function yearLayer(env, name) {
  try {
    const response = await env.ASSETS.fetch(new Request(`https://riftn.com/year/${name}.png`));
    return response.ok && response.headers.get('Content-Type')?.startsWith('image/') ? bytesToUri(new Uint8Array(await response.arrayBuffer()), 'image/png') : '';
  } catch { return ''; }
}

function wordsEnd(svg, fontBuffers) {
  const renderer = new Resvg(svg, { font: { fontBuffers, defaultFontFamily: 'Manrope' } });
  let box;
  try { box = renderer.getBBox(); return box ? box.x + box.width : 0; }
  finally { box?.free?.(); renderer.free(); }
}

/**
 * /_og/year/<version>/<link>/<year>.png: the link picture for someone's year.
 * A year is private, so a link that is not shared gets Riftn's own card, and so
 * do a username and a lookup that fails: guessing shows nothing. Links tell
 * capitals apart, so one is never lowercased.
 */
export async function handleYearShareImage(request, env, ctx, link, year, fetchOwner, fetchAccount, price) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' } });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  const cache = typeof caches !== 'undefined' ? caches.default : undefined;
  const latest = new Request(`https://riftn.com/_og/year/${YEAR_CARD_VERSION}/${encodeURIComponent(link)}/${year}.png?latest=1`);
  const answer = (stored) => {
    const hit = new Response(request.method === 'HEAD' ? null : stored.body, stored);
    hit.headers.set('Cache-Control', PAGE);
    return hit;
  };
  const [owner, last] = await Promise.all([
    fetchOwner(link, year).catch(() => null),
    cache?.match(latest).catch(() => null),
  ]);
  const account = owner && await fetchAccount(owner.address).then((found) => found || fetchAccount(owner.address)).catch(() => null);
  if (!account) {
    if (last) ctx.waitUntil(cache.delete(latest).catch(() => {}));
    try { return await brandCard(request, env, headers, 'private'); }
    catch { return new Response('Share image temporarily unavailable', { status: 503, headers: { ...headers, 'Retry-After': '30' } }); }
  }
  // A link preview gives up after a few seconds, so a card drawn in the last half hour goes out as it is.
  if (last && Date.now() - Number(last.headers.get('X-DeHub-Drawn')) < FRESH) return answer(last);
  try {
    // A slow post list must not cost the person their card: their own picture fills the digits.
    let complete = true;
    const [posts, tokenPrice] = await Promise.all([
      openPosts(account.address).catch(() => { complete = false; return []; }),
      price?.().catch(() => null),
    ]);
    const data = yearCardData(account, posts, year, tokenPrice?.prices?.DHB);
    if (!data || account.address.toLowerCase() !== owner.address.toLowerCase()) return brandCard(request, env, headers, 'unavailable');
    const [, [font, mark, bold], avatar, badge, back, ink, loaded] = await Promise.all([
      resvgReady(), loadAssets(env), picture(data.avatar, 1000, 1000),
      data.badge ? shareBadgeAsset(env, data.badge) : null,
      yearLayer(env, 'link-back'), yearLayer(env, 'link-ink'),
      Promise.all(data.pictures.map((url) => picture(url, 440, 560))),
    ]);
    const candidates = loaded.filter(Boolean);
    const pictures = candidates.length ? pickYearPictures(candidates, pixelsOf(yearThumbsSvg(candidates))) : [];
    const own = pictures.length ? pictures : avatar && yearPictureReads(avatar, pixelsOf(yearThumbsSvg([avatar]))) ? [avatar] : [];
    const from = pictures.length ? 'posts' : own.length ? 'avatar' : 'scene';
    const fill = bytesToUri(renderPng(yearFillSvg(own), []), 'image/png');
    const fonts = [font, bold];
    const png = renderPng(renderYearCardSvg(data, {
      logo: bytesToUri(mark, 'image/png'), avatar, back, ink, fill, look: from, badge, wordsEnd: badge ? wordsEnd(yearWordsSvg(data), fonts) : 0,
    }), fonts);
    const cacheable = complete && (!data.avatar || !!avatar) && (pictures.length > 0 || candidates.length === data.pictures.length);
    const response = new Response(png, { headers: {
      ...headers, 'Content-Type': 'image/png', 'Cache-Control': cacheable ? PAGE : 'public, max-age=60',
      'X-DeHub-Drawn': String(Date.now()), 'X-DeHub-Share-Card': `year-${YEAR_CARD_VERSION}`,
      'X-DeHub-Year-Pictures': from,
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
