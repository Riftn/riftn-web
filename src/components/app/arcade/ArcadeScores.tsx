import { useEffect, useState } from 'react';
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Back from '@/components/ui/cut-icons/back';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PageRowsLoading } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { profileAvatar, useWalletProfilesState } from '@/hooks/use-wallet-profiles';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { getPremiumAmong } from '@/lib/api/dehub/premium';
import { getBadgeUrl, type BadgeLock } from '@/lib/staking-badges';
import { premiumMarkUrl, type PremiumLook } from '@/lib/name-badge-layout';
import { personName, personUsername } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { formatCount } from '@/lib/format-count';
import { fresh, smallArt } from './arcade-view';
import type { ArcadePlace } from './arcade-places';
import { TIMED_GAMES, WON_GAMES } from '@/lib/api/dehub/arcade-boards';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { ALL_GAMES, everyGame, holders, scoreGames, TOP, type Score } from './score-sources';
import type { Marquee, MarqueeRow, Sight } from './street/marquee';

interface Props {
  places: ArcadePlace[];
  wallet?: string | null;
  /** null closes the board, an empty string opens the directory. */
  selected: string | null;
  select: (id: string | null) => void;
  paint?: (sign: Marquee) => void;
  /** How the street's sign is seen right now. */
  inSight?: Sight;
  narrow?: boolean;
  /** Pages turned by hand on the sign. */
  page?: number;
  person?: (username: string) => void;
}

/** How long the street's sign stays on one game. */
const SIGN_MS = 8000, FAR_MS = 5000;
const nobody: Record<string, PremiumLook> = {};
const arrow = <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />;
const line = 'flex min-h-12 w-full min-w-0 items-center gap-3 py-2 text-start text-sm';
const message = (event: string) => (window as Window & { ReactNativeWebView?: { postMessage: (s: string) => void } })
  .ReactNativeWebView?.postMessage('arcade:boards:' + event);

