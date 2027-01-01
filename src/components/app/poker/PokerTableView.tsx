import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Check from '@/components/ui/cut-icons/check';
import Close from '@/components/ui/cut-icons/close';
import Mute from '@/components/ui/cut-icons/mute';
import Share from '@/components/ui/cut-icons/share';
import Volume from '@/components/ui/cut-icons/volume';
import { AppState } from '@/components/app/AppState';
import { ArcadeHead } from '@/components/app/arcade/ArcadeHead';
import { EndBoard } from '@/components/app/arcade/EndBoard';
import { arcadePane } from '@/components/app/arcade/GameList';
import { BadgedName } from '@/components/app/BadgedName';
import { GameLoading } from '@/components/app/games/GameLoading';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { pokerAct, pokerBack, pokerClosedHere, pokerJoin, pokerLeave, pokerRemove, pokerShow, pokerStart, type PokerMove, type PokerTable } from '@/lib/api/dehub/poker';
import { isMissing } from '@/lib/missing';
import { personHandle } from '@/lib/person-name';
import { spanText } from '@/lib/short-span';
import { FairCheck } from './FairCheck';
import { PastHands } from './PastHands';
import { PokerActions } from './PokerActions';
import { PokerChat, PokerStickers } from './PokerChat';
import { PokerFelt, seatName } from './PokerFelt';
import { PokerClosedHere, RoomRow, useRooms } from './PokerLobby';
import { usePokerTable, useRunOut, useSecondsTo } from './use-poker-table';
import { ShowCards } from './ShowCards';
import { useTurnSound } from './turn-sound';
import { useAutoMove } from './use-auto-move';
import { blindsText, chips, gameName } from './words';

const TABLE_URL = 'https://riftn.com/arcade/poker';

/** One line under the table when there is nothing to press. */
function useStatus(table: PokerTable, offset: number): string {
  const { t } = useTranslation();
  const { hand, seats, mySeat } = table;
  const next = useSecondsTo(hand && hand.street !== 'done' ? null : table.next.at, offset);
  const people = seats.filter((seat) => seat.address || seat.bot).length;
  if (table.status === 'closed') return t('games.poker.tableClosed', { defaultValue: 'This table has closed' });
  if (table.status === 'finished') return '';
  if (people < 2) return t('games.poker.waiting', { defaultValue: 'Waiting for one more player' });
  if (table.format === 'tournament' && table.status === 'waiting') return table.youHost ? '' : t('games.poker.hostStarts', { defaultValue: 'The host starts the tournament' });
  if (hand && hand.street !== 'done') {
    if (hand.turn === mySeat || !seats[hand.turn]) return '';
    return t('games.poker.waitingFor', { defaultValue: "{{name}}'s turn", name: seatName(seats[hand.turn]) });
  }
  const away = table.status === 'waiting' ? seats.find((seat) => seat.address && seat.away && seat.seat !== mySeat) : undefined;
  if (next === null && away) return t('games.poker.waitingBack', { defaultValue: 'Waiting for {{name}} to come back', name: seatName(away) });
  return next !== null ? t('games.poker.nextHand', { defaultValue: 'Next hand in {{time}}', time: spanText({ second: Math.max(1, next) }) }) : '';
}

