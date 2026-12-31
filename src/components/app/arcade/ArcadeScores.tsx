import { useEffect, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import Back from '@/components/ui/cut-icons/back';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PageRowsLoading } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { useWalletProfilesState } from '@/hooks/use-wallet-profiles';
import { personName, personUsername } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { formatCount } from '@/lib/format-count';
import { smallArt } from './arcade-view';
import type { ArcadePlace } from './arcade-places';
import { TIMED_GAMES, WON_GAMES } from '@/lib/api/dehub/arcade-boards';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { ALL_GAMES, everyGame, holders, scoreGames, type Score } from './score-sources';
import type { Marquee } from './street/marquee';

interface Props {
  places: ArcadePlace[];
  wallet?: string | null;
  /** null closes the board, an empty string opens the directory. */
  selected: string | null;
  select: (id: string | null) => void;
  paint?: (sign: Marquee) => void;
  inSight?: boolean;
  person?: (username: string) => void;
}

/** Games on the street's sign at a time, under All games, and how long before the next ones. */
const SIGN_GAMES = 5, SIGN_MS = 8000;
const arrow = <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />;
const line = 'flex min-h-12 w-full min-w-0 items-center gap-3 py-2 text-start text-sm';
const message = (event: string) => (window as Window & { ReactNativeWebView?: { postMessage: (s: string) => void } })
  .ReactNativeWebView?.postMessage('arcade:boards:' + event);

export default function ArcadeScores({ places, wallet, selected, select, paint, inSight, person }: Props) {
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
  const active = present && (open || !!inSight);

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
    enabled: active && (inSight || !game || game.id === id),
    staleTime: 15_000, retry: false,
    refetchInterval: id === 'kings-gambit' ? 60_000 : 30_000,
    refetchIntervalInBackground: false,
  })) });
  const held = useQuery({
    queryKey: ['arcade-coin-holders', coin], queryFn: () => holders(coin),
    enabled: active && !!coin, staleTime: 15_000, retry: false, refetchInterval: 30_000,
  });
  const accounts = results.flatMap(result => (result.data?.rows ?? []).flatMap(row => row.wallet && !row.name ? [row.wallet] : []));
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
    loading: results.some(result => result.isPending) || accounts.some(waiting),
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
  // The sign has room for six: All games stays, the others take turns.
  const busy = lines.filter(row => row.loading || row.name);
  const turns = Math.ceil(busy.length / SIGN_GAMES);
  const from = turns > 1 ? (turn % turns) * SIGN_GAMES : 0;
  const sign: Marquee = {
    title,
    rows: games.length ? [allRow, ...Array.from({ length: Math.min(SIGN_GAMES, busy.length) }, (_, i) => busy[(from + i) % busy.length])] : [],
  };
  useEffect(() => { if (inSight && paint) paint(sign); });
  const turning = active && !open && turns > 1;
  useEffect(() => {
    if (!turning || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setTurn(now => now + 1), SIGN_MS);
    return () => window.clearInterval(timer);
  }, [turning]);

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
          <span className="truncate">{coin || (game ? label(game.id, game.place) : all ? allRow.title : title)}</span>
        </DialogTitle>
        {!game && !all ? (
          <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
            {!games.length && empty}
            {!!games.length && <button type="button" onClick={() => select(ALL_GAMES)} className={line}>
              <span className="grid h-8 w-12 shrink-0 place-items-center"><ThemedIcon icon="trophy" alt="" className="size-6 object-contain" /></span>
              <span className="min-w-0 flex-1 truncate font-semibold">{allRow.title}</span>
              {allRow.loading ? <span className="h-3 w-16 rounded bg-muted" /> : <bdi className="max-w-[30%] truncate text-muted-foreground">{allRow.name}</bdi>}
              {arrow}
            </button>}
            {games.map(({ id, place }, i) => {
              const lead = lines[i];
              return <button type="button" key={id} onClick={() => select(id)} className={line}>
                <img alt="" className="h-8 w-12 shrink-0 rounded-md object-cover" src={smallArt(place.art) ?? place.art} />
                <span className="min-w-0 flex-1 truncate font-semibold">{lead.title}</span>
                {lead.loading ? <span className="h-3 w-16 rounded bg-muted" /> : <bdi className="max-w-[30%] truncate text-muted-foreground">{lead.name}</bdi>}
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
                  const own = !!wallet && row.wallet?.toLowerCase() === wallet;
                  const values = <>
                    <span className="w-6 shrink-0 text-center tabular-nums text-muted-foreground">{row.rank}</span>
                    <bdi className="min-w-0 flex-1 truncate font-semibold">{name || (row.wallet && waiting(row.wallet) ? '' : '—')}</bdi>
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