export default function ArcadeScores({ places, wallet, selected, select, paint, inSight, narrow, page = 0, person }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = selected !== null;
  const [present, setPresent] = useState(!document.hidden);
  const [day, setDay] = useState(false);
  const [symbol, setSymbol] = useState('');
  const [turn, setTurn] = useState(0);
  const games = scoreGames(places);
  const index = games.findIndex(game => game.id === selected);
  const game = games[index];
  const all = selected === ALL_GAMES;
  const coin = game?.id === 'playcoins' ? symbol : '';
  const active = present && (open || !!inSight || !!paint);
  const watched = open || !!inSight;

  useEffect(() => {
    let covered = false;
    const visibility = () => setPresent(!covered && !document.hidden);
    const hide = () => { covered = true; visibility(); };
    const show = () => { covered = false; visibility(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('arcade:covered', hide);
    window.addEventListener('arcade:outside', show);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('arcade:covered', hide);
      window.removeEventListener('arcade:outside', show);
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    message('open');
    return () => message('closed');
  }, [open]);
  useEffect(() => { setDay(false); setSymbol(''); }, [selected]);
  useEffect(() => {
    if (!open) return;
    const back = () => { if (coin) setSymbol(''); else select(game || all ? '' : null); };
    window.addEventListener('arcade:boards-back', back);
    return () => window.removeEventListener('arcade:boards-back', back);
  }, [open, coin, game, all, select]);

  // One observer per game. Keep failures isolated and never run a score request on the street's startup path.
  const results = useQueries({ queries: games.map(({ id, read }) => ({
    queryKey: ['arcade-standings', id],
    queryFn: ({ signal }: { signal: AbortSignal }) => read(signal),
    enabled: active && (!!paint || !game || game.id === id),
    staleTime: 15_000, retry: false,
    refetchInterval: !watched ? false as const : id === 'kings-gambit' ? 60_000 : 30_000,
    refetchIntervalInBackground: false,
  })) });
  const held = useQuery({
    queryKey: ['arcade-coin-holders', coin], queryFn: () => holders(coin),
    enabled: active && !!coin, staleTime: 15_000, retry: false, refetchInterval: 30_000,
  });
  // The top 3 of each game wear their face and badge.
  const accounts = results.flatMap(result => (result.data?.rows ?? []).flatMap((row, i) => row.wallet && (!row.name || i < TOP) ? [row.wallet] : []));
  const { profiles, waiting } = useWalletProfilesState(accounts);
  const who = (row: Score) => {
    const profile = row.wallet ? profiles[row.wallet] : undefined;
    if (profile && profile.isBanned) return { name: '', username: '' };
    return {
      name: row.name || (profile ? personName(profile, '') : ''),
      username: row.username || (profile ? personUsername(profile) : ''),
    };
  };
  const played = ({ time = 0 }: Score, short?: boolean) => {
    const minutes = Math.max(1, Math.floor(time / 60_000)), h = Math.floor(minutes / 60), m = minutes % 60;
    if (!h) return t('leaderboard.liveMinutes', { m });
    return short || !m ? t('leaderboard.liveHoursOnly', { h: formatCount(h) }) : t('leaderboard.liveHours', { h: formatCount(h), m });
  };
  const total: { rows: Score[]; loading: boolean } = {
    // A half read table would shuffle as the rest arrives.
    loading: results.some(result => result.isPending) || results.some(result => result.data?.rows.some(row => row.wallet && !row.name && waiting(row.wallet))),
    rows: everyGame(results.map((result, i) => games[i].id === 'playcoins' ? [] :
      (result.data?.rows ?? []).map(row => ({ ...who(row), rank: row.rank, wallet: row.wallet })))),
  };
  const title = t('leaderboard.title');
  const label = (id: string, place: ArcadePlace) => id === 'playcoins' ? t('games.playcoins.title') : place.title;
  const leader = total.rows[0];
  const allRow = { id: ALL_GAMES, title: t('arcade.allGames'), name: total.loading ? '' : leader?.name ?? '', value: total.loading ? '' : leader?.value ?? '', loading: total.loading };
  const lines = games.map(({ id, place }, i) => {
      const result = results[i], first = result.data?.rows[0];
      return {
        id, title: label(id, place), name: first ? who(first).name : '',
        value: first?.time ? played(first, true) : first ? (first.value.length > 6 ? formatCount(first.value) : first.value) : '',
        loading: result.isPending || !!(first?.wallet && !first.name && waiting(first.wallet)),
      };
    });
  const wallets = [...new Set([...accounts, ...total.rows.slice(0, TOP).flatMap(row => row.wallet ? [row.wallet] : [])].map(one => one.toLowerCase()))].sort();
  const { data: premium = nobody } = useQuery({
    queryKey: ['arcade-score-premium', wallets.join()],
    queryFn: async () => Object.fromEntries(await getPremiumAmong(wallets)),
    enabled: !!paint && active && wallets.length > 0, staleTime: 10 * 60_000, retry: false, placeholderData: keepPreviousData,
  });
  // One page per game. A game nobody has played yet has nothing to show.
  const pages = [
    { ...allRow, logo: undefined, scores: total.loading ? [] : total.rows },
    ...games.map(({ id, place }, i) => ({ id: id as string, title: label(id, place), logo: fresh(`/arcade/signs/${id}.svg`), scores: lines[i].loading ? [] : results[i].data?.rows ?? [] })),
  ].filter(one => one.scores.length);
  const at = pages[(((turn + page) % pages.length) + pages.length) % pages.length];
  const face = (row: Score, i: number): MarqueeRow => {
    const { name, username } = who(row), profile = row.wallet ? profiles[row.wallet] : undefined;
    const look = premium[row.wallet?.toLowerCase() ?? ''];
    return {
      rank: row.rank, name, value: row.time ? played(row, true) : row.value.length > 6 ? formatCount(row.value) : row.value,
      ...(i < TOP && row.wallet && {
        avatar: profileAvatar(profile, row.wallet),
        badge: look ? premiumMarkUrl(look) : (profile && getBadgeUrl(profile.badgeBalance, username, { username, lock: profile.badgeLock as BadgeLock | null })) || undefined,
      }),
    };
  };
  const far = inSight === 'far';
  const sign: Marquee = at
    ? { id: at.id, title: at.title, logo: at.logo, big: far || narrow, turns: pages.length > 1, rows: at.scores.map(face).filter(row => row.name) }
    : { id: '', title, rows: [] };
  useEffect(() => { paint?.(sign); });
  const turning = active && !!inSight && !open && pages.length > 1;
  useEffect(() => {
    if (!turning || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setTurn(now => now + 1), far ? FAR_MS : SIGN_MS);
    return () => window.clearInterval(timer);
    // A page turned by hand gets its full time too.
  }, [turning, far, page]);

  if (!open) return null;
  const result = coin ? held : results[index];
  const daily = game?.id === 'chestard' && result?.data?.daily;
  const rows = all ? total.rows : day && daily ? daily : result?.data?.rows;
  const headings: Record<string, string> = {
    ...Object.fromEntries(WON_GAMES.map(id => [id, t('arcade.mostWins')])),
    ...Object.fromEntries(TIMED_GAMES.map(id => [id, t('arcade.mostTime')])),
    'street-slayer': t('arcade.streetSlayerBoardTitle'),
    'kings-gambit': t('arcade.kingsGambitBoardTitle'),
    chestard: t('games.chestard.boardTitle'),
    'claude-of-duty': t('arena.topPlayers'),
    sillycoin: t('games.sillycoin.boardTitle'),
    streamwich: t('games.streamwich.boardTitle'),
    playcoins: coin ? t('games.playcoins.holdersTitle') : t('games.playcoins.boardTitle'),
  };
  // The arrows pass over games nobody has a score in yet.
  const order = [ALL_GAMES, ...games.flatMap(({ id }, i) => id === selected || results[i].data?.rows.length !== 0 ? [id as string] : [])];
  const step = (way: number) => select(order[(order.indexOf(selected) + way + order.length) % order.length]);
  const visit = (username: string) => {
    if (person) person(username);
    else { select(null); navigate(profilePath(username)); }
  };
  const empty = <AppState size="drawer" icon="arcade" title={t('games.chestard.boardEmpty')}
    primaryAction={{ label: t('common.back'), onClick: () => coin ? setSymbol('') : select(game || all ? '' : null) }} />;
  return (
    <Dialog open onOpenChange={next => { if (!next) select(null); }}>
      <DialogContent aria-describedby={undefined} className="flex h-[min(680px,86dvh)] flex-col gap-2 overflow-hidden p-4 pb-[calc(1rem+max(env(safe-area-inset-bottom),var(--street-bottom,0px)))]">
        <DialogTitle className="flex min-h-8 items-center gap-1 pe-10 text-lg font-bold">
          {(game || all) && <button type="button" className="-my-1.5 -ms-3 grid size-11 shrink-0 place-items-center" aria-label={t('common.back')} onClick={() => coin ? setSymbol('') : select('')}>
            <Back className="size-5 rtl:rotate-180" aria-hidden />
          </button>}
          <span className="min-w-0 flex-1 truncate">{coin || (game ? label(game.id, game.place) : all ? allRow.title : title)}</span>
          {(game || all) && !coin && ([[-1, t('common.previous'), ChevronLeft], [1, t('common.next'), ChevronRight]] as const).map(([way, words, Way]) => (
            <button key={way} type="button" className="-my-1.5 grid size-11 shrink-0 place-items-center" aria-label={words} onClick={() => step(way)}>
              <Way className="size-5 rtl:rotate-180" aria-hidden />
            </button>
          ))}
        </DialogTitle>
        {!game && !all ? (
          <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
            {!games.length && empty}
            {!!games.length && <button type="button" onClick={() => select(ALL_GAMES)} className={line}>
              <span className="grid h-8 w-12 shrink-0 place-items-center"><ThemedIcon icon="trophy" alt="" className="size-6 object-contain" /></span>
              <span className="min-w-0 flex-1 truncate font-semibold">{allRow.title}</span>
              {allRow.loading ? <span className="h-3 w-16 rounded bg-muted" /> : <>
                <bdi className="max-w-[30%] truncate text-muted-foreground">{allRow.name}</bdi>
                <bdi className="shrink-0 font-semibold tabular-nums">{allRow.value}</bdi>
              </>}
              {arrow}
            </button>}
            {games.map(({ id, place }, i) => {
              const lead = lines[i];
              return <button type="button" key={id} onClick={() => select(id)} className={line}>
                <img alt="" className="h-8 w-12 shrink-0 rounded-md object-cover" src={smallArt(place.art) ?? place.art} />
                <span className="min-w-0 flex-1 truncate font-semibold">{lead.title}</span>
                {lead.loading ? <span className="h-3 w-16 rounded bg-muted" /> : <>
                  <bdi className="max-w-[30%] truncate text-muted-foreground">{lead.name}</bdi>
                  <bdi className="shrink-0 font-semibold tabular-nums">{lead.value}</bdi>
                </>}
                {arrow}
              </button>;
            })}
          </div>
        ) : (
          <>
            {daily ? <div className="flex gap-4 text-sm">
              {[headings[game.id], t('games.chestard.dailyTitle')].map((text, i) => (
                <button key={i} type="button" className="min-h-11 text-muted-foreground aria-pressed:font-bold aria-pressed:text-foreground" aria-pressed={day === !!i} onClick={() => setDay(!!i)}>{text}</button>
              ))}
            </div> : <h3 className="text-sm text-muted-foreground">{all ? t('arcade.allGamesRule') : headings[game.id]}</h3>}
            <div key={selected + coin + day} className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
              {(all ? total.loading : result.isPending) ? <PageRowsLoading rows={8} bare /> : !all && result.isLoadingError ?
                <LoadFailed onRetry={() => result.refetch()} busy={result.isFetching} /> : !rows?.length ? empty :
                rows.map((row, i) => {
                  const { name, username } = who(row);
                  const profile = row.wallet ? profiles[row.wallet] : undefined, podium = i < TOP && !!row.wallet;
                  const own = !!wallet && row.wallet?.toLowerCase() === wallet;
                  const values = <>
                    <span className="w-6 shrink-0 text-center tabular-nums text-muted-foreground">{row.rank}</span>
                    {podium && <Avatar className="size-10 shrink-0">
                      <AvatarImage src={profileAvatar(profile, row.wallet!)} alt="" className="object-cover" />
                      <AvatarFallback aria-hidden="true" className="text-xs text-muted-foreground">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
                    </Avatar>}
                    {podium && name
                      ? <BadgedName wrapperClassName="flex-1" className="font-semibold" address={row.wallet} username={username} badgeBalance={profile?.badgeBalance ?? 0} badgeLock={profile?.badgeLock as BadgeLock | null}>{name}</BadgedName>
                      : <bdi className="min-w-0 flex-1 truncate font-semibold">{name || (row.wallet && waiting(row.wallet) ? '' : '—')}</bdi>}
                    {own && <span className="text-xs text-muted-foreground">{t('leaderboard.you')}</span>}
                    {row.provisional && <span className="truncate text-xs text-muted-foreground">{t('leaderboard.provisional')}</span>}
                    <bdi className="shrink-0 font-semibold tabular-nums">{all ? t('arcade.points', { count: Number(row.value), shown: row.value }) : row.time ? played(row) : game.id === 'claude-of-duty' ? t('arena.kills', { count: Number(row.value), shown: row.value }) : row.value}</bdi>
                  </>;
                  return row.coin || username
                    ? <button type="button" key={i} className={line} onClick={() => row.coin ? setSymbol(row.coin) : visit(username)}>{values}{arrow}</button>
                    : <div key={i} className={line}>{values}<span className="size-4" /></div>;
                })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
