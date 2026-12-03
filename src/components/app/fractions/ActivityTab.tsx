/**
 * Activity
 * ========
 * Everything happening on the market as a social feed (see ActivityFeed),
 * under the settled-trade totals: what people actually paid, not what they ask.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { Activity } from 'lucide-react';
import { useRecentTrades } from '@/hooks/use-fraction-marketplace';
import { MARKET_ACTIVITY_PAGE, useMarketActivity } from '@/hooks/use-market-activity';
import { ActivityRow, ActivityRowSkeleton, type ActivityNftTarget } from './ActivityFeed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { formatCount } from '@/lib/format-count';

export function ActivityTab({ onOpenNft, includePayments }: {
  onOpenNft?: (n: ActivityNftTarget) => void;
  includePayments: boolean;
}) {
  const { t } = useTranslation();
  const { data: trades = [] } = useRecentTrades(40);
  const feed = useMarketActivity(MARKET_ACTIVITY_PAGE, includePayments);
  const events = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const { data: prices } = useTokenPrices();
  const dhbUsd = prices?.DHB ?? 0;

  // Last-traded price across settled trades. Asks tell you what people want;
  // this tells you what someone paid.
  const summary = useMemo(() => {
    // `trade`, not `t` — `t` is the translator in this scope now.
    const settled = trades.filter(trade => trade.status === 'settled');
    if (!settled.length) return null;
    const volume = settled.reduce((sum, trade) => sum + trade.quantity * trade.price_per_fraction, 0);
    // Free giveaways are trades too, but they are not a price anyone paid.
    const fractions = settled
      .filter(trade => trade.price_per_fraction > 0)
      .reduce((sum, trade) => sum + trade.quantity, 0);
    return {
      count: settled.length,
      volume,
      avgPrice: fractions > 0 ? volume / fractions : 0,
    };
  }, [trades]);

  return (
    <div className="space-y-4">
      {summary && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-[10px] text-white/40 uppercase tracking-wide">{t('fractions.trades')}</p>
            <p className="text-white font-semibold">{formatCount(summary.count)}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-[10px] text-white/40 uppercase tracking-wide">{t('fractions.volume')}</p>
            <p className="text-white font-semibold">
              {summary.volume.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              <span className="text-[10px] text-white/40 ml-1"><DhbCoin /></span>
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-[10px] text-white/40 uppercase tracking-wide">{t('fractions.avgPerFraction')}</p>
            <p className="text-white font-semibold">
              {summary.avgPrice.toLocaleString(undefined, { maximumFractionDigits: 3 })}
              {dhbUsd > 0 && (
                <span className="text-[10px] text-white/40 ml-1">
                  ${(summary.avgPrice * dhbUsd).toFixed(4)}
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {feed.isLoading ? (
        <ul className="divide-y divide-white/[0.06]">
          {Array.from({ length: 8 }, (_, i) => <ActivityRowSkeleton key={i} />)}
        </ul>
      ) : feed.isError && events.length === 0 ? (
        // Rows already shown stay when a refresh fails; this is only for a
        // first load that never arrived.
        <AppState
          kind="error"
          title={t('common.failedToLoad')}
          primaryAction={{ label: t('common.retry'), onClick: () => void feed.refetch(), loading: feed.isFetching }}
        />
      ) : events.length === 0 ? (
        <div className="text-center py-16">
          <Activity className="w-10 h-10 text-white/15 mx-auto mb-3" />
          <p className="text-white/40 text-sm">{t('fractions.feed.empty', { defaultValue: 'Nothing has happened yet' })}</p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-white/[0.06]" data-activity-feed>
            {events.map((e) => <ActivityRow key={e.id} event={e} onOpenNft={onOpenNft} />)}
            {feed.isFetchingNextPage
              ? Array.from({ length: 3 }, (_, i) => <ActivityRowSkeleton key={`more${i}`} />)
              : null}
          </ul>
          {feed.hasNextPage && !feed.isFetchingNextPage ? (
            <div className="flex justify-center pt-1">
              <KitButton variant="quiet" onClick={() => void feed.fetchNextPage()}>
                {t('fractions.feed.loadMore', { defaultValue: 'Load more' })}
              </KitButton>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
