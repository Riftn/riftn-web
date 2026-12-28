import { isMediaOrigin, SPACES_DIRECT_ORIGIN, SPACES_ORIGIN } from './media-origin.js';
import { Resvg } from '@resvg/resvg-wasm';
import { resvgReady } from './resvg.js';
import { smallerCopies, textRuler } from './resvg-tools.js';
import { PREMIUM_TICK_SVG } from '../src/lib/name-badge-layout.ts';
import { POST_CARD_TTL, POST_CARD_VERSION, PROFILE_CARD_VERSION, needsArabicFont, postCardData, profileCardData, renderPostCardSvg, renderProfileCardSvg } from './post-share-card.js';
import { loadPostShareDetails, profileShareDetails, streamerShareSvg } from './post-share-details.js';

const SHARE_IMAGE = 'https://riftn.com/og/riftn-share.png';
let assets;
const RENDER_REVISION = 13;
export const bytesToUri = (bytes, type) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${type};base64,${btoa(binary)}`;
};

export async function loadAssets(env) {
  if (!assets) assets = Promise.all(['/brand-kit/font/manrope-500.ttf', '/brand-kit/brand/riftn-logo-white.png', '/brand-kit/font/manrope-700.ttf', '/brand-kit/font/mono.ttf', '/brand-kit/bg/bg-12.jpg', '/brand-kit/bg/bg-10.jpg'].map(async (path) => {
    const response = await env.ASSETS.fetch(new Request(`https://riftn.com${path}`));
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) throw new Error('Share card asset unavailable');
    return new Uint8Array(await response.arrayBuffer());
  })).catch((error) => { assets = undefined; throw error; });
  return assets;
}

let arabicFonts;
/** The Arabic letters, read only for a card that needs them. */
export async function loadArabicFonts(env, ...texts) {
  if (!needsArabicFont(...texts)) return [];
  if (!arabicFonts) arabicFonts = Promise.all(['500', '700'].map(async (weight) => {
    const response = await env.ASSETS.fetch(new Request(`https://riftn.com/brand-kit/font/noto-arabic-${weight}.ttf`));
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) throw new Error('Share card font unavailable');
    return new Uint8Array(await response.arrayBuffer());
  })).catch((error) => { arabicFonts = undefined; throw error; });
  return arabicFonts;
}

export async function loadCdnImage(url, { folder, limit, timeout, resize }) {
  if (!url) return '';
  try {
    const source = new URL(url);
    if (!isMediaOrigin(source.origin) || (folder && !source.pathname.startsWith(folder))) return '';
    // `resize` asks the zone's image transform for a small JPEG, which also
    // turns WebP and GIF uploads into something the renderer decodes. The
    // transform only accepts the CDN host (its allowed source; the bare
    // Spaces host answers 9401), so it keeps that host.
    if (resize) {
      const resized = await readImage(source.href, { limit, timeout, cf: { image: resize } });
      if (resized) return resized;
    }
    // Otherwise read the public object directly: the CDN's browser challenge
    // can reject a server-side request even though the same avatar loads in the app.
    // Our own address answers a server directly.
    if (source.origin === SPACES_ORIGIN) source.hostname = new URL(SPACES_DIRECT_ORIGIN).hostname;
    return await readImage(source.href, { limit, timeout });
  } catch { return ''; }
}

export async function readImage(href, { limit, timeout, cf }) {
  try {
    // Workers supports manual/follow, not redirect:error. Reject redirects
    // through response.ok so an avatar cannot move the request to another host.
    const response = await fetch(href, { signal: AbortSignal.timeout(timeout), redirect: 'manual', ...(cf ? { cf } : {}) });
    if (!response.ok || Number(response.headers.get('Content-Length')) > limit) { await response.body?.cancel(); return ''; }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > limit) return '';
    const type = bytes[0] === 137 && bytes[1] === 80 ? 'image/png' : bytes[0] === 255 && bytes[1] === 216 ? 'image/jpeg' : '';
    return type ? bytesToUri(bytes, type) : '';
  } catch { return ''; }
}

const loadAvatar = (url) => loadCdnImage(url, {
  folder: '/avatars/', limit: 1_000_000, timeout: 3000,
  resize: { width: 640, height: 640, fit: 'cover', format: 'jpeg', quality: 84 },
});
const loadPostMedia = (media) => loadCdnImage(media?.url, {
  limit: 4_000_000, timeout: 5000,
  // Whole picture, never cropped here: the card decides what an upright one shows.
  resize: { width: 1260, height: 1260, fit: 'scale-down', format: 'jpeg', quality: 84 },
});

