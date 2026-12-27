import { useLaunchpadTrades } from '@/hooks/use-launchpad-trades';
import { DhbCoin } from '@/components/app/DhbAmount';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PersonName } from '@/components/app/person/PersonName';
import { PageSection } from '@/components/app/page-kit/PageKit';

export function LiveActivityTicker() {
  const { t } = useTranslation();
  const { data: trades = [] } = useLaunchpadTrades(undefined, 30);
  // Nothing traded yet: the page already says there are no coins.
  if (!trades.length) return null;
  return (
    <PageSection title={t('launchpad.liveActivity')} flush className="lg:w-80 lg:shrink-0">
      <div className="max-h-[420px] overflow-y-auto divide-y divide-white/5">
        {/* Named `trade`, not `t` — the row translates its own verb now, and
            `t` here is the translator. */}
        {trades.map(trade => (
          <div key={trade.id} className="px-4 py-2 flex items-center gap-2 text-xs">
            {trade.side === 'buy'
              ? <ArrowUpRight className="h-3.5 w-3.5 text-white" />
              : <ArrowDownRight className="h-3.5 w-3.5 text-white/60" />}
            <span className="text-white/80 truncate"><PersonName address={trade.trader_address} /></span>
            <span className="text-white/50">{t(trade.side === 'buy' ? 'launchpad.bought' : 'launchpad.sold')}</span>
            <span className="text-white font-semibold tabular-nums ml-auto">{Number(trade.dhb_in).toFixed(2)} <DhbCoin /></span>
          </div>
        ))}
      </div>
    </PageSection>
  );
}
