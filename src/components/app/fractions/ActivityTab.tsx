/**
 * Activity
 * ========
 * Everything happening on the market as a social feed (see ActivityFeed),
 * under the market pulse: six plain numbers about real sales (MarketPulse).
 */

import { useTranslation } from 'react-i18next';
import { Activity } from 'lucide-react';
import { MARKET_ACTIVITY_PAGE, useMarketActivity } from '@/hooks/use-market-activity';
import { ActivityRow, ActivityRowSkeleton, type ActivityNftTarget } from './ActivityFeed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { AppState } from '@/components/app/AppState';
import { MarketPulse } from './MarketPulse';

export function ActivityTab({ onOpenNft, includePayments }: {
  onOpenNft?: (n: ActivityNftTarget) => void;
  includePayments: boolean;
}) {
  const { t } = useTranslation();
  const feed = useMarketActivity(MARKET_ACTIVITY_PAGE, includePayments);
  const events = feed.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="space-y-4">
      <MarketPulse />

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
