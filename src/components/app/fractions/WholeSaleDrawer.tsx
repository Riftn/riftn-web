/**
 * Whole-post sale
 * ===============
 * All 1,000 fractions of a post sold as one lot, paid in tokens: a fixed
 * price, or an auction of 24h / 3 days / 7 days with an optional Buy now.
 *
 * Money never moves on trust: bids are held from the bidder's token balance,
 * the one outbid gets theirs back at once, and the seller is paid only after
 * the winner holds all 1,000 fractions (48h to send them, otherwise refund).
 * The server decides every number; this file only shows them.
 */

import { FractionPostNumber } from './FractionPostNumber';
import { useEffect, useState, type ReactNode, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Gavel, Loader2, ShoppingCart, Timer, Send } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { PersonName } from '@/components/app/person/PersonName';
import { tokenLabel } from '@/lib/token-label';
import dehubCoin from '@/assets/dehub-coin.png';
import {
  bidWholeSale,
  cancelWholeSale,
  checkWholeSale,
  createWholeSale,
  type WholeSale,
} from '@/lib/api/dehub/whole-sales';
import { shortLeft, timeLeft, useInvalidateWholeSales, useWholeSale } from '@/hooks/use-whole-sales';
import type { PostSnapshot } from '@/hooks/use-fraction-checkout';
import { SendFractionsDrawer } from './SendFractionsDrawer';
import { fitImage } from '@/lib/media-url';

const BTN = 'w-full bg-white/10 hover:bg-white/20 text-white border border-white/20 disabled:opacity-40';
const INPUT =
  'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 pr-12 text-white placeholder:text-white/30 outline-none transition-colors [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

export const fmtTokens = (v: string | number | null | undefined) =>
  Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

function Coin() {
  return <img src={dehubCoin} alt={tokenLabel()} className="w-4 h-4 shrink-0" />;
}

/** Re-render once a second while a countdown is on screen. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

/** Price people see on a tile: top bid, else start price, else Buy now. */
export function wholeSalePrice(sale: WholeSale): string | null {
  return sale.topBid ?? sale.startPrice ?? sale.buyNowPrice;
}

function errText(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback;
}

// ---------------------------------------------------------------------------
// Buyer + seller sheet
// ---------------------------------------------------------------------------

interface WholeSaleDrawerProps {
  sale: WholeSale | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function WholeSaleDrawer({ sale: initial, open, onOpenChange }: WholeSaleDrawerProps) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth();
  const invalidate = useInvalidateWholeSales();
  const { data } = useWholeSale(open && initial ? initial.id : null, initial);
  const sale = data ?? initial;
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState<'bid' | 'buy' | 'cancel' | 'check' | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const live = sale?.status === 'live';
  const now = useNow(open && !!sale && (live || sale.status === 'won'));

  useEffect(() => {
    if (open && sale?.minNextBid) setAmount(String(Number(sale.minNextBid)));
    // Only when the sheet opens or the minimum moves past what was typed.
  }, [open, sale?.id, sale?.minNextBid]);

  if (!sale) return null;

  const me = walletAddress?.toLowerCase() ?? '';
  const isSeller = !!me && sale.seller.toLowerCase() === me;
  const isTop = !!me && sale.topBidder?.toLowerCase() === me;
  const isWinner = !!me && sale.winner?.toLowerCase() === me;
  const auction = sale.mode === 'auction';
  const left = timeLeft(sale.endsAt, now);
  const ended = auction && left.done;
  const typed = parseFloat(amount) || 0;
  const minBid = Number(sale.minNextBid ?? 0);

