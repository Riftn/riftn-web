/**
 * Trending videos this week, by reactions or by what they earned
 * ===============================================================
 * Three words under the title: Reactions (most viewed and liked this week),
 * PPV (what PPV unlocks paid) and Tips (what was tipped). Each shows the
 * week's top 10 videos. On PPV and Tips every card carries one small line with
 * the amount, which is money and so stays exact, and on PPV how many unlocked
 * it, which is a counter and so reads short. A week where nothing earned yet
 * says so in a line rather than leaving a gap.
 *
 * Phones get it as a clean-list section, desktop as a bento. Twin of the app's
 * TrendingEarned on Explore.
 *
 * @module components/app/explore/TrendingEarned
 */
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { LoadFailed } from '@/components/app/LoadFailed';
import { ExploreListSection } from '@/components/app/explore/ExploreListSection';
import { WindowedFeedItem } from '@/components/app/feeds/WindowedFeedItem';
import { CardFrost } from '@/components/app/feeds/CardFrost';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { DhbAmount } from '@/components/app/DhbAmount';
import { mapToVideoItem, useUnifiedFeed, type UnifiedFeedItem } from '@/hooks/use-unified-feed';
import { cn } from '@/lib/utils';

export type TrendSort = 'reactions' | 'ppv' | 'tips';

const TREND_SORTS: TrendSort[] = ['reactions', 'ppv', 'tips'];

/** Top of the week per tab. */
const TRENDING_SIZE = 10;

const LABEL_KEY: Record<TrendSort, string> = {
  reactions: 'explorePage.trendReactions',
  ppv: 'explorePage.trendPpv',
  tips: 'explorePage.trendTips',
};

/** Money: the exact amount, never shortened. */
function formatEarned(amount: number, locale?: string): string {
  return amount.toLocaleString(locale, { maximumFractionDigits: 2 });
}

/** What a video earned under a tab, or null on Reactions or for a row with nothing earned. */
function earnedFor(item: UnifiedFeedItem, sort: TrendSort): { amount: number; unlocks: number; currency: string } | null {
  if (sort === 'reactions') return null;
  const amount = Number(sort === 'tips' ? item.totalTips : item.ppvEarnings) || 0;
  if (amount <= 0) return null;
  return {
    amount,
    unlocks: Number(item.ppvBuyerCount) || 0,
    currency: sort === 'ppv' ? item.streamInfo?.payPerViewTokenSymbol || 'DHB' : 'DHB',
  };
}

function SortWords({ value, onChange }: { value: TrendSort; onChange: (sort: TrendSort) => void }) {
  const { t } = useTranslation();
  return (
    <div
      data-trending-sort
      role="tablist"
      aria-label={t('explorePage.trendSortLabel')}
      className="mb-2 flex gap-5 border-b border-zinc-800/60"
    >
      {TREND_SORTS.map((sort) => {
        const active = sort === value;
        return (
          <button
            key={sort}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active || undefined}
            onClick={() => onChange(sort)}
            className={cn(
              'relative shrink-0 whitespace-nowrap pb-2 pt-1 text-[14px] transition-colors font-semibold',
              active ? 'text-white' : 'text-zinc-500 [@media(hover:hover)]:hover:text-zinc-300',
            )}
          >
            {t(LABEL_KEY[sort])}
            {active && (
              <motion.span
                layoutId="trending-sort-underline"
                className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-white"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

function EarnedLine({ item, sort, rank }: { item: UnifiedFeedItem; sort: TrendSort; rank: number }) {
  const { t, i18n } = useTranslation();
  const earned = earnedFor(item, sort);
  if (!earned) return null;
  return (
    <p data-trending-earned className="mb-1.5 flex items-center gap-1.5 px-1 text-[12.5px] text-zinc-400">
      <span className="font-semibold tabular-nums text-zinc-500">#{rank}</span>
      <DhbAmount
        amount={<span className="font-semibold tabular-nums text-white">{formatEarned(earned.amount, i18n.language)}</span>}
        currency={earned.currency}
        iconClassName="h-3.5 w-3.5"
        className="text-white"
      />
      <span className="truncate">
        {sort === 'tips' ? t('explorePage.earnedTipped') : `· ${t('explorePage.earnedUnlocks', { count: earned.unlocks })}`}
      </span>
    </p>
  );
}

export const TrendingEarned = memo(function TrendingEarned({ phone }: { phone: boolean }) {
  const { t } = useTranslation();
  const [sort, setSort] = useState<TrendSort>('reactions');
  const feed = useUnifiedFeed({
    limit: TRENDING_SIZE,
    postType: 'video',
    sortBy: 'views',
    sortOrder: 'desc',
    range: 'week',
    refreshWeekly: true,
    status: 'all',
    earned: sort === 'reactions' ? undefined : sort,
  });
  // The hook keeps the previous tab's list while the next one loads; never
  // show one tab's videos under another tab's name.
  const loading = feed.isLoading || feed.isPlaceholderData;
  const rows = useMemo(
    () => (loading ? [] : (feed.data?.pages[0]?.items ?? []).slice(0, TRENDING_SIZE)),
    [loading, feed.data],
  );

  const videos = useMemo(() => rows.map((item, index) => mapToVideoItem(item, index)), [rows]);
  const empty = sort === 'tips'
    ? t('explorePage.noEarnedTips')
    : sort === 'ppv'
      ? t('explorePage.noEarnedPpv')
      : t('explorePage.noTrendingWeek');

  const body = (
    <>
      <SortWords value={sort} onChange={setSort} />
      {loading ? (
        <div className="space-y-3 py-2" aria-busy="true">
          {[0, 1].map((i) => <div key={i} className="aspect-video w-full rounded-2xl theme-skeleton" />)}
        </div>
      ) : feed.isLoadingError && rows.length === 0 ? (
        <LoadFailed onRetry={feed.refetch} />
      ) : rows.length === 0 ? (
        <p data-trending-empty className="px-1 py-4 text-sm text-zinc-400">{empty}</p>
      ) : null}
    </>
  );

  // The videos stand below the heading, each in the frame it has on Home.
  return (
    <>
      <ExploreListSection
        icon="videos"
        title={t('explorePage.trendingWeekTitle')}
        data-explore-trending-videos
        boxed={!phone}
        className={phone ? 'border-t border-zinc-800/60' : undefined}
      >
        {body}
      </ExploreListSection>
      {rows.length > 0 && (
        <div data-explore-trending-posts className={phone ? '-mx-3 space-y-3' : 'space-y-3'}>
          {rows.map((item, index) => (
            <WindowedFeedItem
              key={String(item.tokenId)}
              eager={index === 0}
              estimatedHeight={phone ? 480 : 660}
              data-feed-item
              data-cinematic="video"
              className="rounded-xl border border-white/[0.12] bg-white/[0.03] p-3"
            >
              <CardFrost />
              <EarnedLine item={item} sort={sort} rank={index + 1} />
              <VideoCard video={videos[index]} />
            </WindowedFeedItem>
          ))}
        </div>
      )}
    </>
  );
});

export default TrendingEarned;
