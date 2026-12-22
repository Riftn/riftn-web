/**
 * Sell fractions of several posts in one go: one share of each, one price for
 * all. Every post becomes its own listing, the same as listing it by hand.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tag } from 'lucide-react';
import { toast } from 'sonner';
import { DhbCoin } from '@/components/app/DhbAmount';
import { KitButton, PageTabs } from '@/components/app/page-kit/PageKit';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useCreateListing } from '@/hooks/use-fraction-checkout';
import type { FractionListing } from '@/hooks/use-fraction-marketplace';
import type { PortfolioPosition } from '@/hooks/use-fraction-portfolio';
import { formatCount } from '@/lib/format-count';
import { cardKey } from '@/lib/hidden-cards';
import { bulkQuantity } from '@/lib/owned-fractions';
import { FractionThumb } from './FractionThumb';

const SHARES = { quarter: 0.25, half: 0.5, all: 1 } as const;

export function BulkSellDrawer({ positions, listings, open, onOpenChange, onDone, onPartial }: {
  positions: PortfolioPosition[];
  /** Your open listings, so nothing is offered twice. */
  listings: FractionListing[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Every post went up. */
  onDone: () => void;
  /** It stopped part way: the keys of the posts that did go up. */
  onPartial: (keys: string[]) => void;
}) {
  const { t } = useTranslation();
  const createListing = useCreateListing();
  const [share, setShare] = useState<keyof typeof SHARES>('quarter');
  const [price, setPrice] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const rows = positions.map((position) => {
    const listed = listings
      .filter((l) => l.status === 'active' && String(l.token_id) === position.tokenId && (Number(l.chain_id) || 8453) === position.chainId)
      .reduce((sum, l) => sum + (l.quantity - l.filled_quantity), 0);
    return { position, quantity: bulkQuantity(position.balance, listed, SHARES[share]) };
  });
  const sellable = rows.filter((r) => r.quantity > 0);
  const fractions = sellable.reduce((sum, r) => sum + r.quantity, 0);
  const each = parseFloat(price) || 0;
  const busy = !!progress;

  const submit = async () => {
    const total = sellable.length;
    const up: string[] = [];
    setProgress({ done: 0, total });
    try {
      for (const { position, quantity } of sellable) {
        await createListing.mutateAsync({
          tokenId: position.tokenId,
          chainId: position.chainId,
          quantity,
          pricePerFraction: each,
          post: { title: position.title || undefined, imageUrl: position.imageUrl || undefined, type: position.postType || undefined },
        });
        up.push(cardKey(position));
        setProgress({ done: up.length, total });
      }
      toast.success(t('fractions.bulkDone', { n: formatCount(total), defaultValue: 'Listed for sale: {{n}}' }));
      onDone();
    } catch {
      // The listing hook already says why. What went up stays up.
      if (up.length) {
        toast.message(t('fractions.bulkPartial', { done: up.length, total, defaultValue: 'Listed {{done}} of {{total}}. The rest are still selected.' }));
        onPartial(up);
      }
    } finally {
      setProgress(null);
    }
  };

  return (
    <Drawer open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DrawerContent column glass className="px-4 pb-8" data-bulk-sell>
        <DrawerHeader className="px-0 text-left">
          <DrawerTitle className="text-lg text-white">{t('fractions.bulkTitle', { defaultValue: 'Sell together' })}</DrawerTitle>
          <DrawerDescription className="text-sm text-zinc-400">
            {t('fractions.bulkHint', { defaultValue: 'Each post gets its own listing, all at the same price.' })}
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-5">
          <ul className="max-h-[30vh] divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/10 bg-white/5 px-3">
            {rows.map(({ position: p, quantity }) => (
              <li key={cardKey(p)} className="flex items-center gap-3 py-2">
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/5">
                  <FractionThumb tokenId={p.tokenId} imageUrl={p.imageUrl} title={p.title} postType={p.postType} width={80} />
                </div>
                <span className="min-w-0 flex-1 truncate text-sm text-white">{p.title?.trim() || t('fractions.postNumber', { id: p.tokenId })}</span>
                <span className="shrink-0 text-sm tabular-nums text-zinc-300">
                  {quantity ? formatCount(quantity) : t('fractions.bulkListed', { defaultValue: 'Already listed' })}
                </span>
              </li>
            ))}
          </ul>
          <div className="space-y-2">
            <p className="text-sm text-zinc-300">{t('fractions.bulkShare', { defaultValue: 'How much of each' })}</p>
            <PageTabs
              size="sm"
              value={share}
              onChange={setShare}
              tabs={[
                { id: 'quarter', label: '25%' },
                { id: 'half', label: '50%' },
                { id: 'all', label: t('fractions.all') },
              ]}
            />
          </div>
          <label className="block space-y-2">
            <span className="text-sm text-zinc-300">{t('fractions.pricePerFraction')}</span>
            <span className="relative block">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={price}
                disabled={busy}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 pr-12 text-base text-white outline-none transition-colors placeholder:text-white/40 focus:border-white/30 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2"><DhbCoin /></span>
            </span>
          </label>
          <div className="flex items-baseline justify-between gap-3 border-t border-white/10 pt-3">
            <span className="text-sm text-zinc-300">{t('fractions.bulkIfAllSell', { defaultValue: 'If they all sell' })}</span>
            <span className="inline-flex items-center gap-1.5 text-base font-bold tabular-nums text-white">
              <DhbCoin /> {(fractions * each).toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </div>
          <KitButton variant="primary" className="w-full" disabled={!sellable.length || each <= 0 || busy} onClick={() => void submit()}>
            <Tag className="h-4 w-4" />
            {progress
              ? t('fractions.bulkProgress', { done: progress.done, total: progress.total, defaultValue: 'Listing {{done}} of {{total}}' })
              : t('fractions.bulkList', { defaultValue: 'List them all' })}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