  const run = async (kind: 'bid' | 'buy') => {
    if (!walletAddress) { openLoginModal?.(); return; }
    setBusy(kind);
    try {
      const res = await bidWholeSale(sale.id, kind === 'buy' ? { buyNow: true } : { amount: String(typed) });
      invalidate();
      toast.success(res.won
        ? t('wholeSale.wonToast', { defaultValue: 'It\'s yours. The seller has 48h to send the 1,000 fractions.' })
        : t('wholeSale.bidToast', { amount: fmtTokens(res.amount), defaultValue: 'Bid placed: {{amount}} tokens' }));
    } catch (err) {
      toast.error(errText(err, t('wholeSale.bidFailed', 'Could not place the bid')));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    setBusy('cancel');
    try {
      await cancelWholeSale(sale.id);
      invalidate();
      toast.success(t('wholeSale.cancelled', 'Sale cancelled'));
      onOpenChange(false);
    } catch (err) {
      toast.error(errText(err, t('wholeSale.cancelFailed', 'Could not cancel')));
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    setBusy('check');
    try {
      const res = await checkWholeSale(sale.id);
      invalidate();
      if (res.status === 'paid') toast.success(t('wholeSale.paidToast', 'Delivered. The tokens are in your balance.'));
      else toast(t('wholeSale.notYet', { count: res.held ?? 0, defaultValue: 'The buyer holds {{count}} of 1,000 so far.' }));
    } catch (err) {
      toast.error(errText(err, t('wholeSale.checkFailed', 'Could not check yet')));
    } finally {
      setBusy(null);
    }
  };

  const statusLine = () => {
    if (sale.status === 'paid') return t('wholeSale.statusPaid', 'Sold');
    if (sale.status === 'won') return t('wholeSale.statusWon', 'Waiting for the seller to send the fractions');
    if (sale.status === 'expired') return t('wholeSale.statusExpired', 'Ended with no bids');
    if (sale.status === 'cancelled') return t('wholeSale.statusCancelled', 'Cancelled');
    if (sale.status === 'refunded') return t('wholeSale.statusRefunded', 'Not delivered, buyer refunded');
    return auction
      ? t('wholeSale.endsIn', { time: shortLeft(sale.endsAt, now), defaultValue: 'Ends in {{time}}' })
      : t('wholeSale.fixedLine', 'Fixed price');
  };

  return (
    <>
    <Drawer open={open && !sendOpen} onOpenChange={onOpenChange}>
      <DrawerContent scrollable column glass className="px-4 pb-8">
        <DrawerHeader className="px-0">
          <DrawerTitle className="text-white text-lg">{t('wholeSale.title', 'Whole post')}</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-4">
          {/* Post */}
          <div className="flex gap-3 items-center">
            {sale.post?.imageUrl ? (
              <img src={fitImage(sale.post.imageUrl, 64)} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0 bg-white/5" />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-white/5 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-white text-sm font-semibold truncate">{sale.post?.title?.trim() || `#${sale.tokenId}`}</p>
              <FractionPostNumber title={sale.post?.title} tokenId={sale.tokenId} />
              <p className="text-white/60 text-xs mt-0.5">
                {t('wholeSale.allFractions', 'All 1,000 fractions')} · <PersonName address={sale.seller} />
              </p>
              <p className="text-white/60 text-xs mt-0.5 flex items-center gap-1">
                {auction ? <Timer className="w-3.5 h-3.5" /> : null}
                <span className={cn(auction && live && left.d === 0 && left.h === 0 && 'text-white')}>{statusLine()}</span>
              </p>
            </div>
          </div>

          {/* Price */}
          <div className="bg-white/5 rounded-xl p-4 border border-white/10 space-y-2">
            {auction && (
              <div className="flex justify-between text-sm">
                <span className="text-white/60">
                  {sale.bidCount ? t('wholeSale.topBid', 'Top bid') : t('wholeSale.startPrice', 'Starting price')}
                </span>
                <span className="text-white font-bold flex items-center gap-1.5">
                  <Coin />{fmtTokens(sale.topBid ?? sale.startPrice)}
                </span>
              </div>
            )}
            {sale.buyNowPrice && (
              <div className="flex justify-between text-sm">
                <span className="text-white/60">{t('wholeSale.buyNow', 'Buy now')}</span>
                <span className="text-white font-bold flex items-center gap-1.5"><Coin />{fmtTokens(sale.buyNowPrice)}</span>
              </div>
            )}
            {sale.winPrice && (
              <div className="flex justify-between text-sm border-t border-white/10 pt-2">
                <span className="text-white/60">{t('wholeSale.winner', 'Winner')}</span>
                <span className="text-white flex items-center gap-1.5">
                  {sale.winner && <PersonName address={sale.winner} />} · <Coin />{fmtTokens(sale.winPrice)}
                </span>
              </div>
            )}
            {auction && (
              <p className="text-[11px] text-white/60">
                {t('wholeSale.bidsCount', { count: sale.bidCount, defaultValue: '{{count}} bids' })}
              </p>
            )}
          </div>

          {/* Bids */}
          {sale.bids?.length > 0 && (
            <div className="space-y-1">
              {sale.bids.slice(0, 5).map((b, i) => (
                <div key={`${b.bidder}-${b.at}`} className="flex justify-between text-xs py-1.5 border-b border-white/5 last:border-0">
                  <span className={cn('text-white/70', i === 0 && 'text-white font-medium')}>
                    <PersonName address={b.bidder} />{b.buyNow ? ` · ${t('wholeSale.buyNow', 'Buy now')}` : ''}
                  </span>
                  <span className="text-white flex items-center gap-1"><Coin />{fmtTokens(b.amount)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Buyer actions */}
          {live && !isSeller && !ended && (
            <div className="space-y-3">
              {auction && (
                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <label className="text-sm text-white/60">{t('wholeSale.yourBid', 'Your bid')}</label>
                    <button
                      type="button"
                      onClick={() => setAmount(String(minBid))}
                      className="text-xs text-white/60 hover:text-white transition-colors"
                    >
                      {t('wholeSale.minBid', { amount: fmtTokens(minBid), defaultValue: 'Minimum {{amount}}' })}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={minBid}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className={INPUT}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2"><Coin /></span>
                  </div>
                </div>
              )}
              <div className={cn('grid gap-2', auction && sale.buyNowPrice ? 'grid-cols-2' : 'grid-cols-1')}>
                {auction && (
                  <Button onClick={() => run('bid')} disabled={!!busy || isTop || typed < minBid} className={BTN}>
                    {busy === 'bid' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Gavel className="w-4 h-4 mr-2" />}
                    {isTop ? t('wholeSale.youLead', 'You\'re the top bid') : t('wholeSale.placeBid', 'Place bid')}
                  </Button>
                )}
                {sale.buyNowPrice && (
                  <Button onClick={() => run('buy')} disabled={!!busy} className={BTN}>
                    {busy === 'buy' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ShoppingCart className="w-4 h-4 mr-2" />}
                    {t('wholeSale.buyNowFor', { amount: fmtTokens(sale.buyNowPrice), defaultValue: 'Buy now · {{amount}}' })}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Seller actions */}
          {isSeller && live && sale.bidCount === 0 && (
            <Button onClick={cancel} disabled={!!busy} variant="secondary" className="w-full">
              {busy === 'cancel' && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {t('wholeSale.cancelSale', 'Cancel sale')}
            </Button>
          )}
          {isSeller && sale.status === 'won' && sale.winner && (
            <div className="space-y-2">
              <Button onClick={() => setSendOpen(true)} className={BTN}>
                <Send className="w-4 h-4 mr-2" />
                {t('wholeSale.sendToWinner', 'Send the 1,000 fractions to the winner')}
              </Button>
              <Button onClick={check} disabled={!!busy} variant="secondary" className="w-full">
                {busy === 'check' && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {t('wholeSale.checkDelivery', 'I sent them, check now')}
              </Button>
            </div>
          )}
          {isWinner && sale.status === 'won' && (
            <p className="text-xs text-white/60 text-center">
              {t('wholeSale.winnerNote', { time: shortLeft(sale.deliverBy, now), defaultValue: 'You won. The seller has {{time}} to send the fractions, or your tokens come back.' })}
            </p>
          )}

          <div>
            <p className="text-xs text-white/60">
              {t('wholeSale.howItWorks', 'Bids are held from your token balance. If someone outbids you, your tokens come back at once. The seller is paid only when you hold all 1,000 fractions.')}
            </p>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
    {isSeller && sale.winner && (
      <SendFractionsDrawer
        tokenId={sale.tokenId}
        chainId={sale.chainId}
        open={sendOpen}
        onOpenChange={(v) => { setSendOpen(v); if (!v) void check(); }}
        presetTo={sale.winner}
        presetQuantity={1000}
      />
    )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Seller form (inside the Sell sheet, "Whole post" tab)
// ---------------------------------------------------------------------------

interface WholeSaleFormProps {
  tokenId: string;
  chainId: number;
  post?: PostSnapshot;
  onDone: () => void;
  layout: (fields: ReactNode, action: ReactNode) => ReactElement;
}

const DAYS: (1 | 3 | 7)[] = [1, 3, 7];

export function WholeSaleForm({ tokenId, chainId, post, onDone, layout }: WholeSaleFormProps) {
  const { t } = useTranslation();
  const invalidate = useInvalidateWholeSales();
  const [start, setStart] = useState('');
  const [buyNow, setBuyNow] = useState('');
  const [days, setDays] = useState<1 | 3 | 7>(7);
  const [busy, setBusy] = useState(false);

  const startN = parseFloat(start) || 0;
  const buyN = parseFloat(buyNow) || 0;
  const auction = startN > 0;
  const valid = auction ? (buyN === 0 || buyN > startN) : buyN > 0;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      await createWholeSale({
        tokenId,
        chainId,
        days,
        startPrice: auction ? String(startN) : undefined,
        buyNowPrice: buyN > 0 ? String(buyN) : undefined,
        post: post ? { title: post.title, imageUrl: post.imageUrl, creatorUsername: post.creatorUsername, postType: post.type } : undefined,
      });
      invalidate();
      toast.success(auction ? t('wholeSale.auctionListed', 'Auction is live') : t('wholeSale.fixedListed', 'Whole post listed'));
      onDone();
    } catch (err) {
      toast.error(errText(err, t('wholeSale.listFailed', 'Could not list it')));
    } finally {
      setBusy(false);
    }
  };

  return layout(
    <div className="space-y-4">
      <div>
        <label className="text-sm text-white/60 block mb-1.5">{t('wholeSale.startPriceOptional', 'Starting price (leave empty for a fixed price)')}</label>
        <div className="relative">
          <input type="number" inputMode="decimal" min={0} value={start} onChange={(e) => setStart(e.target.value)} placeholder="0" className={INPUT} />
          <span className="absolute right-4 top-1/2 -translate-y-1/2"><Coin /></span>
        </div>
      </div>
      <div>
        <label className="text-sm text-white/60 block mb-1.5">
          {auction ? t('wholeSale.buyNowOptional', 'Buy now price (optional)') : t('wholeSale.fixedPrice', 'Price for the whole post')}
        </label>
        <div className="relative">
          <input type="number" inputMode="decimal" min={0} value={buyNow} onChange={(e) => setBuyNow(e.target.value)} placeholder="0" className={INPUT} />
          <span className="absolute right-4 top-1/2 -translate-y-1/2"><Coin /></span>
        </div>
        {auction && buyN > 0 && buyN <= startN && (
          <p className="text-xs text-white/60 mt-1.5">{t('wholeSale.buyNowAbove', 'Buy now must be higher than the starting price.')}</p>
        )}
      </div>
      <div>
        <label className="text-sm text-white/60 block mb-1.5">{t('wholeSale.duration', 'How long')}</label>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5 border border-white/10" role="tablist">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={days === d}
              onClick={() => setDays(d)}
              className={cn(
                'min-h-12 py-2 px-1 [overflow-wrap:anywhere] rounded-lg text-sm font-medium transition-colors',
                days === d ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white/80',
              )}
            >
              {d === 1 ? t('wholeSale.d1', '24h') : t('wholeSale.days', { count: d, defaultValue: '{{count}} days' })}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-white/60 text-center">
        {t('wholeSale.sellerNote', 'When someone wins, send them all 1,000 fractions within 48h and the tokens land in your balance. No fees.')}
      </p>
    </div>,
    <Button onClick={submit} disabled={!valid || busy} className={cn(BTN, 'min-h-12 h-auto whitespace-normal')}>
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : auction ? <Gavel className="w-4 h-4 mr-2" /> : <ShoppingCart className="w-4 h-4 mr-2" />}
        {auction ? t('wholeSale.startAuction', 'Start auction') : t('wholeSale.listWhole', 'List the whole post')}
    </Button>,
  );
}
