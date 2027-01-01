import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { pokerHands, type PokerTable } from '@/lib/api/dehub/poker';
import { personHandle } from '@/lib/person-name';
import { cn } from '@/lib/utils';
import { PlayingCard } from './PlayingCard';
import { chips, handText } from './words';

/** The last hands at this table. Your own cards are always there, also after a fold. */
export function PastHands({ table, wallet, open, onOpenChange }: { table: PokerTable; wallet: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const last = table.hand?.street === 'done' ? table.hand.number : (table.hand?.number ?? 1) - 1;
  const { data, isLoadingError, refetch } = useQuery({
    queryKey: ['poker-hands', table.id, wallet, last], queryFn: () => pokerHands(table.id, !!wallet), enabled: open, placeholderData: (kept) => kept,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto" aria-describedby={undefined}>
        <DialogTitle className="text-lg font-bold">{t('games.poker.lastHands', { defaultValue: 'Last hands' })}</DialogTitle>
        {!data ? (isLoadingError ? <LoadFailed onRetry={refetch} /> : <PageRowsLoading rows={5} />) : (
          <ol className="divide-y divide-white/[0.08]">
            {data.hands.map((hand) => (
              <li key={hand.number} className="flex flex-col gap-1.5 py-3 text-sm text-white">
                <div className="flex items-center justify-between gap-3 font-semibold">
                  <span>{t('games.poker.handN', { defaultValue: 'Hand {{n}}', n: hand.number })}</span>
                  <span className="text-xs tabular-nums">{t('games.poker.pot', { defaultValue: 'Pot {{n}}', n: chips(hand.pot) })}</span>
                </div>
                {hand.board.length ? <div className="flex gap-1">{hand.board.map((card) => <PlayingCard key={card} card={card} width={30} />)}</div> : null}
                {hand.seats.map((seat, i) => (
                  <div key={i} className="flex min-h-8 items-center gap-2">
                    <span className={cn('min-w-0 flex-1 truncate', seat.you && 'font-semibold')}>{seat.you ? t('games.poker.you', { defaultValue: 'You' }) : seat.name || personHandle(seat, '')}</span>
                    {seat.cards ? <span className={cn('flex shrink-0', seat.cards.length === 4 ? '-space-x-1.5' : 'gap-0.5', seat.folded && 'opacity-60')}>{seat.cards.map((card, n) => <PlayingCard key={n} card={card} width={24} />)}</span> : null}
                    <span className={cn('w-[92px] shrink-0 text-end text-xs leading-tight', !seat.won && 'text-zinc-400')}>
                      {seat.won ? <b className="block tabular-nums text-emerald-300">+{chips(seat.won)}</b> : null}
                      {seat.folded ? t('games.poker.folded', { defaultValue: 'Folded' }) : seat.best ? handText(t, seat.best) : null}
                    </span>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
