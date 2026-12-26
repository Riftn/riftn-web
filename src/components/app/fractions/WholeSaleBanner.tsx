import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Gavel } from 'lucide-react';
import { useWholeSales, shortLeft } from '@/hooks/use-whole-sales';
import type { WholeSale } from '@/lib/api/dehub/whole-sales';
import { WholeSaleDrawer, wholeSalePrice, fmtTokens } from './WholeSaleDrawer';
import { PageSection } from '@/components/app/page-kit/PageKit';

/** The whole post is on sale (or waiting on delivery): one row that opens the sale. */
export function WholeSaleBanner({ tokenId }: { tokenId: string }) {
  const { t } = useTranslation();
  const { data: sales = [] } = useWholeSales('open', tokenId);
  const [open, setOpen] = useState<WholeSale | null>(null);
  const sale = sales[0];
  if (!sale) return null;
  const auction = sale.mode === 'auction';
  return (
    <>
      <PageSection as="div" flush>
      <button
        type="button"
        onClick={() => setOpen(sale)}
        className="w-full flex items-center gap-3 p-4 text-left transition-transform active:scale-[0.97]"
      >
        <Gavel className="w-5 h-5 text-white shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white truncate">
            {sale.status === 'won'
              ? t('wholeSale.bannerWon', 'Whole post sold, waiting for delivery')
              : auction
                ? t('wholeSale.bannerAuction', 'Whole post up for auction')
                : t('wholeSale.bannerFixed', 'Whole post for sale')}
          </span>
          <span className="block text-xs text-white/60 truncate mt-0.5">
            {fmtTokens(sale.winPrice ?? wholeSalePrice(sale))} {t('wholeSale.tokens', 'tokens')}
            {auction && sale.status === 'live' ? ` · ${t('wholeSale.endsIn', { time: shortLeft(sale.endsAt), defaultValue: 'Ends in {{time}}' })}` : ''}
          </span>
        </span>
        <ChevronRight className="w-4 h-4 text-white/60 shrink-0" />
      </button>
      </PageSection>
      <WholeSaleDrawer sale={open} open={!!open} onOpenChange={(v) => { if (!v) setOpen(null); }} />
    </>
  );
}
