import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Mic from '@/components/ui/cut-icons/mic';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { buildAvatarUrl } from '@/lib/media-url';
import { personHandle } from '@/lib/person-name';
import { cn } from '@/lib/utils';
import type { PokerLine, PokerSeatView, PokerTable } from '@/lib/api/dehub/poker';
import { PlayingCard } from './PlayingCard';
import { StickerEmoji } from './StickerEmoji';
import { useSecondsTo } from './use-poker-table';
import { chips, handText, seatLine, stickerText } from './words';
import './poker.css';

/** Which spot of poker.css each chair gets, by the number of chairs. Six use the spots as they come. */
const SPOTS: Record<number, readonly number[]> = { 5: [0, 1, 2, 4, 5], 7: [0, 1, 2, 6, 7, 4, 5], 9: [0, 8, 9, 10, 6, 7, 11, 12, 13] };

/** Seconds left when the clock turns red and flashes. */
const LATE = 5;

export const seatName = (seat: PokerSeatView) => (seat.bot ? seat.name ?? '' : seat.name || personHandle(seat, ''));

/** Stickers and voice notes said in the last few seconds, by who said them. */
function useJustSaid(chat: PokerLine[]): Record<string, PokerLine> {
  const [said, setSaid] = useState<Record<string, PokerLine>>({});
  const last = useRef<string | null>(chat.at(-1)?.id ?? null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const from = chat.findIndex((line) => line.id === last.current);
    const fresh = chat.slice(from + 1);
    if (!fresh.length) return;
    last.current = fresh.at(-1)!.id;
    for (const line of fresh) {
      if (line.kind === 'text') continue;
      setSaid((now) => ({ ...now, [line.by]: line }));
      timers.current.push(window.setTimeout(() => setSaid((now) => {
        if (now[line.by]?.id !== line.id) return now;
        const { [line.by]: _gone, ...rest } = now;
        return rest;
      }), 4000));
    }
  }, [chat]);
  return said;
}

