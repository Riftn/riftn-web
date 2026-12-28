/**
 * Card Trade Drawer
 * =================
 * Offer one of your cards for one of theirs. You see the card you'd get, pick
 * one of yours to give, and send the offer. Nothing moves until they accept;
 * then both cards swap in one transaction and no money changes hands.
 *
 * Cards you have listed for sale are held back, so a trade can never leave a
 * live listing without the fractions behind it.
 */
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useContext, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowLeftRight, Loader2 } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { AuthContext } from '@/contexts/AuthContext';
import { useMyListings } from '@/hooks/use-fraction-marketplace';
import { useCardBinder, useRefreshCards } from '@/hooks/use-card-binder';
import type { TradingCardData } from '@/lib/cards/card-data';
import { offerCardTrade } from '@/lib/cards/cards';
import { TradingCard } from './TradingCard';
import { LoadFailed } from '@/components/app/LoadFailed';

interface CardTradeDrawerProps {
  /** The card you want (one of theirs). */
  want: TradingCardData | null;
  /** Who holds it. */
  owner: string;
  ownerName?: string;
  onClose: () => void;
}

export function CardTradeDrawer({ want, owner, ownerName, onClose }: CardTradeDrawerProps) {
  const { t } = useTranslation();
  const walletAddress = useContext(AuthContext)?.walletAddress ?? null;
  const me = (walletAddress || '').toLowerCase();
  const refresh = useRefreshCards();
  const { data: mine, isLoading, isError, refetch } = useCardBinder(want ? me : null);
  const { data: listings = [] } = useMyListings(want ? me : null);
  const [picked, setPicked] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const tradeable = useMemo(() => {
    if (!want) return [];
    const listed = new Map<string, number>();
    for (const l of listings) {
      if (l.status !== 'active') continue;
      listed.set(String(l.token_id), (listed.get(String(l.token_id)) ?? 0) + (l.quantity - l.filled_quantity));
    }
    return (mine?.cards ?? []).filter(
      (c) => c.chainId === want.chainId && c.tokenId !== want.tokenId && c.balance - (listed.get(c.tokenId) ?? 0) >= 1,
    );
  }, [mine, listings, want]);

  const give = tradeable.find((c) => c.tokenId === picked) ?? null;
  const name = ownerName || '';

  async function send() {
    if (!want || !give || !me || sending) return;
    setSending(true);
    try {
      await offerCardTrade({
        me,
        to: owner,
        chainId: want.chainId,
        give: { tokenId: give.tokenId, amount: 1 },
        get: { tokenId: want.tokenId, amount: 1 },
      });
      toast.success(t('cards.offerSent', { defaultValue: 'Trade offer sent' }));
      refresh();
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      toast.error(message || t('cards.offerFailed', { defaultValue: 'Could not send the offer' }));
    } finally {
      setSending(false);
    }
  }

  return (
    <Drawer open={!!want} onOpenChange={(v) => { if (!v && !sending) onClose(); }}>
      <DrawerContent scrollable column glass className="px-4 pb-6" data-card-trade>
        <DrawerHeader className="pl-0 pb-2 text-left">
          <DrawerTitle className="text-white text-lg">{t('cards.tradeTitle', { defaultValue: 'Trade cards' })}</DrawerTitle>
          <DrawerDescription className="text-zinc-400 text-sm">
            {t('cards.tradeHint', { defaultValue: 'Pick one of your cards to offer. Both cards swap when they accept. No money changes hands.' })}
          </DrawerDescription>
        </DrawerHeader>

        {want && (
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 pt-1">
            <div className="flex flex-col gap-1.5">
              <span className="px-1 text-xs font-medium text-zinc-400">{t('cards.youGive', { defaultValue: 'You give' })}</span>
              {give ? (
                <TradingCard {...give} count={1} />
              ) : (
                <div className="flex aspect-[5/7] items-center justify-center rounded-xl border border-dashed border-white/20 px-3 text-center text-xs text-zinc-400">
                  {t('cards.pickBelow', { defaultValue: 'Pick a card below' })}
                </div>
              )}
            </div>
            <ArrowLeftRight className="h-5 w-5 shrink-0 text-white/60" aria-hidden />
            <div className="flex flex-col gap-1.5">
              <span className="truncate px-1 text-xs font-medium text-zinc-400">
                {t('cards.youGet', { defaultValue: 'You get' })}
              </span>
              <TradingCard {...want} count={1} />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 pt-5">
          <span className="px-1 text-xs font-medium text-zinc-400">{t('cards.yourCards', { defaultValue: 'Your cards' })}</span>
          {isLoading ? (
            <PageRowsLoading rows={3} className="py-3" />
          ) : isError && !mine ? (
            <LoadFailed onRetry={refetch} />
          ) : tradeable.length === 0 ? (
            <p className="px-1 py-4 text-sm text-zinc-400">
              {t('cards.noneToTrade', { defaultValue: 'You have no cards to trade yet. Buy a fraction on the market to get your first card.' })}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {tradeable.map((c) => (
                <button
                  key={c.tokenId}
                  type="button"
                  disabled={sending}
                  onClick={() => setPicked(c.tokenId)}
                  aria-pressed={picked === c.tokenId}
                  className="block w-full rounded-xl text-left transition-transform active:scale-[0.97]"
                >
                  <TradingCard {...c} count={c.balance} selected={picked === c.tokenId} />
                </button>
              ))}
            </div>
          )}
        </div>

        <Button className="mt-5 h-12 w-full rounded-xl" disabled={!give || sending} onClick={send}>
          {sending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t('cards.sending', { defaultValue: 'Sending…' })}
            </>
          ) : (
            <>
              <ArrowLeftRight className="mr-2 h-4 w-4" />
              {name
                ? t('cards.sendOfferTo', { name, defaultValue: 'Offer trade to {{name}}' })
                : t('cards.sendOffer', { defaultValue: 'Offer trade' })}
            </>
          )}
        </Button>
      </DrawerContent>
    </Drawer>
  );
}
