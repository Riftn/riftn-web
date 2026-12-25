import { resvgReady } from './resvg.js';
import { textRuler } from './resvg-tools.js';
import { passStyle, backgroundId } from '../src/lib/guestPass.ts';
import { bytesToUri, loadArabicFonts, loadAssets, loadCdnImage, renderPng, shareBadgeAsset } from './post-share-image.js';
import { profileShareDetails } from './post-share-details.js';
import { INVITE_EDITION, resolveInviteProfile } from './invite-share-card.js';
import { renderInviteSvg } from './invite-pass.js';

async function backgroundArtwork(env, id) {
  const asset = { many: 'bg/many.jpg', legion: 'bg/legion.jpg', ascii: 'bg/ascii.jpg' }[id];
  if (!asset) return '';
  const res = await env.ASSETS.fetch(new Request('https://riftn.com/brand-kit/' + asset));
  if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/jpeg')) throw new Error('Guest pass art unavailable');
  return bytesToUri(new Uint8Array(await res.arrayBuffer()), 'image/jpeg');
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
    const key = new Request(`https://riftn.com/_og/invite/v1/${code}/${layout}.png?edition=${INVITE_EDITION}&pass=${design}&bg=${background}&profile=${fingerprint}`);
    const cache = globalThis.caches?.default;
    let response = await cache?.match(key);
    if (!response) {
      const [, [font, mark, bold, mono], avatar, banner, details, artwork, arabic] = await Promise.all([
        resvgReady(), loadAssets(env),
        loadCdnImage(profile.avatar, { folder: '/avatars/', limit: 1500000, timeout: 3500,
          resize: { width: 256, fit: 'scale-down', format: 'jpeg', quality: 90 } }),
        background !== 'cover' ? '' : loadCdnImage(profile.banner, { folder: '/covers/', limit: 4000000, timeout: 3500,
          resize: { width: 1600, fit: 'scale-down', format: 'jpeg', quality: 88 } }),
        price().catch(() => null).then(value => profileShareDetails(account, rows, value))
          .catch(() => ({ badges: [], complete: false })),
        backgroundArtwork(env, background),
        loadArabicFonts(env, profile.name),
      ]);
      const badges = (await Promise.all(details.badges.map(badge => shareBadgeAsset(env, badge).catch(() => null)))).filter(Boolean);
      const fonts = [font, bold, mono, ...arabic];
      const svg = renderInviteSvg(profile, layout, { logo: bytesToUri(mark, 'image/png'), avatar, banner, badges, design, background, artwork, measure: textRuler(fonts) });
      const png = renderPng(svg, fonts);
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
