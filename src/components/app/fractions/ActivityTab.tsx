/**
 * Activity
 * ========
 * Everything happening on the market as a social feed (see ActivityFeed),
 * under the market pulse: six plain numbers about real sales (MarketPulse).
 * `only` narrows it to one market (Fractions > Activity).
 */

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MARKET_ACTIVITY_PAGE, useMarketActivity } from '@/hooks/use-market-activity';
import { ActivityRow, ActivityRowSkeleton, type ActivityNftTarget } from './ActivityFeed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { MarketPulse } from './MarketPulse';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';

export function ActivityTab({ onOpenNft, includePayments, only }: {
  onOpenNft?: (n: ActivityNftTarget) => void;
  includePayments: boolean;
  only?: 'fractions';
}) {
  const { t } = useTranslation();
  const feed = useMarketActivity(MARKET_ACTIVITY_PAGE, includePayments);
  const all = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const events = only ? all.filter((e) => e.market === only) : all;
  // One list carries both markets, so keep reading until a narrowed one has
  // something to show. Six pages is far enough back to stop looking.
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = feed;
  const pages = feed.data?.pages.length ?? 0;
  const looking = !!only && events.length < MARKET_ACTIVITY_PAGE / 2 && hasNextPage && !isFetchNextPageError && pages < 6;
  useEffect(() => {
    if (looking && !isFetchingNextPage) void fetchNextPage();
  }, [looking, isFetchingNextPage, fetchNextPage]);
  return (
    <div className="space-y-4">
      {only ? null : <MarketPulse />}

      {feed.isLoading || (looking && events.length === 0) ? (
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
          <ThemedIcon icon="fractions" alt="" className="h-14 w-14 object-contain mx-auto mb-3" />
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
