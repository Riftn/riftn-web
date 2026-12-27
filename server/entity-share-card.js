/**
 * Monolith share cards for the pages that had no picture of their own: an
 * event with no cover, a community (drawn with its own avatar or banner when
 * it has one), a clip with no
 * poster, a DEX token with no logo, a co-stream guest invite, and a pack of
 * emoji, stickers or GIFs. Each one
 * used to unfurl as the plain brand card.
 *
 * Same grid as the post cards (see post-share-card.js): brand chrome backdrop,
 * a chrome object on the right, the name on the column foot, one footer row.
 * Every card is drawn from a row the worker reads with the anon key, never
 * from the URL, so nobody can make riftn.com draw words of their choosing.
 */
import { buildEventCover } from '../src/lib/event-cover.ts';
import { M, ctaPill, formatPostCardCount, monolithFrame, statRow, textLines, textWidth, wrapBold, wrapPostText } from './post-share-card.js';

export const ENTITY_CARD_VERSION = 'v3';
export const ENTITY_KINDS = ['event', 'community', 'clip', 'dex', 'costream', 'pack'];
const ORIGIN = 'https://riftn.com';

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const clean = (v) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const count = (v) => Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0;

/** The card's URL. A DEX id is `<chain>~<token>`. */
export function entityShareImageUrl(kind, id) {
  return `${ORIGIN}/_og/${kind}/${ENTITY_CARD_VERSION}/${encodeURIComponent(String(id))}.png`;
}

/** The chrome object drawn on the right of each kind (public/brand-kit/icons). */
export const ENTITY_ART = { event: 'calendar', community: 'globe', clip: 'play', dex: 'coin', costream: 'camera', pack: 'thumbs-up' };

const DEX_CHAINS = { base: 'Base', ethereum: 'Ethereum', robinhood: 'Robinhood Chain', solana: 'Solana' };

function utcWhen(value) {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;
}

/**
 * The brand-kit pictures behind a card. An event with no picture uses the same
 * object and backdrop as its banner on the site (src/lib/event-cover.ts).
 */
export function entityCardAssets(kind, row) {
  const event = kind === 'event' ? buildEventCover(row, 'en-GB') : null;
  return {
    art: `/brand-kit/icons/${event?.hero || ENTITY_ART[kind]}.png`,
    backdrop: `/brand-kit/bg/${event?.background || 'bg-12'}.jpg`,
  };
}

const COMMUNITY_MEDIA = 'https://aigxuutjaqsywioxjefr.supabase.co/storage/v1/object/public/community-media/';

/** The uploaded picture a community's card shows: its avatar, otherwise its banner. */
export function entityCardPicture(kind, row) {
  if (kind !== 'community' || !row || row.is_private) return null;
  const own = (url) => String(url || '').startsWith(COMMUNITY_MEDIA) && !/\.\.|%2e|[\\\s]/i.test(url) ? String(url) : '';
  const avatar = own(row.avatar_url), url = avatar || own(row.banner_url);
  return url ? { url, wide: !avatar } : null;
}

const packItems = (row) => [...(row?.creator_pack_items || []), ...(row?.custom_emojis || [])].map((item) => String(item?.image_url || ''));

/**
 * What a pack's card shows: a ready-made pack has one still drawn for it
 * (tools/share-cards/packs.py), a member's own pack shows its first uploads.
 */
