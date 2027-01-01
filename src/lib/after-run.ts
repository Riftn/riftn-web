/**
 * The leaderboard at the end of a game: the top players, and your own place
 * when it is further down.
 */
import { useEffect, useRef, type RefObject } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { afterRun, arcadeBoards, ONLINE_GAMES, SCORED_GAMES, WON_GAMES, type AfterRun } from '@/lib/api/dehub/arcade-boards';
import { fetchChessLadder } from '@/lib/api/arcade-leaderboard';
import { fetchArenaBoard, type ArenaBoardRow } from '@/lib/arena/arena-session';
import { getAccountSummaries, type AccountSummary } from '@/lib/api/dehub/users';
import { getPremiumAmong } from '@/lib/api/dehub/premium';
import { premiumMarkUrl, type PremiumLook } from '@/lib/name-badge-layout';
import { boardValue } from '@/components/app/arcade/board-value';
import { parseBadgeLock, type BadgeLock } from '@/lib/staking-badges';
import { getBadgeName } from '@/lib/staking-badge-rules';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { askSignIn } from '@/lib/ask-sign-in';

const TOP = 5;

export interface EndBoard {
  title: string;
  rows: {
    rank: number; name: string; value: string; avatar?: string; you: boolean;
    /** The mark by the name, as a picture for a game's own page. */
    badge?: string;
    /** Not next to the row above it. */
    apart: boolean;
    address: string; username: string | null; badgeBalance: number | string; badgeLock: BadgeLock | null;
  }[];
}

const badgePicture = (tier: string) => `${location.origin}/brand/share-badges/${tier.toLowerCase().replace(/ /g, '-')}.png`;

const has = (list: readonly string[], game: string) => list.includes(game);

/** Matches against people keep their own boards. A game against the computer doesn't count there. */
async function onlineBoard(game: string, wallet: string | null): Promise<AfterRun> {
  if (game === 'kings-gambit') {
    const rows = (await fetchChessLadder(100)).map((row, i) => ({
      rank: i + 1, total: Number(row.value), player: { address: row.wallet, username: null, displayName: null, avatarImageUrl: null },
    }));
    return { unit: 'rating', rows, you: rows.find(row => row.player.address.toLowerCase() === wallet) ?? null };
  }
  const { top, me } = await fetchArenaBoard();
  const line = (row: ArenaBoardRow, rank: number) => ({
    rank, total: row.kills, player: { address: row.address ?? '', username: row.username, displayName: row.name, avatarImageUrl: row.avatarImageUrl },
  });
  return { unit: 'kills', rows: top.map((row, i) => line(row, row.rank ?? i + 1)), you: me?.rank ? line(me, me.rank) : null };
}

/** Null when nobody is on the board yet. */
export async function endBoard(t: TFunction, game: string, wallet: string | null, scores?: number[]): Promise<EndBoard | null> {
  const board: AfterRun = has(ONLINE_GAMES, game) ? await onlineBoard(game, wallet) : wallet ? await afterRun(game, scores) : { ...(await arcadeBoards())[game], you: null };
  const top = board.rows.slice(0, TOP);
  const shown = board.you && board.you.rank > TOP ? [...top, board.you] : top;
  if (!shown.length) return null;
  const wallets = shown.map(row => row.player.address);
  const [accounts, premium] = await Promise.all([
    getAccountSummaries(wallets).catch((): AccountSummary[] => []),
    getPremiumAmong(wallets).catch(() => new Map<string, PremiumLook>()),
  ]);
  return {
    title: t(has(ONLINE_GAMES, game) ? 'arcade.topOnline' : has(SCORED_GAMES, game) ? 'arcade.bestScore' : has(WON_GAMES, game) ? 'arcade.mostWins' : 'arcade.mostTime'),
    rows: shown.map(({ rank, player: listed, total }) => {
      const address = listed.address.toLowerCase(), look = premium.get(address);
      const account = accounts.find(one => one.address.toLowerCase() === address), lock = parseBadgeLock(account?.badgeLock);
      // The chess ladder only knows wallets.
      const player = listed.username ? listed : { ...listed, username: account?.username ?? null, displayName: account?.displayName ?? listed.displayName, avatarImageUrl: account?.avatarImageUrl ?? listed.avatarImageUrl };
      const badge = getBadgeName(account?.badgeBalance ?? 0, player.username, { username: player.username, lock });
      return {
        address, username: player.username, badgeBalance: account?.badgeBalance ?? 0, badgeLock: lock,
        rank, name: personName(player), value: boardValue(t, board.unit, total),
        avatar: player.avatarImageUrl ? buildAvatarUrl(player.address, player.avatarImageUrl) : undefined,
        badge: look ? premiumMarkUrl(look) : badge ? badgePicture(badge) : undefined,
        you: address === wallet, apart: rank > TOP + 1,
      };
    }),
  };
}

/** Answers a framed game that asks for its board when a run ends. The game's half is public/arcade/after-run.js. */
export function useAfterRun(source: string | undefined, game: string, frame: RefObject<HTMLIFrameElement>, wallet: string | null): void {
  const { t } = useTranslation();
  // The run on screen, sent again when its player signs in to keep it.
  const last = useRef<{ from: MessageEventSource; scores: number[] } | null>(null);
  useEffect(() => {
    if (!source) return;
    const show = async (run: NonNullable<typeof last.current>) => {
      const board = await endBoard(t, game, wallet, run.scores).catch(() => null);
      const title = board?.title ?? t('arcade.bestScore');
      // The words are still on their way: this runs again once they are here.
      const keeps = !has(ONLINE_GAMES, game);
      if (last.current !== run || !title || (!board && (wallet || !keeps))) return;
      (run.from as Window).postMessage({
        source: 'arcade-board', title, rows: (board?.rows ?? []).map(({ rank, name, value, avatar, badge, you, apart }) => ({ rank, name, value, avatar, badge, you, apart })), signIn: wallet || !keeps ? undefined : t('arcade.signInForBoard'),
      }, '*');
    };
    if (last.current) void show(last.current);
    const onMessage = (event: MessageEvent<{ source?: string; type?: string; scores?: unknown } | null>) => {
      const message = event.data;
      if (!event.source || event.source !== frame.current?.contentWindow || message?.source !== source) return;
      const scores = Array.isArray(message.scores) ? message.scores.filter(score => Number.isFinite(score)) as number[] : [];
      if (message.type === 'over') void show(last.current = { from: event.source, scores });
      else if (message.type === 'best' && wallet && !has(ONLINE_GAMES, game)) void afterRun(game, scores).catch(() => undefined);
      else if (message.type === 'sign-in') askSignIn();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [source, game, frame, wallet, t]);
}
