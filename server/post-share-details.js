import { loadStreamerCollection } from '../src/lib/streamer-collection.ts';
import { getBadgeName, badgeScaleForPrice, parseBadgeLock } from '../src/lib/staking-badge-rules.ts';
import { badgeInk, badgePosterBounds } from '../src/lib/badge-poster-bounds.ts';
import { PREMIUM_TICK_SHAPE } from '../src/lib/name-badge-layout.ts';
import { STREAMER_BADGE_IDS, streamerBadgeBounds, streamerBadgeSvg } from '../src/lib/streamer-badge-art.ts';
import { pollHasEnded, pollVotePercent, pollOptionWins } from '../src/lib/poll-results.ts';
import { plainPostText } from './post-share-card.js';

const API = 'https://api.dehub.io/api';
const number = value => Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;

async function publicJson(path, missingIsEmpty = false) {
  try {
    const response = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(3000), redirect: 'manual', headers: { Accept: 'application/json' } });
    if (response.status === 404 && missingIsEmpty) return { status: false, result: null };
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

export function publicPollResult(raw, tokenId, now = Date.now()) {
  if (!raw || String(raw.tokenId) !== String(tokenId) || !Array.isArray(raw.options) || raw.options.length < 2) return null;
  const ended = pollHasEnded(raw, now);
  const totalVotes = number(raw.totalVotes);
  const topCount = Math.max(0, ...raw.options.map(option => number(option.voteCount)));
  return {
    question: plainPostText(raw.question), ended,
    // An anonymous preview never reveals results from an open poll.
    totalVotes: ended ? totalVotes : null,
    options: raw.options.slice(0, 4).map(option => ({
      index: number(option.index), text: plainPostText(option.text),
      count: ended ? number(option.voteCount) : null,
      percent: ended ? pollVotePercent(number(option.voteCount), totalVotes) : null,
      winner: pollOptionWins(number(option.voteCount), topCount, ended),
    })),
  };
}

/**
 * Which of these wallets wear the blue tick instead of an animal badge. The
 * server decides that; null when it did not answer.
 */
export async function premiumTicks(addresses) {
  const wallets = [...new Set(addresses.map((one) => String(one || '').toLowerCase()).filter((one) => /^0x[\da-f]{40}$/.test(one)))];
  if (!wallets.length) return [];
  const answer = await publicJson(`/premium/status?wallets=${wallets.join(',')}`);
  return Array.isArray(answer?.tick) ? answer.tick.map((one) => String(one).toLowerCase()) : null;
}

const GOLD = { kind: 'staking', name: 'Riftn Gold', slug: 'riftn-gold', bounds: [1, 1, 127, 122], ink: badgeInk['Riftn Gold'], canvas: 128 };

/** The badges beside a name, in order: the blue tick or the animal badge (never both), the streamer badge, New. */
export function publicProfileBadges(profile, progress, price, isNew = false, tick = false) {
  if (!profile) return [];
  const badges = [];
  if (tick) badges.push({ kind: 'tick', name: 'Premium', ...PREMIUM_TICK_SHAPE });
  else if (profile.hideBadgeAndBalance !== true) {
    const balance = profile.badgeBalance || (Array.isArray(profile.balanceData)
      ? profile.balanceData.reduce((sum, row) => sum + number(row.walletBalance) + number(row.staked), 0) : 0);
    const name = getBadgeName(balance, profile.username, {
      scale: badgeScaleForPrice(price), lock: parseBadgeLock(profile.badgeLock),
    });
    // The same two accounts wearsGoldBadge names in the app.
    if (name === 'Megalodon' && ['riftn', 'assistant'].includes(String(profile.username || '').replace(/^@/, '').toLowerCase())) badges.push(GOLD);
    else if (name) {
      const slug = name.toLowerCase().replace(/ /g, '-');
      const bounds = name === 'Killer Whale' ? [19, 17, 109, 121] : badgePosterBounds[name];
      if (bounds) badges.push({ kind: 'staking', name, slug, bounds, ink: badgeInk[name], canvas: 128 });
    }
  }
  const equipped = progress?.cards?.find(card => card.id === progress.selectedBadgeId && card.earnedAt);
  if (progress?.totalStreams > 0 && equipped && STREAMER_BADGE_IDS.includes(equipped.id)) {
    const { left, top, right, bottom } = streamerBadgeBounds(equipped.id, 'system');
    badges.push({ kind: 'streamer', name: equipped.id, bounds: [left, top, right, bottom], canvas: 120 });
  }
  if (isNew) badges.push({ kind: 'new', name: 'New' });
  return badges;
}

/** Only called after the anonymous post has passed all public-content gates. */
export async function loadPostShareDetails(data, { rows, price } = {}) {
  const [account, pollResponse, tokenPrice] = await Promise.all([
    data.handle ? publicJson(`/account_info/${encodeURIComponent(data.handle)}`) : null,
    publicJson(`/poll/${data.tokenId}`, true),
    price?.().catch(() => null),
  ]);
  const profile = account?.status !== false ? account?.result : null;
  const { badges, complete } = await profileShareDetails(profile, rows, tokenPrice);
  return {
    ...data,
    author: plainPostText(profile?.displayName || profile?.display_name) || data.author,
    badges,
    poll: publicPollResult(pollResponse?.status !== false ? pollResponse?.result : null, data.tokenId),
    detailsComplete: !!account && !!pollResponse && complete,
  };
}

export async function profileShareDetails(profile, rows, tokenPrice) {
  const rawAddress = profile?.address || profile?.wallet_address;
  const address = typeof rawAddress === 'string' && /^0x[\da-f]{40}$/i.test(rawAddress) ? rawAddress.toLowerCase() : '';
  const [progress, memberRows, ticks] = address ? await Promise.all([
    loadStreamerCollection(async collection => {
      const response = await publicJson(`/live/creator/${address}/progress?collection=${collection}`);
      return response?.result ?? response;
    }),
    rows?.(`new_members?select=joined_at&wallet_address=eq.${address}&joined_at=gte.${encodeURIComponent(new Date(Date.now() - 30 * 86400000).toISOString())}&limit=1`).catch(() => null),
    premiumTicks([address]),
  ]) : [null, [], []];
  return {
    badges: publicProfileBadges(profile, progress, tokenPrice?.prices?.DHB, !!memberRows?.length, !!ticks?.length),
    complete: !address || (!!progress && Array.isArray(memberRows) && !!ticks),
  };
}

export function streamerShareSvg(badge) {
  return streamerBadgeSvg(badge.name, 'system', true, `share-${badge.name}`, 'compact');
}
