import { resvgReady } from './resvg.js';
import { passStyle, backgroundId } from '../src/lib/guestPass.ts';
import { bytesToUri, loadAssets, loadCdnImage, renderPng, shareBadgeAsset } from './post-share-image.js';
import { profileShareDetails } from './post-share-details.js';
import { resolveInviteProfile } from './invite-share-card.js';
import { renderInviteSvg } from './invite-pass.js';

async function backgroundArtwork(env, id) {
  const asset = { many: 'bg/many.png', legion: 'bg/legion.png', ascii: 'brand/mark-white.png' }[id];
  if (!asset) return '';
  const res = await env.ASSETS.fetch(new Request('https://riftn.com/brand-kit/' + asset));
  if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/png')) throw new Error('Guest pass art unavailable');
  return bytesToUri(new Uint8Array(await res.arrayBuffer()), 'image/png');
}

export async function handleInviteImage(request, env, ctx, code, layout, rows, fetchAccount, price) {
  const headers = {
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers });
  try {
    // Resolve the active owner before any cache read, including old shared links.
    const owner = await resolveInviteProfile(code, rows, fetchAccount);
    if (!owner) return new Response(null, { status: owner === null ? 404 : 503, headers });
    const { account, ...profile } = owner;
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([
      profile, account.hideBadgeAndBalance, account.badgeBalance, account.badgeLock,
    ])));
    const fingerprint = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
    const params = new URL(request.url).searchParams;
    const design = passStyle(layout === 'welcome' ? null : params.get('pass'));
    const background = backgroundId(params.get('bg'));
    const key = new Request(`https://riftn.com/_og/invite/v1/${code}/${layout}.png?edition=5&pass=${design}&bg=${background}&profile=${fingerprint}`);
    const cache = globalThis.caches?.default;
    let response = await cache?.match(key);
    if (!response) {
      const [, [font, mark, bold, mono], avatar, banner, details, artwork] = await Promise.all([
        resvgReady(), loadAssets(env),
        loadCdnImage(profile.avatar, { folder: '/avatars/', limit: 1500000, timeout: 3500,
          resize: { width: 256, fit: 'scale-down', format: 'jpeg', quality: 90 } }),
        background !== 'cover' ? '' : loadCdnImage(profile.banner, { folder: '/covers/', limit: 4000000, timeout: 3500,
          resize: { width: 1600, fit: 'scale-down', format: 'jpeg', quality: 88 } }),
        price().catch(() => null).then(value => profileShareDetails(account, rows, value))
          .catch(() => ({ badges: [], complete: false })),
        backgroundArtwork(env, background),
      ]);
      const badges = (await Promise.all(details.badges.map(badge => shareBadgeAsset(env, badge).catch(() => null)))).filter(Boolean);
      const svg = renderInviteSvg(profile, layout, { logo: bytesToUri(mark, 'image/png'), avatar, banner, badges, design, background, artwork });
      const png = renderPng(svg, [font, bold, mono]);
      const complete = details.complete && badges.length === details.badges.length && (!profile.avatar || avatar) && (background !== 'cover' || !profile.banner || banner);
      response = new Response(png, { headers: {
        ...headers, 'Content-Type': 'image/png',
        'Cache-Control': complete ? 'public, max-age=60, s-maxage=300' : 'no-store',
        'X-Riftn-Invite-Avatar': avatar ? 'image' : 'initial',
        'X-Riftn-Invite-Banner': banner ? 'image' : 'gradient',
      } });
      if (cache && complete) ctx.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    }
    const result = new Response(request.method === 'HEAD' ? null : response.body, response);
    if (new URL(request.url).searchParams.get('download') === '1') {
      result.headers.set('Content-Disposition', `attachment; filename="riftn-${code}-${layout}.png"`);
    }
    return result;
  } catch (error) {
    console.error('[Invite image]', error);
    return new Response(null, { status: 503, headers: { ...headers, 'Retry-After': '30' } });
  }
}