function Seat({ seat, at, tight, mine, turn, dealer, left, stack, said, settled, cardCount, own }: {
  seat: PokerSeatView; at: number;
  /** Nine chairs: no room for extra lines, so a winner shows the win instead of the name. */
  tight: boolean; mine: boolean; turn: boolean; dealer: boolean; left: number | null; stack: number;
  said?: PokerLine; settled: boolean; cardCount: number; own: PokerTable['hand'];
}) {
  const { t } = useTranslation();
  const name = seatName(seat);
  const won = settled && seat.won > 0;
  const ring = turn && (left !== null && left <= LATE ? 'poker-turn poker-late' : 'poker-turn');
  const bubble = said ? (
    <span data-own-ink className="poker-said absolute bottom-full left-1/2 z-20 -ms-10 mb-1 flex h-9 w-max min-w-20 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white px-3 text-sm font-extrabold text-black shadow-lg">
      {said.kind === 'voice' ? <Mic className="h-4 w-4" /> : <>{stickerText(t, said.text)}<StickerEmoji id={said.text} size={26} /></>}
    </span>
  ) : null;
  const dealt = mine && own && own.cards.length > 0;
  const shown = mine ? null : seat.cards;
  // Whoever has cards face up keeps their picture beside them.
  const face = (size: string) => (
    <Avatar className={cn('rounded-[20%] transition-[box-shadow,opacity]', size, !shown && ring, won && 'poker-won', !shown && (seat.folded || seat.place) && 'opacity-45')}>
      {seat.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(seat.address ?? '', seat.avatarImageUrl)} alt="" className="rounded-[20%] object-cover" /> : null}
      <AvatarFallback className="rounded-[20%] bg-zinc-800 text-sm font-semibold text-white">{name.replace('@', '').charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
  const paid = tight && !mine && won;
  return (
    <div className={cn('poker-seat flex flex-col items-center text-center', paid ? 'z-20' : 'z-10')} data-at={at} data-mine={mine || undefined}>
      {bubble}
      {dealt ? (
        <div className="flex items-center gap-2">
          {face('size-12')}
          <div className={cn('flex transition-opacity', cardCount === 4 ? '-space-x-5' : 'gap-1', seat.folded && 'opacity-45')}>
            {own.cards.map((card, i) => <PlayingCard key={`${own.number}-${card}`} card={card} width={cardCount === 4 ? 56 : 62} delay={i * 90} />)}
          </div>
        </div>
      ) : (
        <div className="flex size-12 items-center justify-center lg:size-14">
          {shown ? (
            <span className={cn('relative flex shrink-0', shown.length === 4 ? '-space-x-4' : '-space-x-1')}>
              {shown.map((card, i) => <PlayingCard key={`${i}-${card}`} card={card} width={34} delay={i * 80} />)}
              <span className={cn('absolute -bottom-1 z-10 !mx-0', shown.length === 4 ? 'start-0' : '-start-2')}>{face('size-6 ring-2 ring-[#0c1210]')}</span>
            </span>
          ) : face('size-12 lg:size-14')}
        </div>
      )}
      <div className={cn('relative mt-1 w-full max-w-full rounded-lg bg-[#0c1210e6] px-1.5 py-1 leading-tight', !at && 'w-auto min-w-[92px] px-3', mine && ring, won && 'poker-won', !mine && seat.folded && 'opacity-60')}>
        {mine ? (
          <p className="text-xs font-bold text-white">{t('games.poker.youChips', { defaultValue: 'You, {{n}} chips', n: chips(stack) })}</p>
        ) : paid ? null : (
          <>
            {seat.address
              ? <BadgedName wrapperClassName="justify-center" className="text-xs font-bold text-white" address={seat.address} username={seat.username} lookupId={seat.address}>{name}</BadgedName>
              : <p className="truncate text-xs font-bold text-white">{name}</p>}
            <p className="truncate text-xs tabular-nums text-white/75">{seatLine(t, seat, stack)}</p>
          </>
        )}
        {won || (mine && settled && own?.best && !seat.folded) ? (
          <p className={cn('text-xs', won ? 'font-bold text-emerald-300' : 'text-white/75')}>
            {won ? `+${chips(seat.won)}` : null}
            {won && seat.best ? (mine ? `, ${handText(t, seat.best)}` : <span className="block font-normal text-white/75">{handText(t, seat.best)}</span>) : null}
            {!won && own?.best ? handText(t, own.best) : null}
          </p>
        ) : null}
        {dealer ? (
          <span data-own-ink title={t('games.poker.dealer', { defaultValue: 'Dealer' })} className="absolute -end-2 -top-2 flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-black shadow">D</span>
        ) : null}
        {turn && left !== null ? (
          <span className={cn('absolute -start-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums text-white', left <= LATE ? 'poker-late-clock bg-[#c9302c]' : 'bg-[#26201c]')}>{left}</span>
        ) : null}
      </div>
    </div>
  );
}

/** The table from above. Whoever looks at it sits at the bottom, the others clockwise from there. */
export function PokerFelt({ table, board, settled, offset }: { table: PokerTable; board: number[]; settled: boolean; offset: number }) {
  const { t } = useTranslation();
  const { hand, seats, mySeat } = table;
  const said = useJustSaid(table.chat);
  const left = useSecondsTo(hand?.turnEndsAt, offset);
  const base = mySeat ?? 0;
  const cardCount = table.game === 'omaha' ? 4 : 2;
  const on = !!hand && hand.street !== 'done';
  const pot = hand ? (on ? hand.pot - seats.reduce((sum, seat) => sum + seat.bet, 0) : hand.pot) : 0;
  return (
    <div data-keep-dark data-seats={seats.length} className="poker-table text-white">
      <div className="poker-felt" />
      {hand ? (
        <div className="poker-middle flex flex-col items-center gap-2">
          <div className="flex gap-1 lg:gap-1.5">
            {Array.from({ length: 5 }, (_, i) => board[i] === undefined
              ? <span key={i} aria-hidden className="inline-block h-[56px] w-10 poker-slot rounded-md lg:h-[70px] lg:w-[50px]" />
              : <BoardCard key={`${hand.number}-${board[i]}`} card={board[i]} delay={i < 3 ? i * 90 : 0} />)}
          </div>
          {pot > 0 ? <p className="rounded-lg bg-black/50 px-2.5 py-1 text-xs font-bold tabular-nums">{t('games.poker.pot', { defaultValue: 'Pot {{n}}', n: chips(pot) })}</p> : null}
        </div>
      ) : null}
      {!hand && table.split?.first && seats.filter((seat) => seat.address).length > 1 ? (
        <div className="poker-middle flex flex-col items-center gap-1 text-center text-sm font-bold tabular-nums">
          <p>{t('games.poker.firstTakes', { defaultValue: 'First place: {{n}} chips', n: chips(table.split.first) })}</p>
          <p className="text-white/75">{t('games.poker.secondTakes', { defaultValue: 'Second place: {{n}} chips', n: chips(table.split.second) })}</p>
        </div>
      ) : null}
      {seats.map((seat) => {
        const turn = (seat.seat - base + seats.length) % seats.length, at = SPOTS[seats.length]?.[turn] ?? turn;
        if (!seat.address && !seat.bot) return null;
        const line = seat.address ? said[seat.address] : undefined;
        return (
          <div key={seat.seat} className="contents">
            <Seat seat={settled ? seat : { ...seat, place: null }} at={at} tight={seats.length > 7} mine={seat.seat === mySeat} turn={on && hand.turn === seat.seat} dealer={!!hand && hand.dealer === seat.seat}
              left={left} stack={settled ? seat.stack : seat.stack - seat.won} said={line} settled={settled} cardCount={cardCount} own={hand} />
            {hand && !on && settled && seat.won > 0 ? Array.from({ length: 6 }, (_, i) => (
              <Chip key={`${hand.number}-${i}`} at={at} className="poker-pay size-5" delay={i * 90} />
            )) : null}
            {on && seat.bet > 0 ? (
              <span data-at={at} className="poker-bet z-10 flex items-center gap-1 rounded-lg bg-black/50 px-1.5 py-0.5 text-xs font-bold tabular-nums">
                <Chip className="size-3" />
                {chips(seat.bet)}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function Chip({ at, className, delay }: { at?: number; className: string; delay?: number }) {
  return (
    <svg viewBox="0 0 16 16" data-at={at} className={className} style={delay ? { animationDelay: `${delay}ms` } : undefined} aria-hidden>
      <circle cx="8" cy="8" r="7" fill="#c9302c" /><circle cx="8" cy="8" r="5.500" fill="none" stroke="#fff" strokeWidth="2.500" strokeDasharray="3 2.760" />
    </svg>
  );
}

function BoardCard({ card, delay }: { card: number; delay: number }) {
  return (
    <>
      <PlayingCard card={card} width={40} delay={delay} className="lg:hidden" />
      <PlayingCard card={card} width={50} delay={delay} className="hidden lg:inline-block" />
    </>
  );
}