/** The generic brand card, for any post that cannot or may not show its own. */
export async function brandCard(request, env, headers, reason) {
  const response = await env.ASSETS.fetch(new Request(SHARE_IMAGE));
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/png')) {
    return new Response('Share image temporarily unavailable', { status: 503, headers: { ...headers, 'Retry-After': '30' } });
  }
  if (request.method === 'HEAD') await response.body?.cancel();
  return new Response(request.method === 'HEAD' ? null : response.body, { headers: {
    ...headers, 'Content-Type': 'image/png', 'X-DeHub-Share-Card': 'brand', 'X-DeHub-Share-Fallback': reason,
    // Share-as-image in the app reads this to tell the post's card from the brand's.
    'Access-Control-Expose-Headers': 'X-DeHub-Share-Card',
  } });
}

export function renderPng(svg, fonts) {
  const renderer = new Resvg(svg, { font: { fontBuffers: fonts, defaultFontFamily: 'Manrope' } });
  let rendered;
  try { rendered = renderer.render(); return rendered.asPng(); }
  finally { rendered?.free(); renderer.free(); }
}

const badgeArt = new Map();
/** A badge with its artwork, ready for server/name-badges.js to place. */
export async function shareBadgeAsset(env, badge) {
  if (badge.kind === 'new') return badge;
  if (badge.kind === 'tick') return { ...badge, uri: bytesToUri(new TextEncoder().encode(PREMIUM_TICK_SVG), 'image/svg+xml') };
  if (badge.kind === 'streamer') return { ...badge, uri: bytesToUri(new TextEncoder().encode(streamerShareSvg(badge)), 'image/svg+xml') };
  if (badgeArt.has(badge.slug)) return { ...badge, ...badgeArt.get(badge.slug) };
  const response = await env.ASSETS.fetch(new Request(`https://riftn.com/brand/share-badges/${badge.slug}.png`));
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/png')) throw new Error('Profile badge artwork unavailable');
  const uri = bytesToUri(new Uint8Array(await response.arrayBuffer()), 'image/png');
  await resvgReady();
  const art = { uri, copies: smallerCopies(uri, badge.canvas, bytesToUri) };
  badgeArt.set(badge.slug, art);
  return { ...badge, ...art };
}

export async function handlePostShareImage(request, env, ctx, tokenId, fetchRecord, publicLookups) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' } });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  try {
    // Fetch anonymously before consulting the image cache: edits, counts and
    // restrictions must all be checked against the current record.
    const record = await fetchRecord(tokenId);
    if (!record) return brandCard(request, env, headers, 'unavailable');
    // Mature, restricted and unsupported posts share the brand card, never a
    // 404: a crawler that cached this URL earlier still gets an image.
    const base = postCardData(record);
    if (!base || base.tokenId !== tokenId) return brandCard(request, env, headers, 'restricted');
    const data = await loadPostShareDetails(base, publicLookups);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ revision: RENDER_REVISION, data })));
    const fingerprint = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
    const key = new Request(`https://riftn.com/_og/post/${POST_CARD_VERSION}/${tokenId}.png?data=${fingerprint}`);
    const cache = typeof caches !== 'undefined' ? caches.default : undefined;
    const publicCache = `public, max-age=60, s-maxage=${POST_CARD_TTL}`;
    const cached = data.detailsComplete ? await cache?.match(key) : null;
    if (cached) {
      const hit = new Response(request.method === 'HEAD' ? null : cached.body, cached);
      hit.headers.set('Cache-Control', publicCache);
      return hit;
    }
    const [, [font, mark, bold, mono, postBackdrop], avatar, media, badges, arabic] = await Promise.all([
      resvgReady(), loadAssets(env), loadAvatar(data.avatar), loadPostMedia(data.media),
      Promise.all(data.badges.map(badge => shareBadgeAsset(env, badge))),
      loadArabicFonts(env, data.title, data.body, data.author, data.poll?.question, ...(data.poll?.options || []).map((option) => option.text)),
    ]);
    // A picture that will not load leaves the post's words, or the brand card
    // when it has none; neither is cached, so the next fetch tries again.
    const mediaMissing = !!data.media && !media;
    if (mediaMissing && !data.title && !data.body) return brandCard(request, env, headers, 'media');
    const cacheable = data.detailsComplete && !mediaMissing;
    const fonts = [font, bold, mono, ...arabic];
    const svg = renderPostCardSvg(data, { logo: bytesToUri(mark, 'image/png'), avatar, badges, media, backdrop: bytesToUri(postBackdrop, 'image/jpeg'), measure: textRuler(fonts) });
    const png = renderPng(svg, fonts);
    const response = new Response(png, { headers: {
      ...headers, 'Content-Type': 'image/png', 'Cache-Control': cacheable ? publicCache : 'no-store',
      'ETag': `"${POST_CARD_VERSION}-${fingerprint}"`, 'X-DeHub-Share-Card': POST_CARD_VERSION,
      'X-DeHub-Post-Counts': `${data.likes},${data.comments},${data.views}`,
      'X-DeHub-Post-Media': media ? data.media.video ? 'video' : 'image' : mediaMissing ? 'unavailable' : 'none',
      'X-DeHub-Post-Avatar': avatar ? 'image' : 'initials',
      'X-DeHub-Post-Badges': data.badges.map(badge => badge.name).join(','),
      'X-DeHub-Post-Poll': data.poll ? data.poll.ended ? 'closed' : 'open' : 'none',
      'X-DeHub-Poll-Votes': data.poll?.ended ? String(data.poll.totalVotes) : '',
      'X-DeHub-Share-Artwork': 'plain-background',
    } });
    // The key is the render's own fingerprint, so the stored copy never goes
    // stale: any change to the post or its author is a different key.
    if (cache && cacheable) {
      const stored = new Response(response.clone().body, response);
      stored.headers.set('Cache-Control', 'public, max-age=604800, immutable');
      ctx.waitUntil(cache.put(key, stored).catch(() => {}));
    }
    return request.method === 'HEAD' ? new Response(null, response) : response;
  } catch (error) {
    console.error('[Post share image]', error);
    try { return await brandCard(request, env, headers, 'error'); }
    catch { return new Response('Share image temporarily unavailable', { status: 503, headers: { ...headers, 'Retry-After': '30' } }); }
  }
}

