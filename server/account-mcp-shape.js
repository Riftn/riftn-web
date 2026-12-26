import { CDN, ORIGIN } from './account-mcp-kit.js';

/** Turns Riftn's full records into short ones an assistant can read quickly. */

const present = value => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length)
  && !(typeof value === 'object' && !Array.isArray(value) && !Object.keys(value).length);
/** Leaves out everything empty. */
export const only = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => present(value)));
export const picture = path => !path ? undefined : /^https?:/.test(path) ? path : CDN + String(path).replace(/^\/+|^statics\//g, '');
const parse = value => { if (typeof value !== 'string') return value || {}; try { return JSON.parse(value) || {}; } catch { return {}; } };
const cut = (value, max) => typeof value === 'string' && value.length > max ? `${value.slice(0, max)}…` : value;

export const person = u => u && only({
  username: u.username, display_name: u.displayName ?? u.display_name, address: u.username ? undefined : u.address ?? u.wallet ?? u.account, bio: cut(u.aboutMe ?? u.bio, 300),
  followers: Array.isArray(u.followers) ? u.followers.length : u.followers, following: u.isFollowing ?? undefined, private: u.isPrivate || undefined,
  url: u.username || u.address ? `${ORIGIN}/${u.username || u.address}` : undefined,
});

export function post(p, max = 1200) {
  if (!p || (p.tokenId === undefined && p.token_id === undefined)) return p;
  const info = parse(p.streamInfo), id = p.tokenId ?? p.token_id, votes = parse(p.totalVotes);
  return only({
    token_id: String(id), url: `${ORIGIN}/app/post/${id}`, type: p.postType, title: String(p.name || '').trim(), text: cut(p.description, max),
    author: person({ username: p.minterUsername ?? p.mintername ?? p.minterUser?.username, displayName: p.minterDisplayName ?? p.minterUser?.displayName, address: p.minter ?? p.minterUser?.address }),
    category: p.category, created_at: p.createdAt, scheduled_at: p.scheduledAt, hidden: p.isHidden || undefined, visibility: p.visibility && p.visibility !== 'public' ? p.visibility : undefined,
    likes: votes.for ?? p.likes, dislikes: votes.against || undefined, comments: p.commentCount ?? (Array.isArray(p.comments) ? p.comments.length : p.comments), views: p.totalViews ?? p.views, reposts: p.totalReposts ?? p.reposts,
    my_reaction: p.myReaction, saved: p.isSaved || undefined, reposted: p.isReposted || undefined,
    price_tokens: info.isPayPerView ? Number(info.payPerViewAmount) || undefined : undefined, locked: info.isPayPerView || info.isLockContent || undefined,
    video_seconds: p.videoDuration || undefined, quoted_post: p.quotedTokenId ? String(p.quotedTokenId) : undefined, live: p.stream?.status,
  });
}

export const comment = c => c && only({
  comment_id: String(c.id ?? c._id ?? c.commentId ?? ''), text: cut(c.content, 2000), author: person(c.writor ?? c.user ?? c.author ?? { address: c.address }),
  likes: c.likeCount || undefined, reply_to: c.parentId ? String(c.parentId) : undefined, created_at: c.createdAt,
});

// Bookkeeping that means nothing to a reader.
const NOISE = new Set(['__v', 'badgeLock', 'customs', 'minterStaked', 'storyboard', 'hlsUrl', 'newPostId', 'transcodingStatus', 'progress', 'communityAlertStatus', 'chainId', 'videoInfo', 'livepeerId',
  'dmPublicKey', 'followersList', 'followingsList', 'balanceData', 'profileOrderAt', 'ownBadgeBalance', 'legacyDhbBalance', 'detectedLanguage', 'avatarImageUrl', 'coverImageUrl', 'minterAvatarUrl', 'articleSlug', 'ppvBuyerCount', 'contractAddress', 'blockchainStatus']);
// Someone with a username goes by that name. The address only stays for people who have none.
const WALLET = new Set(['address', 'wallet', 'walletAddress', 'wallet_address']);
/** People only know them as Tokens: priceDhb reads as priceTokens. */
const inTokens = key => key.replace(/dhb/i, name => name === 'dhb' ? 'tokens' : 'Tokens');
const MAX_CHARS = 60_000;
function walk(value, depth, keep) {
  if (Array.isArray(value)) return depth > 8 ? [] : value.map(item => walk(item, depth + 1, keep));
  if (value && typeof value === 'object') {
    if (depth > 8) return undefined;
    if (value.tokenId !== undefined && value.minter !== undefined && (value.postType !== undefined || value.createdAt !== undefined)) return post(value);
    return Object.fromEntries(Object.entries(value).filter(([key, item]) => (keep || !NOISE.has(key)) && !(value.username && WALLET.has(key)) && item !== null && item !== undefined).map(([key, item]) => [inTokens(key), walk(item, depth + 1, keep)]));
  }
  if (value === 'DHB') return 'Tokens';
  return typeof value === 'string' ? cut(value, 20_000) : value;
}
const longestList = value => {
  let best = null;
  const look = node => {
    if (Array.isArray(node)) { if (node.length > 1 && (!best || JSON.stringify(node).length > best.size)) best = { list: node, size: JSON.stringify(node).length }; }
    else if (node && typeof node === 'object') Object.values(node).forEach(look);
  };
  look(value);
  return best?.list;
};
/** Drops noise and, when a result is still too long to read, shortens its longest list and says so. */
export function tidy(payload, { keep = false } = {}) {
  const out = walk(payload, 0, keep);
  if (JSON.stringify(out).length <= MAX_CHARS) return out;
  for (let i = 0; i < 40 && JSON.stringify(out).length > MAX_CHARS; i++) {
    const list = longestList(out);
    if (!list) break;
    list.length = Math.ceil(list.length / 2);
  }
  return { ...out, shortened: 'This was too long, so the end of the list is left out. Ask for fewer items or the next page.' };
}
