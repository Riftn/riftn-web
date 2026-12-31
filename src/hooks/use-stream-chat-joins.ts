import { tipSender } from '@/lib/live/tip-sender';
import { LIVE_REACTION_EMOJI, liveReactionType } from '@/lib/live/reaction-flow';
import { useEffect, useState } from 'react';
import { getStreamActivities, type StreamActivity } from '@/lib/api/dehub/livestream';
import { watchLiveRoomEvents, watchStreamGifts, watchStreamJoins } from '@/lib/api/dehub/stream-presence';
import { personName } from '@/lib/person-name';

/**
 * Keep the FIRST arrival per identified viewer; reconnects are not new people.
 * The socket re-emits a join on every reconnect, and keeping the latest copy
 * moved a viewer's arrival below the tip they had already sent. Anything that
 * is not a join (a gift) passes through untouched, in time order.
 */
export function uniqueStreamJoins(joins: StreamActivity[]): StreamActivity[] {
  const seen = new Set<string>();
  const ids = new Set<string>();
  return [...joins].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)).filter((moment) => {
    // A gift can reach the socket twice (the gateway's broadcast and the
    // sender's own echo) under the same tx hash.
    if (ids.has(moment.id)) return false;
    ids.add(moment.id);
    if (moment.type !== 'join') return true;
    const address = moment.address?.toLowerCase();
    if (!address) return true;
    if (seen.has(address)) return false;
    seen.add(address);
    return true;
  });
}

const MOMENT_CAP = 300;

/** Trim without letting like bursts push arrivals and gifts out: the oldest likes go first. */
export function capMoments(rows: StreamActivity[], cap = MOMENT_CAP): StreamActivity[] {
  if (rows.length <= cap) return rows;
  let excess = rows.length - cap;
  const kept = rows.filter((row) => {
    if (excess > 0 && row.type === 'reaction') { excess -= 1; return false; }
    return true;
  });
  return kept.length > cap ? kept.slice(-cap) : kept;
}

export function appendMoment(rows: StreamActivity[], event: StreamActivity): StreamActivity[] {
  if (event.type === 'reaction') {
    // A burst grows the line where it already is, so the lines around it never shift.
    const previous = rows.slice().reverse().find(row => row.type === 'reaction' && row.address === event.address &&
      row.reactionEmoji === event.reactionEmoji &&
      Date.parse(event.timestamp) - Date.parse(row.lastAt ?? row.timestamp) <= 3000);
    if (previous) return rows.map(row => row === previous
      ? { ...row, taps: (row.taps ?? 1) + (event.taps ?? 1), lastAt: event.timestamp } : row);
    return capMoments([...rows, event]);
  }
  if (event.type === 'gift') {
    const existing = rows.find(row => row.id === event.id);
    if (existing) {
      const anonymous = existing.anonymous || event.anonymous;
      const displayName = anonymous ? undefined : event.displayName || existing.displayName;
      return rows.map(row => row === existing ? {
        ...row, anonymous, displayName, giftAmount: event.giftAmount,
        username: anonymous ? undefined : displayName || event.username || row.username,
        address: anonymous ? '' : row.address, avatarUrl: anonymous ? undefined : row.avatarUrl || event.avatarUrl,
        message: event.message || row.message,
      } : row);
    }
  }
  // A whale opening the live after watching it from the feed: this is the line to greet.
  if (event.arrival) {
    const who = event.address.toLowerCase();
    return capMoments([...rows.filter(row => row.type !== 'join' || row.address?.toLowerCase() !== who), event]);
  }
  return capMoments(uniqueStreamJoins([...rows, event]));
}

const isMoment = (a: StreamActivity) => a.type === 'join' || a.type === 'gift' || (a.type === 'reaction' && !!a.reactionEmoji);

/**
 * Everything a viewer coming back to the live should see again: arrivals and
 * tips, plus the like lines ("sent 10x ❤️"). Likes are asked for on their own
 * page so a tapping crowd can't push the joins and tips out of the 200 lines.
 */
export async function loadChatMoments(streamId: string): Promise<StreamActivity[]> {
  const [main, likes] = await Promise.all([
    getStreamActivities(streamId, { unit: 200, exclude: ['REACTION', 'MESSAGE', 'LEFT'] }),
    getStreamActivities(streamId, { unit: 200, type: 'REACTION' }).catch(() => ({ result: [] as StreamActivity[] })),
  ]);
  const ordered = uniqueStreamJoins([...main.result, ...likes.result].filter(isMoment));
  // Recorded taps from one burst become one growing line, the way they looked live.
  return ordered.reduce<StreamActivity[]>((rows, moment) =>
    moment.type === 'reaction' ? appendMoment(rows, moment) : [...rows, moment], []);
}

/** The same event, seen once in the initial request and once from the socket. */
function alreadyRecorded(history: StreamActivity[], event: StreamActivity): boolean {
  return history.some((a) => {
    if (a.type !== event.type) return false;
    if (event.type === 'gift' && a.id.startsWith('gift:')) return false;
    return a.address.toLowerCase() === event.address.toLowerCase() &&
      Math.abs(Date.parse(a.timestamp) - Date.parse(event.timestamp)) < 2000;
  });
}

/**
 * Seed the recorded arrivals and gifts, then append every one that lands while
 * this chat is open. Gifts ride here too: the app has always shown a tip as a
 * line in the chat, and the web chat showed only the joins around it.
 */
