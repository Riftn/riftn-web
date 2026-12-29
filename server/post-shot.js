/**
 * What "Screenshot post" draws: one public post, or a comment with the post
 * and the comment it answers, as plain data for public/post-shot/engine.js.
 *
 * The post is always read signed out. Anything a stranger may not see (paid,
 * subscriber-only, followers-only, private, hidden, age-rated) is refused here,
 * so no menu can turn it into a picture by mistake.
 */
import { isMediaOrigin, MEDIA_ORIGIN as CDN } from './media-origin.js';
import { publicThreadAllowed, postCardMedia } from './post-share-card.js';
import { premiumTicks, publicPollResult, publicProfileBadges } from './post-share-details.js';
import { BADGE_GAP, placeNameBadge } from '../src/lib/name-badge-layout.ts';

const API = 'https://api.dehub.io/api';
const VIDEO_TYPES = ['video', 'feed-video', 'live'];
const AUDIO_TYPES = ['audio', 'feed-audio'];
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** The words exactly as written: line breaks and spacing stay, the song tag goes. */
export function shotText(value) {
  return String(value ?? '')
    .replace(/\[soundtrack:[^\]]*\]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (match, name) => name === '#39' ? "'" : ENTITIES[name.toLowerCase()] ?? match)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

function storageUrl(raw, folder) {
  const path = String(raw || '').trim();
  if (!path) return '';
  try {
    const url = new URL(path.replace(/^\/?statics\//, ''), `${CDN}/`);
    if (url.protocol !== 'https:') return '';
    return !folder || (isMediaOrigin(url.origin) && url.pathname.startsWith(folder)) ? url.href : '';
  } catch { return ''; }
}

const walletOf = (value) => String(value || '').toLowerCase();

function person(user, wallet, { price, ticks }) {
  const badge = publicProfileBadges(user, null, price, false, ticks.includes(walletOf(wallet)))[0];
  const handle = String(user?.username || '').replace(/^@/, '');
  return {
    name: shotText(user?.displayName) || handle || 'Riftn',
    handle,
    avatar: storageUrl(user?.avatarImageUrl, '/avatars/'),
    badge: !badge ? '' : badge.kind === 'tick' ? '/brand/premium-tick.svg' : `/brand/share-badges/${badge.slug}.png`,
    // Where it goes for a capital one unit tall, from the end of the name and its baseline.
    ...(badge ? { badgeSpot: { ...placeNameBadge(badge, 1, 0, 0), gap: BADGE_GAP } } : {}),
  };
}

function postMedia(post) {
  const live = post.postType === 'live';
  if (live || VIDEO_TYPES.includes(post.postType) || post.videoUrl) {
    const cover = postCardMedia(post);
    return cover ? [{ url: cover.url, play: true }] : [];
  }
  const photos = AUDIO_TYPES.includes(post.postType) || post.articleBody ? []
    : (Array.isArray(post.imageUrls) ? post.imageUrls : [])
      .map((raw) => postCardMedia({ tokenId: post.tokenId, postType: post.postType, imageUrls: [raw] })?.url)
      .filter(Boolean);
  if (photos.length) return photos.map((url) => ({ url }));
  const cover = postCardMedia(post);
  return cover ? [{ url: cover.url, ...(AUDIO_TYPES.includes(post.postType) ? { play: true } : {}) }] : [];
}

function postBody(post, look) {
  const title = shotText(post.title) || shotText(post.name);
  const text = shotText(post.description);
  const author = person({
    ...post.minterUser,
    displayName: post.minterDisplayName || post.minterUser?.displayName,
    username: post.mintername || post.minterUsername || post.minterUser?.username,
    avatarImageUrl: post.minterAvatarUrl || post.minterUser?.avatarImageUrl,
  }, post.minter, look);
  // Older posts repeat their opening words as the title.
  const repeated = title && text.replace(/\s+/g, ' ').startsWith(title.replace(/(?:\.{3}|…)$/, '').replace(/\s+/g, ' '));
  return { ...author, title: repeated ? '' : title, text, media: postMedia(post) };
}

function commentBody(comment, look) {
  const user = comment.user || comment.writor;
  const image = storageUrl(comment.imageUrl);
  return {
    ...person(user, commentWallet(comment), look),
    title: '',
    text: shotText(comment.content),
    media: image ? [{ url: image }] : [],
    voice: !!(comment.voiceNote || comment.audioUrl || comment.voiceUrl) || undefined,
  };
}

const commentWallet = (comment) => comment.address || comment.user?.address || comment.writor?.address;

/** Open to everyone, by the post's own settings and its author's private-account switch. */
const shown = (post) => publicThreadAllowed(post) && post.minterUser?.isPrivate !== true;
const commentShown = (comment) => !!comment && !comment.isDeleted && !comment.isHidden && !comment.hiddenByCreator;

async function readJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'manual', headers: { Accept: 'application/json' } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Upstream ${response.status}`);
  return response.json();
}

async function findComment(tokenId, commentId) {
  const data = await readJson(`${API}/nft/${tokenId}/comments?commentId=${commentId}&limit=1`);
  const items = Array.isArray(data?.result?.items) ? data.result.items : [];
  return items;
}

/** The comment, after the one it answers when it is a reply. Null when either may not be shown. */
async function commentThread(tokenId, commentId) {
  const items = await findComment(tokenId, commentId);
  const byId = (id) => items.find((item) => String(item.id) === String(id) && String(item.tokenId) === tokenId);
  const comment = byId(commentId);
  if (!commentShown(comment)) return null;
  if (!comment.parentId) return [comment];
  const parent = byId(comment.parentId)
    ?? (await findComment(tokenId, comment.parentId)).find((item) => String(item.id) === String(comment.parentId));
  // A reply still stands on its own when the comment above it is gone.
  return commentShown(parent) ? [parent, comment] : [comment];
}

export async function handlePostShot(request, tokenId, commentId, fetchRecord, { rows, price } = {}) {
  const headers = {
    'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex',
  };
  const reply = (body, status = 200) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, OPTIONS' } });
  if (request.method !== 'GET') return new Response(null, { status: 405, headers });
  try {
    const post = await fetchRecord(tokenId);
    if (!post) return reply({ error: 'unavailable' }, 404);
    if (String(post.tokenId) !== tokenId || !shown(post)) return reply({ error: 'restricted' }, 403);

    const [thread, quoted, poll, badgePrice] = await Promise.all([
      commentId ? commentThread(tokenId, commentId) : [],
      // Read on its own: the copy inside the quoting post can be behind the original's settings.
      post.isQuotePost && post.quotedTokenId && !post.quoteRevoked ? fetchRecord(String(post.quotedTokenId)) : null,
      readJson(`${API}/poll/${tokenId}`).catch(() => null),
      price?.().catch(() => null),
    ]);
    if (!thread) return reply({ error: 'unavailable' }, 404);

    const ticks = await premiumTicks([post.minter, quoted?.minter, ...thread.map(commentWallet)]) ?? [];
    const look = { price: badgePrice?.prices?.DHB, ticks };
    const data = {
      tokenId,
      post: {
        ...postBody(post, look),
        ...(post.isQuotePost ? { quote: quoted && shown(quoted) ? postBody(quoted, look) : { gone: true } } : {}),
        poll: publicPollResult(poll?.status !== false ? poll?.result : null, tokenId) || undefined,
      },
      comments: thread.map((comment) => commentBody(comment, look)),
      emoji: {},
    };
    const words = JSON.stringify([data.post, data.comments]);
    const codes = [...new Set(Array.from(words.matchAll(/:([a-z0-9_]{2,32}):/gi), (match) => match[1].toLowerCase()))].slice(0, 60);
    if (codes.length) {
      const found = await rows?.(`custom_emojis?select=shortcode,image_url&shortcode=in.(${codes.join(',')})`).catch(() => null);
      for (const row of Array.isArray(found) ? found : []) data.emoji[row.shortcode] = row.image_url;
    }
    return reply(data);
  } catch (error) {
    console.error('[Post shot]', error);
    return reply({ error: 'unavailable' }, 503);
  }
}
