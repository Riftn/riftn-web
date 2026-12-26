/**
 * Card Trades
 * ===========
 * Your trades on your own Fractions tab: offers to you (Accept swaps both
 * cards in one transaction, or Decline), offers you sent (Cancel), and the
 * last month of finished ones.
 */
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowLeftRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthContext } from '@/contexts/AuthContext';
import { useCardTrades, useRefreshCards } from '@/hooks/use-card-binder';
import type { CardTrade, TradeCard } from '@/lib/cards/card-data';
import { acceptCardTrade, cancelCardTrade, declineCardTrade } from '@/lib/cards/cards';
import { fractionImageFor } from '@/lib/fraction-thumb';
import { formatCount } from '@/lib/format-count';
import { FractionThumb } from '@/components/app/fractions/FractionThumb';
import { personName } from './TradingCard';

function MiniCard({ card }: { card: TradeCard }) {
  const cover = fractionImageFor({ tokenId: card.tokenId, imageUrl: card.imageUrl, imageUrls: card.imageUrls }, 160) || card.imageUrl;
  return (
    <div className="relative aspect-[5/7] w-12 shrink-0 overflow-hidden rounded-lg bg-white/5">
      <FractionThumb tokenId={card.tokenId} imageUrl={cover} title={card.title} postType={card.postType} width={160} />
    </div>
  );
}

function TradeRow({ trade, me }: { trade: CardTrade; me: string }) {
  const { t } = useTranslation();
  const refresh = useRefreshCards();
  const [busy, setBusy] = useState<null | 'accept' | 'decline' | 'cancel'>(null);
  const incoming = trade.direction === 'in';
  const other = incoming ? trade.from : trade.to;
  // Always drawn from my side: what I give, then what I get.
  const mineCard = incoming ? trade.get : trade.give;
  const theirCard = incoming ? trade.give : trade.get;

  const run = async (kind: 'accept' | 'decline' | 'cancel') => {
    setBusy(kind);
    try {
      if (kind === 'accept') {
        await acceptCardTrade(trade, me);
        toast.success(t('cards.tradeDone', { defaultValue: 'Cards swapped' }));
      } else if (kind === 'decline') {
        await declineCardTrade(trade.orderHash);
      } else {
        await cancelCardTrade(trade);
      }
      refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      toast.error(message || t('cards.tradeFailed', { defaultValue: 'That did not work, try again' }));
    } finally {
      setBusy(null);
    }
  };

  const status =
    trade.status === 'done'
      ? t('cards.statusDone', { defaultValue: 'Swapped' })
      : trade.status === 'declined'
        ? t('cards.statusDeclined', { defaultValue: 'Declined' })
        : trade.status === 'cancelled'
          ? t('cards.statusCancelled', { defaultValue: 'Cancelled' })
          : trade.status === 'expired'
            ? t('cards.statusExpired', { defaultValue: 'Expired' })
            : incoming
              ? t('cards.statusWantsTrade', { defaultValue: 'Wants to trade' })
              : t('cards.statusWaiting', { defaultValue: 'Waiting for them' });

  return (
    <div data-card-trade-row className="flex flex-col gap-3 py-3">
      <div className="flex items-center gap-3">
        <MiniCard card={mineCard} />
        <ArrowLeftRight className="h-4 w-4 shrink-0 text-white/50" aria-hidden />
        <MiniCard card={theirCard} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{personName(other)}</p>
          <p className="truncate text-xs text-zinc-400">{status}</p>
          <p className="truncate text-xs text-zinc-400">
            {t('cards.giveGet', {
              give: mineCard.title?.trim() || t('fractions.postNumber', { id: mineCard.tokenId }),
              get: theirCard.title?.trim() || t('fractions.postNumber', { id: theirCard.tokenId }),
              defaultValue: '{{give}} for {{get}}',
            })}
          </p>
        </div>
      </div>
      {trade.status === 'open' && (
        <div className="flex gap-2">
          {incoming ? (
            <>
              <Button className="h-10 flex-1 rounded-[10px]" disabled={!!busy} onClick={() => run('accept')}>
                {busy === 'accept' ? <Loader2 className="h-4 w-4 animate-spin" /> : t('cards.accept', { defaultValue: 'Accept' })}
              </Button>
              <Button variant="secondary" className="h-10 flex-1 rounded-[10px]" disabled={!!busy} onClick={() => run('decline')}>
                {busy === 'decline' ? <Loader2 className="h-4 w-4 animate-spin" /> : t('cards.decline', { defaultValue: 'Decline' })}
              </Button>
            </>
          ) : (
            <Button variant="secondary" className="h-10 flex-1 rounded-[10px]" disabled={!!busy} onClick={() => run('cancel')}>
              {busy === 'cancel' ? <Loader2 className="h-4 w-4 animate-spin" /> : t('cards.cancelTrade', { defaultValue: 'Cancel offer' })}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function CardTradesList({ preview }: { preview?: CardTrade[] } = {}) {
  const { t } = useTranslation();
  const walletAddress = useContext(AuthContext)?.walletAddress ?? null;
  const me = (walletAddress || '').toLowerCase();
  const { data } = useCardTrades(!preview);
  const items = preview ?? data?.items ?? [];
  if (!items.length) return null;
  const open = items.filter((x) => x.status === 'open');
  const past = items.filter((x) => x.status !== 'open').slice(0, 5);
  return (
    <section data-card-trades className="flex flex-col">
      <h3 className="text-sm font-semibold text-white">
        {t('cards.tradesTitle', { defaultValue: 'Trades' })}
        {open.length > 0 && <span className="ml-1.5 text-zinc-400">{formatCount(open.length)}</span>}
      </h3>
      <div className="divide-y divide-white/10">
        {[...open, ...past].map((trade) => (
          <TradeRow key={trade.orderHash} trade={trade} me={me} />
        ))}
      </div>
    </section>
  );
}