export function packCardArt(row) {
  const items = packItems(row);
  if (items.length && items.every((url) => url.startsWith(`${ORIGIN}/`))) return { still: `/packs/${row.slug}/card.png` };
  const own = `${COMMUNITY_MEDIA}creator-packs/`;
  const uploads = items.filter((url) => url.startsWith(own) && !/\.\.|%2e|[\\\s?#]/i.test(url));
  return { uploads: uploads.slice(0, row?.kind === 'gif' ? 2 : 4) };
}

/** What a row says on its card; null when the row cannot have one. */
export function entityCardProps(kind, row) {
  if (!row) return null;
  if (kind === 'event') {
    if (row.is_private) return null;
    const ended = row.ends_at && Date.parse(row.ends_at) < Date.now();
    return {
      tag: ended ? 'EVENT · ENDED' : 'EVENT', title: clean(row.title) || 'Event',
      sub: [utcWhen(row.starts_at), clean(row.location)].filter(Boolean).join(' · '),
      stats: [[row.going_count, 'people']], statLabel: 'going', cta: ended ? 'See the event' : 'I’m going', path: `riftn.com/events/${row.event_number}`,
    };
  }
  if (kind === 'community') {
    if (row.is_private) return null;
    return {
      tag: 'COMMUNITY', title: clean(row.name) || 'Community', sub: clean(row.description),
      stats: [[row.member_count, 'people']], statLabel: 'members', cta: 'Join the community', path: `riftn.com/communities/${row.slug}`,
    };
  }
  if (kind === 'clip') {
    const streamer = clean(row.streamer_username).replace(/^@/, '');
    return {
      tag: 'CLIP', title: clean(row.title) || clean(row.stream_title) || (streamer ? `A clip from @${streamer}` : 'Live clip'),
      sub: [streamer && `From @${streamer}'s live`, row.kind === 'viewer' && row.clipper_username ? `clipped by @${clean(row.clipper_username)}` : ''].filter(Boolean).join(', '),
      stats: [], cta: 'Watch the clip', path: `riftn.com/clip/${row.short_id}`,
    };
  }
  if (kind === 'dex') {
    const symbol = clean(row.symbol).toUpperCase();
    return {
      tag: `DEX · ${(DEX_CHAINS[row.chain] || clean(row.chain)).toUpperCase()}`, title: symbol ? `$${symbol}` : clean(row.name) || 'Token',
      sub: [clean(row.name), `${symbol || 'Token'}/USD on the Riftn DEX`].filter(Boolean).join(' · '),
      stats: [], cta: `Trade ${symbol || 'now'}`, path: `riftn.com/dex/${row.chain}`,
    };
  }
  if (kind === 'pack') {
    const total = count(row.item_count);
    if (!total) return null;
    const noun = { emoji: 'emoji', sticker: total === 1 ? 'sticker' : 'stickers', gif: total === 1 ? 'GIF' : 'GIFs' }[row.kind] || 'items';
    return {
      tag: 'PACK', title: clean(row.name) || 'Pack', sub: `${formatPostCardCount(total)} ${noun} for chats and comments`,
      stats: [], cta: 'Add this pack', path: `riftn.com/packs/${row.slug}`,
    };
  }
  if (kind === 'costream') {
    const host = clean(row.host_username).replace(/^@/, '');
    const live = row.status === 'active';
    return {
      tag: live ? 'LIVE' : 'LIVE · ENDED', live, title: host ? `Join @${host} live` : 'Join a live',
      sub: live ? 'You have been invited on screen. Open the link to join with your camera.' : 'This live has ended.',
      stats: [], cta: live ? 'Join on camera' : 'See their channel', path: 'riftn.com/live',
    };
  }
  return null;
}

/** The anon-readable row each kind is drawn from. */
export function entityQuery(kind, id) {
  if (kind === 'event' && /^\d{1,9}$/.test(id)) return `community_events?event_number=eq.${id}&select=*&limit=1`;
  if (kind === 'community' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id)) return `communities?slug=eq.${encodeURIComponent(id)}&select=name,slug,description,member_count,is_private,avatar_url,banner_url&limit=1`;
  if (kind === 'clip' && /^\d{1,15}$/.test(id)) return `live_clips?short_id=eq.${id}&status=eq.posted&select=short_id,title,stream_title,streamer_username,clipper_username,kind&limit=1`;
  if (kind === 'pack' && /^[a-z0-9][a-z0-9_-]{2,47}$/i.test(id)) {
    return `creator_packs?slug=eq.${encodeURIComponent(id.toLowerCase())}&select=slug,name,kind,item_count,creator_pack_items(image_url),custom_emojis(image_url)`
      + '&creator_pack_items.order=position&creator_pack_items.limit=4&custom_emojis.order=created_at&custom_emojis.limit=4&limit=1';
  }
  if (kind === 'costream' && /^[0-9a-f-]{36}$/i.test(id)) return `live_costreams?id=eq.${id}&select=id,host_username,status&limit=1`;
  const dex = kind === 'dex' && id.match(/^(base|ethereum|robinhood|solana)~(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/);
  if (dex) return `dex_pools?chain=eq.${dex[1]}&token_address=eq.${encodeURIComponent(dex[1] === 'solana' ? dex[2] : dex[2].toLowerCase())}&select=chain,token_address,name,symbol&limit=1`;
  return null;
}

/** An uploaded picture in its frame, clear of the button under it. */
function picturePlate(picture, wide) {
  const box = wide ? { x: 676, y: 150, w: 460, h: 259 } : { x: 736, y: 72, w: 400, h: 400 };
  const rect = `x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="36"`;
  return `<g data-picture=""><defs><clipPath id="plate"><rect ${rect}/></clipPath></defs><rect ${rect} fill="#25262c"/><image xlink:href="${picture}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#plate)"/><rect ${rect} fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="2"/></g>`;
}

/** A pack's pictures, whole and with nothing behind them: one still, or up to four uploads. */
function packPictures(pictures) {
  const image = (uri, x, y, w, h) => `<image data-pack="" xlink:href="${uri}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
  if (pictures.length === 1) return image(pictures[0], 676, 56, 460, 440);
  if (pictures.length === 2) return pictures.map((uri, i) => image(uri, 716, 56 + i * 224, 380, 212)).join('');
  return pictures.map((uri, i) => image(uri, 682 + (i % 2) * 230, 60 + Math.floor(i / 2) * 224, 212, 206)).join('');
}

/** The card itself. `images` holds data URIs: logo, backdrop, art, picture and pack (any may be missing). */
export function renderEntityCardSvg(props, images = {}) {
  const copy = images.picture || images.pack?.length ? 560 : 620;
  const wanted = props.title.length > 40 ? 60 : props.title.length > 20 ? 76 : 96;
  // A long word is drawn smaller before it is broken in two.
  const words = props.title.split(' ').filter(Boolean);
  const size = [wanted, 84, 76, 68, 60, 52].find((s) => s <= wanted && words.every((word) => wrapBold(word, s, copy, 2).length < 2)) || 52;
  const lines = wrapBold(props.title, size, copy, 3);
  const step = Math.ceil(size * 1.02);
  const sub = props.sub ? wrapPostText(props.sub, 30, copy, 2) : [];
  const subTop = M.bottom - (sub.length ? (sub.length - 1) * 38 : 0);
  const titleBottom = sub.length ? subTop - 54 : M.bottom;
  const titleY = titleBottom - (lines.length - 1) * step;
  const back = `${images.backdrop ? `<image xlink:href="${images.backdrop}" width="1200" height="630" preserveAspectRatio="xMidYMid slice" opacity=".6"/>` : ''}
  ${images.pack?.length ? packPictures(images.pack) : images.picture ? picturePlate(images.picture, images.wide) : images.art ? `<image data-art="" xlink:href="${images.art}" x="700" y="44" width="450" height="450" preserveAspectRatio="xMidYMid meet"/>` : ''}`;
  const stats = props.stats.filter(([value]) => count(value) > 0);
  const path = wrapBold(props.path, 22, 500, 1)[0] || '';
  const row = statRow(stats, M.x + Math.ceil(textWidth(path, 22) * 1.07) + 36, M.footY);
  const label = stats.length && props.statLabel ? `<text x="${row.end + 10}" y="${M.footY + 4}" font-size="22" fill="#d2d3da">${escape(props.statLabel)}</text>` : '';
  return `${monolithFrame({ backdrop: back, scrim: false, logo: images.logo, tag: props.live ? 'LIVE' : '', live: !!props.live })}
  <g font-family="Manrope" font-weight="500" data-entity="">
    ${textLines(lines, M.x, titleY, size, step, '#ffffff', 700, ' letter-spacing="-2"', copy)}
    ${sub.length ? textLines(sub, M.x, subTop, 30, 38, '#d2d3da', 500, '', copy) : ''}
    <text x="${M.x}" y="${M.footY + 4}" font-size="22" font-weight="700" fill="#ffffff">${escape(path)}</text>
    ${row.svg}${label}
    ${ctaPill(props.cta, M.footY)}
  </g>
</svg>`;
}
