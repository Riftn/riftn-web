import { useTranslation } from 'react-i18next';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PlayingCard } from './PlayingCard';

/** After a hand: turn over one of your own cards, or all of them. `open` is what the table already sees. */
export function ShowCards({ cards, open, busy, onShow }: { cards: number[]; open: number[] | null; busy: boolean; onShow: (cards: number[]) => void }) {
  const { t } = useTranslation();
  const left = cards.flatMap((card, i) => (open?.includes(card) ? [] : [i]));
  return (
    <div className="flex gap-2">
      {left.map((i) => (
        <KitButton key={i} variant="quiet" className="h-12 min-w-0 flex-1 !gap-1.5 !px-1" disabled={busy} onClick={() => onShow([i])}>
          {cards.length === 2 ? t('games.poker.show', { defaultValue: 'Show' }) : <span className="sr-only">{t('games.poker.show', { defaultValue: 'Show' })}</span>}
          <PlayingCard card={cards[i]} width={24} />
        </KitButton>
      ))}
      {left.length > 1 ? <KitButton variant="quiet" className="h-12 min-w-0 flex-1 !px-1 !text-[13px] leading-tight" disabled={busy} onClick={() => onShow(left)}>{t('games.poker.showAll', { defaultValue: 'Show all' })}</KitButton> : null}
    </div>
  );
}