export function PokerTableView({ id, wallet }: { id: string; wallet: string | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { connect } = useAuth();
  const { table, error, refetch, busy, run, dataUpdatedAt } = usePokerTable(id, wallet);
  const rooms = useRooms(wallet).data;
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const offset = table ? table.serverTime - dataUpdatedAt : 0;
  const { board, settled } = useRunOut(table?.hand ?? null, !!table);

  if (!table) {
    return (
      <div className="mx-auto max-w-3xl">
        <ArcadeHead back="/arcade/poker" title={t('games.poker.title', { defaultValue: 'Poker' })} />
        {pokerClosedHere(error) ? <PokerClosedHere /> : error ? (
          <div data-empty-panes>
            {isMissing(error) ? <AppState icon="arcade" title={t('games.poker.notFound', { defaultValue: 'This table is gone' })} /> : <LoadFailed icon="arcade" size="page" onRetry={refetch} />}
          </div>
        ) : <GameLoading board="h-[480px]" />}
      </div>
    );
  }
  return <Table table={table} {...{ wallet, busy, run, rooms, password, setPassword, checking, setChecking, offset, board, settled, connect, navigate }} />;
}

function Table({ table, wallet, busy, run, rooms, password, setPassword, checking, setChecking, offset, board, settled, connect, navigate }: {
  table: PokerTable; wallet: string | null; busy: boolean; run: ReturnType<typeof usePokerTable>['run']; rooms: ReturnType<typeof useRooms>['data'];
  password: string; setPassword: (next: string) => void; checking: boolean; setChecking: (next: boolean) => void;
  offset: number; board: number[]; settled: boolean; connect: ReturnType<typeof useAuth>['connect']; navigate: ReturnType<typeof useNavigate>;
}) {
  const { t } = useTranslation();
  const status = useStatus(table, offset);
  const { hand } = table;
  const move = (next: PokerMove) => void run(() => pokerAct(table.id, hand!.number, next));
  const { auto, pick } = useAutoMove(hand, busy, move);
  const [looking, setLooking] = useState(false);
  const sound = useTurnSound(hand?.options && !auto ? `${hand.number}-${hand.street}-${hand.pot}` : null);
  const me = table.mySeat === null ? null : table.seats[table.mySeat];
  const open = table.seats.filter((seat) => !seat.address && (!seat.bot || table.practice)).length;
  const started = table.format === 'tournament' && table.status !== 'waiting';
  const people = table.seats.filter((seat) => seat.address).length;
  const share = async () => {
    const url = `${TABLE_URL}?table=${table.id}`;
    if (navigator.share) { await navigator.share({ url, title: table.name }).catch(() => undefined); return; }
    await navigator.clipboard?.writeText(url).then(() => toast.success(t('games.linkCopied', { defaultValue: 'Link copied' })));
  };
  const backLeft = useSecondsTo(me?.backUntil, offset);
  const blindsLeft = useSecondsTo(table.nextBlinds?.at, offset);
  const outOfChips = !!me && !me.stack && settled && (!hand || hand.street === 'done') && table.status !== 'closed';
  const line = [gameName(t, table.game), blindsText(table.small, table.big),
    table.nextBlinds && blindsLeft !== null ? t('games.poker.nextBlinds', { defaultValue: '{{blinds}} in {{time}}', blinds: blindsText(table.nextBlinds.small, table.nextBlinds.small * 2), time: `${Math.floor(blindsLeft / 60)}:${String(blindsLeft % 60).padStart(2, '0')}` }) : '',
  ].filter(Boolean).join(', ');

  const invite = <KitButton variant={people < 2 ? 'primary' : 'quiet'} className="h-12 w-full" onClick={() => void share()}>{t('games.poker.shareRoom', { defaultValue: 'Share the room link' })}</KitButton>;

  let action = null;
  if (hand?.options) {
    action = <PokerActions table={table} hand={hand} busy={busy} onMove={move} />;
  } else if (me && hand && hand.street !== 'done' && me.playing && !me.folded && !me.allIn && !me.away) {
    action = (
      <div className="grid grid-cols-3 gap-2">
        {([['fold', t('games.poker.autoFold', { defaultValue: 'Auto fold' })], ['checkFold', t('games.poker.checkFold', { defaultValue: 'Check / fold' })], ['call', t('games.poker.autoCall', { defaultValue: 'Auto call' })]] as const).map(([id, label]) => (
          <KitButton key={id} variant={auto === id ? 'primary' : 'quiet'} aria-pressed={auto === id} onClick={() => pick(id)} className="h-12 min-w-0 !gap-1 !px-1 !text-[13px] leading-tight">{auto === id ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}{label}</KitButton>
        ))}
      </div>
    );
  } else if (table.status === 'finished' && settled) {
    action = (
      <div className="flex flex-col items-center gap-3">
        <p data-scene-pane="bar" className="text-base font-bold text-white">{t('games.poker.winner', { defaultValue: '{{name}} won the tournament', name: table.winner ? table.winner.displayName || personHandle(table.winner, '') : '' })}</p>
        {table.split?.first ? (
          <ol data-scene-pane="bar" className="w-full max-w-[320px] text-sm text-white">
            {table.seats.filter((seat) => seat.share).sort((a, b) => a.place! - b.place!).map((seat) => (
              <li key={seat.seat} className="flex min-h-8 items-center gap-2"><span className="w-4 shrink-0 font-bold tabular-nums">{seat.place}</span><span className="min-w-0 flex-1 truncate">{seatName(seat)}</span>
                <span className="shrink-0 font-bold tabular-nums">{t('games.poker.chipsN', { defaultValue: '{{n}} chips', n: chips(seat.share!) })}</span></li>
            ))}
          </ol>
        ) : null}
        {table.youHost && people > 1 ? <KitButton disabled={busy} onClick={() => void run(() => pokerStart(table.id))}>{t('games.poker.playAgain', { defaultValue: 'Play again' })}</KitButton> : null}
      </div>
    );
  } else if (!me && table.status !== 'closed' && open > 0 && !started) {
    action = (
      <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); if (wallet) void run(() => pokerJoin(table.id, { password: password || undefined })); else void connect(); }}>
        {table.locked && wallet ? (
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="off" aria-label={t('games.poker.password', { defaultValue: 'Room password' })} placeholder={t('games.poker.password', { defaultValue: 'Room password' })}
            className="min-h-11 rounded-xl border border-white/10 bg-white/[0.06] px-3 text-base text-white placeholder:text-zinc-400 focus:outline-none sm:text-sm" />
        ) : null}
        <KitButton type="submit" className="h-12" disabled={busy}>{t('games.poker.sit', { defaultValue: 'Take a seat' })}</KitButton>
      </form>
    );
  } else if (table.format === 'tournament' && table.status === 'waiting' && table.youHost && people > 1) {
    action = (
      <div className="grid gap-2 sm:grid-cols-2">
        <KitButton className="h-12 w-full" disabled={busy} onClick={() => void run(() => pokerStart(table.id))}>{t('games.poker.start', { defaultValue: 'Start the tournament' })}</KitButton>
        {open ? invite : null}
      </div>
    );
  } else if (me && outOfChips && (table.format === 'open' || backLeft)) {
    action = (
      <KitButton className="h-12 w-full" disabled={busy} onClick={() => void run(() => pokerBack(table.id))}>
        {table.format === 'open' ? t('games.poker.newChips', { defaultValue: 'Get new chips' }) : t('games.poker.reenter', { defaultValue: 'Re-enter, {{time}} left', time: spanText({ second: backLeft ?? 0 }) })}
      </KitButton>
    );
  } else if (me?.away) {
    action = <KitButton className="h-12 w-full" disabled={busy} onClick={() => void run(() => pokerBack(table.id))}>{t('games.poker.imBack', { defaultValue: "I'm back" })}</KitButton>;
  }

  const turned = me?.cards ?? null;
  if (!action && me?.playing && hand?.street === 'done' && settled && hand.cards.some((card) => !turned?.includes(card))) {
    action = <ShowCards cards={hand.cards} open={turned} busy={busy} onShow={(cards) => void run(() => pokerShow(table.id, hand.number, cards))} />;
  }

  if (!action && me && !table.practice && table.status === 'waiting') {
    action = <div className="flex flex-col gap-2"><p role="status" data-scene-pane="bar" className="text-center text-sm font-medium text-white">{status}</p>{invite}</div>;
  }
  const soundText = sound.muted ? t('games.poker.soundOn', { defaultValue: 'Turn sound on' }) : t('games.poker.soundOff', { defaultValue: 'Turn sound off' });

  return (
    <>
      <ArcadeHead back="/arcade/poker" title={table.name} line={line}>
        <div className="flex shrink-0">
          {me ? <button type="button" onClick={sound.toggle} aria-pressed={sound.muted} aria-label={soundText} title={soundText} className="flex h-11 w-9 sm:w-11 shrink-0 items-center justify-center text-white">{sound.muted ? <Mute className="h-5 w-5" /> : <Volume className="h-5 w-5" />}</button> : null}
          {table.practice ? null : (
            <button type="button" onClick={() => void share()} aria-label={t('games.poker.invite', { defaultValue: 'Invite' })} title={t('games.poker.invite', { defaultValue: 'Invite' })} className="flex h-11 w-9 sm:w-11 shrink-0 items-center justify-center text-white"><Share className="h-5 w-5" /></button>
          )}
        </div>
        {me ? <KitButton variant="quiet" disabled={busy} onClick={() => void run(() => pokerLeave(table.id)).then((ok) => { if (ok) navigate('/arcade/poker'); })}>{t('games.poker.leave', { defaultValue: 'Leave' })}</KitButton> : null}
      </ArcadeHead>
      <div data-edge-sections className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start xl:grid-cols-[210px_minmax(0,1fr)_270px]">
        <aside {...arcadePane} className="hidden rounded-xl bg-zinc-900 px-4 pb-1 pt-4 xl:block">
          <h2 className="text-sm font-semibold text-white">{t('games.poker.rooms', { defaultValue: 'Rooms' })}</h2>
          <div className="divide-y divide-white/[0.06]">{rooms?.rooms.map((room) => <RoomRow key={room.id} room={room} here={room.id === table.id} faces={false} />)}</div>
        </aside>
        <div className="flex min-w-0 flex-col gap-3">
          <PokerFelt table={table} board={board} settled={settled} offset={offset} />
          <div className="mx-auto flex min-h-12 w-full max-w-[560px] flex-col justify-end">
            {action ?? <p role="status" data-scene-pane={status ? 'bar' : undefined} className="mx-auto flex min-h-12 items-center justify-center text-center text-sm font-medium text-white">{status}</p>}
          </div>
          {me ? <PokerStickers id={table.id} shown={!hand || hand.street === 'preflop' || (hand.street === 'done' && settled)} busy={busy} run={run} /> : null}
        </div>
        {me || hand || table.chat.length ? <aside {...arcadePane} className="flex min-w-0 flex-col gap-3 rounded-xl bg-zinc-900 p-4">
          <div className="flex min-h-6 items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">{t('games.poker.chat', { defaultValue: 'Table chat' })}</h2>
            <span className="flex gap-4">
              {table.past ? <button type="button" onClick={() => setLooking(true)} className="-my-2 min-h-11 text-sm font-semibold text-white underline underline-offset-4">{t('games.poker.lastHands', { defaultValue: 'Last hands' })}</button> : null}
              {hand ? <button type="button" onClick={() => setChecking(true)} className="-my-2 min-h-11 text-sm font-semibold text-white underline underline-offset-4">{t('games.poker.shuffle', { defaultValue: 'Shuffle' })}</button> : null}
            </span>
          </div>
          <PokerChat table={table} busy={busy} run={run} />
          {table.youHost && people > 1 ? (
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-white">{t('games.poker.players', { defaultValue: 'Players' })}</summary>
              {table.seats.filter((seat) => seat.address && seat.address !== me?.address).map((seat) => (
                <div key={seat.address} className="flex min-h-11 items-center gap-2 text-white">
                  <BadgedName wrapperClassName="flex-1" address={seat.address} username={seat.username} lookupId={seat.address}>{seatName(seat)}</BadgedName>
                  <button type="button" disabled={busy} onClick={() => void run(() => pokerRemove(table.id, seat.address!))} aria-label={t('games.poker.remove', { defaultValue: 'Remove {{name}}', name: seatName(seat) })} className="flex size-11 items-center justify-center"><Close className="h-4 w-4" /></button>
                </div>
              ))}
            </details>
          ) : null}
          {table.status === 'finished' ? <EndBoard game="poker" match={`${table.id}-${hand?.number ?? 0}`} /> : null}
        </aside> : null}
      </div>
      <PastHands table={table} wallet={wallet} open={looking} onOpenChange={setLooking} />
      <FairCheck table={table} signedIn={!!wallet} open={checking} onOpenChange={setChecking} />
    </>
  );
}
