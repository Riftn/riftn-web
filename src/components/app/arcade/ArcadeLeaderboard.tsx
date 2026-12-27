/**
 * One board, either kind.
 * =======================
 * The arcade has two leaderboards that are nothing alike underneath — an Elo
 * ladder derived from refereed chess matches, and a run board of best attempts
 * at a brawler — and exactly alike on screen: rank, player, figure, what the
 * figure was made of. `lib/api/arcade-leaderboard` normalises both to
 * {@link ArcadeBoardRow}, so this component knows about neither game.
 *
 * Which board a game has, and what its figure is called, comes from the
 * registry (`config/arcade-games`). A game with no `leaderboard` entry renders
 * nothing at all rather than an empty board — three of the five are worlds to
 * walk around in, and ranking a walk would be inventing a competition.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { NameBadge } from '@/components/app/NameBadge';
import { PageRowsLoading } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { usePersonName } from '@/hooks/use-person-name';
import { profileAvatar, useWalletProfiles } from '@/hooks/use-wallet-profiles';
import type { DeHubUser } from '@/lib/api/dehub/types';
import { fetchChessLadder, fetchRunBoard, type ArcadeBoardRow } from '@/lib/api/arcade-leaderboard';
import { profilePath } from '@/lib/profile-path';
import { getArcadeGame } from '@/config/arcade-games';
import { cn } from '@/lib/utils';
import { LoadFailed } from '@/components/app/LoadFailed';

/** Gold, silver, bronze, then nothing — the rank chip's colour. */
const PODIUM = ['text-amber-300', 'text-zinc-300', 'text-amber-600'];

function BoardRow({
  row,
  rank,
  mine,
  profile,
}: {
  row: ArcadeBoardRow;
  rank: number;
  mine: boolean;
  profile?: DeHubUser;
}) {
  const { t } = useTranslation();
  const name = usePersonName(row.wallet, profile);
  const avatarUrl = profileAvatar(profile, row.wallet);
  const detail = row.detail.map((part) => t(part.key, part.params)).join(' · ');

  return (
    <Link to={profilePath(profile?.username || row.wallet)} className="flex items-center gap-3 py-2.5">
      <span
        className={cn(
          'w-6 shrink-0 text-center text-xs font-bold tabular-nums',
          PODIUM[rank - 1] ?? 'text-zinc-400',
        )}
      >
        {rank}
      </span>

      <Avatar className="h-8 w-8 shrink-0">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
        <AvatarFallback className="bg-zinc-800 text-xs font-medium text-white">
          {name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-medium text-white">
          <span className="inline-flex items-baseline gap-1 min-w-0 truncate">
            {name}
            <NameBadge address={row.wallet} badgeBalance={profile?.badgeBalance} username={profile?.username} />
          </span>
          {mine ? <span className="shrink-0 text-xs font-normal text-zinc-400">{t('leaderboard.you')}</span> : null}
        </p>
        <p className="truncate text-xs text-zinc-400">{detail}</p>
      </div>

      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums text-white">{row.value}</p>
        {row.provisional ? (
          // Said out loud rather than hidden: a 1400 off three games and a 1400
          // off sixty are not the same claim, and the board should not let the
          // first borrow the second's authority.
          <p className="text-xs text-zinc-400">{t('leaderboard.provisional')}</p>
        ) : null}
      </div>
    </Link>
  );
}

export function ArcadeLeaderboard({
  slug,
  wallet,
  limit = 10,
  className,
}: {
  slug: string;
  /** The signed-in player, lowercased, so their own row can be marked. */
  wallet?: string | null;
  limit?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const game = getArcadeGame(slug);
  const board = game?.leaderboard;

  const { data: rows = [], isLoading, isLoadingError, isFetching, refetch } = useQuery({
    queryKey: ['arcade-board', slug, limit],
    queryFn: () => (board?.kind === 'ladder' ? fetchChessLadder(limit) : fetchRunBoard(slug, limit)),
    enabled: Boolean(board),
    // The chess ladder replays every finished match on each call, and neither
    // board changes between one player's runs. A minute of staleness costs
    // nothing and saves the replay.
    staleTime: 60_000,
  });

  // One enrichment pass for the whole board rather than one per row: the rows
  // are a list of addresses and the profiles are a list of people, and the
  // hook keys on the address alone so a player already fetched by the lobby
  // costs nothing here.
  const wallets = useMemo(() => rows.map((row) => row.wallet), [rows]);
  const profiles = useWalletProfiles(wallets);

  if (!game || !board) return null;

  return (
    <section className={cn('space-y-2', className)}>
      <div className="flex items-center gap-2">
        <ThemedIcon icon="trophy" alt="" className="h-5 w-5 shrink-0 object-contain opacity-70" />
        <h3 className="text-sm font-semibold text-white">{t(board.valueLabelKey)}</h3>
      </div>
      {isLoading ? (
        <PageRowsLoading rows={3} bare />
      ) : isLoadingError ? (
        <LoadFailed onRetry={refetch} busy={isFetching} />
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-300">{t(board.emptyLineKey)}</p>
      ) : (
        <div className="divide-y divide-white/10">
          {rows.map((row, index) => (
            <BoardRow
              key={row.wallet}
              row={row}
              rank={index + 1}
              mine={Boolean(wallet) && row.wallet === wallet}
              profile={profiles[row.wallet]}
            />
          ))}
        </div>
      )}
    </section>
  );
}
