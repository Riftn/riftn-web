/**
 * Filters people made — /filters
 *
 * Every public filter, most used first or newest, with a search. Each one
 * opens its own page to use, share or report it. Filters are made inside the
 * Moment creator (Effects > Make a filter), so the page points there.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery } from '@tanstack/react-query';
import { LoadsAhead } from '@/components/app/LoadsAhead';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { FilterPreviewCard } from '@/components/app/filters/FilterPreviewCard';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { listFilters } from '@/lib/made-filters';
import { useStoriesStore } from '@/store/storiesStore';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';

type Sort = 'popular' | 'new';

export default function FiltersPage() {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const openCreator = useStoriesStore(s => s.openCreator);
  const [sort, setSort] = useState<Sort>('popular');
  const [q, setQ] = useState('');
  const query = useInfiniteQuery({
    queryKey: ['made-filters', 'list', sort, q.trim(), isAuthenticated],
    queryFn: ({ pageParam }) => listFilters({ sort, q: q.trim(), page: pageParam }, isAuthenticated),
    initialPageParam: 0,
    getNextPageParam: last => last.nextPage ?? undefined,
  });
  const items = query.data?.pages.flatMap(p => p.items) ?? [];
  // Nothing made yet: nothing to sort or to search either.
  const bare = !!query.data && !items.length && !q.trim();
  const make = () => (isAuthenticated ? openCreator() : openLoginModal({ then: () => openCreator() }));

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('madeFilters.listMetaTitle', { defaultValue: 'Filters people made | Riftn' })}
        description={t('madeFilters.listMetaDescription', { defaultValue: 'Make your own filter for an event, a brand or just for fun, share the link, and use filters other people made on your Stories and video calls.' })}
        url="https://riftn.com/filters"
        image="https://riftn.com/og/filters.jpg"
      />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        icon={<ThemedIcon icon="wand" alt="" className="h-[18px] w-[18px] object-contain" />}
        title={t('madeFilters.title', { defaultValue: 'Filters people made' })}
      />
      <PageBody measure className="mx-auto">
        <PageSection>
          <KitButton onClick={make}>{t('madeFilters.make', { defaultValue: 'Make a filter' })}</KitButton>
          <p className="mt-2 text-[13px] leading-snug opacity-80">
            {t('madeFilters.listHow', { defaultValue: 'In your Story, tap Effects, then Make a filter.' })}
          </p>
        </PageSection>
        {!bare && <PageSection>
          <div className="flex flex-col gap-3">
            <PageTabs<Sort>
              value={sort}
              onChange={setSort}
              tabs={[
                { id: 'popular', label: t('madeFilters.popular', { defaultValue: 'Most used' }) },
                { id: 'new', label: t('madeFilters.newest', { defaultValue: 'Newest' }) },
              ]}
            />
            <input
              value={q}
              onChange={e => setQ(e.target.value.slice(0, 40))}
              placeholder={t('madeFilters.search', { defaultValue: 'Search filters' })}
              aria-label={t('madeFilters.search', { defaultValue: 'Search filters' })}
              type="search" className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-[16px] outline-none"
            />
          </div>
        </PageSection>}
        {query.isPending ? (
          <PageTilesLoading tiles={6} className="grid grid-cols-2 gap-3 sm:grid-cols-3" tile="aspect-[3/4] rounded-xl" />
        ) : query.isLoadingError && !items.length ? (
          <LoadFailed icon="wand" size="section" onRetry={query.refetch} />
        ) : !items.length ? (
          <PageEmpty icon="wand" title={t('madeFilters.none', { defaultValue: 'No filters yet' })} />
        ) : (
          <PageSection as="div" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {items.map(filter => (
              <Link key={filter.id} to={`/filter/${filter.id}`} className="flex min-w-0 flex-col gap-1.5">
                <FilterPreviewCard filter={filter} />
                <span className="truncate text-[14px] font-semibold">{filter.name}</span>
                <span className="truncate text-[12px] opacity-75">
                  {filter.author.username ? `@${filter.author.username} · ` : ''}{t('madeFilters.usedBy', { count: formatCount(filter.uses), defaultValue: 'Used by {{count}}' })}
                </span>
              </Link>
            ))}
          </PageSection>
        )}
        {query.hasNextPage && (
          <LoadsAhead className="flex justify-center pb-8" onReach={query.fetchNextPage} busy={query.isFetchingNextPage || query.isFetchNextPageError}>
            <KitButton variant="quiet" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{t('madeFilters.more', { defaultValue: 'Show more' })}</KitButton>
          </LoadsAhead>
        )}
      </PageBody>
    </div>
  );
}