export function useStreamChatJoins(streamId?: string, offline = false): StreamActivity[] {
  return useStreamChatMoments(streamId, offline).joins;
}

/** The same, with whether the recorded ones are in. */
export function useStreamChatMoments(streamId?: string, offline = false): { joins: StreamActivity[]; loaded: boolean } {
  const [state, setState] = useState<{ streamId?: string; joins: StreamActivity[]; loaded?: boolean }>({ joins: [] });
  useEffect(() => {
    setState({ streamId, joins: [] });
    if (!streamId) return;
    let cancelled = false;
    let sequence = 0;
    const pending: StreamActivity[] = [];
    let loaded = false;
    const push = (event: StreamActivity) => {
      if (!loaded) pending.push(event);
      else setState((prev) => ({ streamId, joins: appendMoment(prev.joins, event), loaded: true }));
    };
    const joins = offline ? null : watchStreamJoins(streamId, (user, arrival) => {
      push({
        id: `arrival:${streamId}:${++sequence}`,
        type: 'join', address: user.address || '',
        username: user.displayName || user.username,
        avatarUrl: user.avatarImageUrl || undefined,
        badgeBalance: user.badgeBalance, badgeLock: user.badgeLock, arrival: arrival && !!user.address,
        timestamp: new Date().toISOString(),
      });
    });
    const gifts = offline ? null : watchStreamGifts(streamId, (gift) => {
      push({
        id: gift.transactionHash ? `gift:${gift.transactionHash}` : `gift:${streamId}:${++sequence}`,
        type: 'gift', address: gift.anonymous ? '' : gift.address || '',
        anonymous: gift.anonymous, displayName: gift.displayName,
        username: gift.username, avatarUrl: gift.anonymous ? undefined : gift.avatarImageUrl,
        message: gift.message,
        giftAmount: gift.amount,
        giftCurrency: 'DHB',
        timestamp: new Date().toISOString(),
      });
    });
    // Gifted subscriptions: one line per checkout, however many it bought.
    const giftSubs = offline ? null : watchLiveRoomEvents(streamId, (event) => {
      if (event.type === 'follow') {
        const { address, displayName, username, avatarImageUrl } = event.user;
        if (!displayName && !username) return;
        push({
          id: `follow:${streamId}:${address || username || displayName}`, type: 'follow',
          address: address || '', username: displayName || username,
          avatarUrl: avatarImageUrl || undefined, timestamp: new Date().toISOString(),
        });
        return;
      }
      if (event.type === 'reaction') {
        const type = liveReactionType(event.reactionType);
        if (!type || !event.user.address) return;
        push({
          id: `reaction:${streamId}:${++sequence}`, type: 'reaction',
          address: event.user.address.toLowerCase(), username: event.user.displayName || event.user.username,
          avatarUrl: event.user.avatarImageUrl || undefined, reactionEmoji: LIVE_REACTION_EMOJI[type],
          taps: event.taps ?? 1, timestamp: new Date().toISOString(),
        });
        return;
      }
      if (event.type === 'tipConfirmed' && event.transactionHash) {
        const sender = tipSender(event.user, undefined, event);
        push({
          id: `gift:${event.transactionHash}`, type: 'gift', address: sender.anonymous ? '' : event.address,
          ...sender, avatarUrl: sender.anonymous ? undefined : event.user?.avatarImageUrl, message: event.message,
          giftAmount: event.paidAmount, giftCurrency: 'DHB', timestamp: new Date().toISOString(),
        });
        return;
      }
      // A viewer spending channel points: one line, the reward and what they typed.
      if (event.type === 'reward') {
        push({
          id: `reward:${event.id}`,
          type: 'reward', address: event.user.address || '',
          username: event.user.displayName || event.user.username,
          avatarUrl: event.user.avatarImageUrl || undefined,
          rewardTitle: event.title,
          message: event.text || undefined,
          timestamp: new Date().toISOString(),
        });
        return;
      }
      // One viewer giving another channel points.
      if (event.type === 'pointsGift') {
        push({
          id: `pointsGift:${event.id}`,
          type: 'pointsGift', address: event.user.address || '',
          username: event.user.displayName || event.user.username,
          avatarUrl: event.user.avatarImageUrl || undefined,
          pointsAmount: event.amount,
          recipientName: personName(event.to),
          timestamp: new Date().toISOString(),
        });
        return;
      }
      if (event.type !== 'giftSub') return;
      push({
        id: `giftSub:${streamId}:${++sequence}`,
        type: 'giftSub', address: event.user.address || '',
        username: event.user.displayName || event.user.username,
        avatarUrl: event.user.avatarImageUrl || undefined,
        giftCount: event.count,
        timestamp: new Date().toISOString(),
      });
    });
    loadChatMoments(streamId).then((history) => {
      if (cancelled) return;
      const fresh = pending.filter((event) => event.arrival || !alreadyRecorded(history, event));
      setState({ streamId, joins: capMoments(fresh.reduce(appendMoment, history)), loaded: true });
    }).catch(() => {
      if (!cancelled) setState({ streamId, joins: capMoments(pending.reduce<StreamActivity[]>(appendMoment, [])), loaded: true });
    }).finally(() => { loaded = true; });
    return () => { cancelled = true; joins?.leave(); gifts?.leave(); giftSubs?.leave(); };
  }, [streamId, offline]);
  return state.streamId === streamId ? { joins: state.joins, loaded: !streamId || !!state.loaded } : NOT_YET;
}

const NOT_YET = { joins: [] as StreamActivity[], loaded: false };
