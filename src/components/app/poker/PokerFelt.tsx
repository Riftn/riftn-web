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
import { useSecondsTo } from './use-poker-table';
import { chips, handText, seatLine, stickerText } from './words';
import './poker.css';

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

function Seat({ seat, at, mine, turn, dealer, left, stack, said, settled, cardCount, own }: {
  seat: PokerSeatView; at: number; mine: boolean; turn: boolean; dealer: boolean; left: number | null; stack: number;
  said?: PokerLine; settled: boolean; cardCount: number; own: PokerTable['hand'];
}) {
  const { t } = useTranslation();
  const name = seatName(seat);
  const won = settled && seat.won > 0;
  const bubble = said ? (
    <span data-own-ink className="poker-said absolute bottom-full left-1/2 z-20 -ms-10 mb-1 flex h-9 w-max min-w-20 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-white px-3 text-sm font-extrabold text-black shadow-lg">
      {said.kind === 'voice' ? <Mic className="h-4 w-4" /> : stickerText(t, said.text)}
    </span>
  ) : null;
  const dealt = mine && own && own.cards.length > 0;
  const shown = mine ? null : seat.cards;
  return (
    <div className="poker-seat z-10 flex flex-col items-center text-center" data-at={at} data-mine={mine || undefined}>
      {bubble}
      {dealt ? (
        <div className={cn('flex justify-center transition-opacity', cardCount === 4 ? '-space-x-3' : 'gap-1', seat.folded && 'opacity-45')}>
          {own.cards.map((card, i) => <PlayingCard key={`${own.number}-${card}`} card={card} width={cardCount === 4 ? 56 : 62} delay={i * 90} />)}
        </div>
      ) : (
        <div className="relative">
          <Avatar className={cn('size-12 rounded-[20%] transition-[box-shadow,opacity] lg:size-14', turn && 'poker-turn', (seat.folded || seat.place) && 'opacity-45')}>
            {seat.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(seat.address ?? '', seat.avatarImageUrl)} alt="" className="rounded-[20%] object-cover" /> : null}
            <AvatarFallback className="rounded-[20%] bg-zinc-800 text-sm font-semibold text-white">{name.replace('@', '').charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          {shown ? (
            <span className={cn('absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2', shown.length === 4 ? '-space-x-3' : '-space-x-1')}>
              {shown.map((card, i) => <PlayingCard key={card} card={card} width={34} delay={i * 80} />)}
            </span>
          ) : null}
        </div>
      )}
      <div className={cn('relative mt-1 w-full max-w-full rounded-lg bg-[#0c1210e6] px-1.5 py-1 leading-tight', !at && 'w-auto min-w-[92px] px-3', turn && mine && 'poker-turn', !mine && seat.folded && 'opacity-60')}>
        {mine ? (
          <p className="text-xs font-bold text-white">{t('games.poker.youChips', { defaultValue: 'You, {{n}} chips', n: chips(stack) })}</p>
        ) : (
          <>
            {seat.address
              ? <BadgedName wrapperClassName="justify-center" className="text-xs font-bold text-white" address={seat.address} username={seat.username} lookupId={seat.address}>{name}</BadgedName>
              : <p className="truncate text-xs font-bold text-white">{name}</p>}
            <p className="truncate text-xs tabular-nums text-white/75">{seatLine(t, seat, stack)}</p>
          </>
        )}
        {won || (mine && settled && own?.best && !seat.folded) ? (
          <p className={cn('truncate text-xs', won ? 'font-bold text-emerald-300' : 'text-white/75')}>
            {won ? `+${chips(seat.won)}` : null}
            {won && seat.best ? (mine ? `, ${handText(t, seat.best)}` : <span className="block truncate font-normal text-white/75">{handText(t, seat.best)}</span>) : null}
            {!won && own?.best ? handText(t, own.best) : null}
          </p>
        ) : null}
        {dealer ? (
          <span data-own-ink title={t('games.poker.dealer', { defaultValue: 'Dealer' })} className="absolute -end-2 -top-2 flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-black shadow">D</span>
        ) : null}
        {turn && left !== null ? (
          <span className={cn('absolute -start-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums text-white', left <= 5 ? 'bg-[#c9302c]' : 'bg-[#26201c]')}>{left}</span>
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
    <div data-keep-dark className="poker-table text-white">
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
      {seats.map((seat) => {
        const at = (seat.seat - base + seats.length) % seats.length;
        if (!seat.address && !seat.bot) return null;
        const line = seat.address ? said[seat.address] : undefined;
        return (
          <div key={seat.seat} className="contents">
            <Seat seat={settled ? seat : { ...seat, place: null }} at={at} mine={seat.seat === mySeat} turn={on && hand.turn === seat.seat} dealer={!!hand && hand.dealer === seat.seat}
              left={left} stack={settled ? seat.stack : seat.stack - seat.won} said={line} settled={settled} cardCount={cardCount} own={hand} />
            {on && seat.bet > 0 ? (
              <span data-at={at} className="poker-bet z-10 flex items-center gap-1 rounded-lg bg-black/50 px-1.5 py-0.5 text-xs font-bold tabular-nums">
                <svg viewBox="0 0 16 16" className="size-3" aria-hidden><circle cx="8" cy="8" r="7" fill="#c9302c" /><circle cx="8" cy="8" r="5.500" fill="none" stroke="#fff" strokeWidth="2.500" strokeDasharray="3 2.760" /></svg>
                {chips(seat.bet)}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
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