/** A profile's card: avatar, name, handle and follower count, rechecked against the account on every fetch. */
export async function handleProfileShareImage(request, env, ctx, handle, fetchAccount, { rows, price } = {}) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' } });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  try {
    const account = await fetchAccount(handle);
    const card = profileCardData(account);
    if (!card || card.handle.toLowerCase() !== handle.toLowerCase()) return brandCard(request, env, headers, 'unavailable');
    const details = await profileShareDetails(account, rows, await price?.().catch(() => null));
    // "New" is a small label for a busy row; the profile's own card has room for the badges only.
    const data = { ...card, badges: details.badges.filter((badge) => badge.kind !== 'new') };
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ revision: RENDER_REVISION, data })));
    const fingerprint = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
    const key = new Request(`https://riftn.com/_og/profile/${PROFILE_CARD_VERSION}/${encodeURIComponent(data.handle)}.png?data=${fingerprint}`);
    const cache = typeof caches !== 'undefined' ? caches.default : undefined;
    const publicCache = `public, max-age=60, s-maxage=${POST_CARD_TTL}`;
    const cached = details.complete ? await cache?.match(key) : null;
    if (cached) {
      const hit = new Response(request.method === 'HEAD' ? null : cached.body, cached);
      hit.headers.set('Cache-Control', publicCache);
      return hit;
    }
    const [, [font, mark, bold, mono, , profileBackdrop], avatar, badges, arabic] = await Promise.all([
      resvgReady(), loadAssets(env), loadAvatar(data.avatar), Promise.all(data.badges.map((badge) => shareBadgeAsset(env, badge))), loadArabicFonts(env, data.name),
    ]);
    const fonts = [font, bold, mono, ...arabic];
    const png = renderPng(renderProfileCardSvg(data, { logo: bytesToUri(mark, 'image/png'), avatar, badges, backdrop: bytesToUri(profileBackdrop, 'image/jpeg'), measure: textRuler(fonts) }), fonts);
    const cacheable = details.complete && (!data.avatar || !!avatar);
    const response = new Response(png, { headers: {
      ...headers, 'Content-Type': 'image/png', 'Cache-Control': cacheable ? publicCache : 'no-store',
      'ETag': `"${PROFILE_CARD_VERSION}-${fingerprint}"`, 'X-DeHub-Share-Card': `profile-${PROFILE_CARD_VERSION}`,
      'X-DeHub-Profile-Followers': data.followers === null ? '' : String(data.followers),
      'X-DeHub-Post-Avatar': avatar ? 'image' : 'initials',
      'X-DeHub-Profile-Badges': data.badges.map((badge) => badge.name).join(','),
    } });
    if (cache && cacheable) {
      const stored = new Response(response.clone().body, response);
      stored.headers.set('Cache-Control', 'public, max-age=604800, immutable');
      ctx.waitUntil(cache.put(key, stored).catch(() => {}));
    }
    return request.method === 'HEAD' ? new Response(null, response) : response;
  } catch (error) {
    console.error('[Profile share image]', error);
    try { return await brandCard(request, env, headers, 'error'); }
    catch { return new Response('Share image temporarily unavailable', { status: 503, headers: { ...headers, 'Retry-After': '30' } }); }
  }
}
